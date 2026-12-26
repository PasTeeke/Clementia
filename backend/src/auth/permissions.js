import { prisma } from "../db.js";

export const LEVELS = ["viewer", "modificateur", "admin"];
const RANK = { viewer: 1, modificateur: 2, admin: 3 };
export const rank = (lvl) => RANK[lvl] || 0;

// Le module "administration" gouverne la gestion des utilisateurs, des droits,
// des modules et des référentiels.
export const ADMIN_MODULE = "administration";

export async function getUserPermissions(userId) {
  const rows = await prisma.permission.findMany({ where: { userId } });
  const map = {};
  for (const r of rows) map[r.moduleKey] = r.level;
  return map;
}

export async function getLevel(userId, moduleKey) {
  const p = await prisma.permission.findUnique({
    where: { userId_moduleKey: { userId, moduleKey } },
  });
  return p ? p.level : null;
}

export const isAdministrator = (perms) => perms?.[ADMIN_MODULE] === "admin";

// Middleware : exige au moins le niveau `min` sur `moduleKey`.
export const requirePerm = (moduleKey, min) => async (req, res, next) => {
  try {
    const lvl = await getLevel(req.user.sub, moduleKey);
    if (rank(lvl) >= rank(min)) {
      req.permLevel = lvl;
      return next();
    }
    res.status(403).json({ error: "Droits insuffisants" });
  } catch (e) {
    next(e);
  }
};

// Raccourci : administrateur de la plateforme (admin sur "administration").
export const requireAdmin = requirePerm(ADMIN_MODULE, "admin");
