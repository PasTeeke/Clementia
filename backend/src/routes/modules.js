import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requireAdmin, getUserPermissions } from "../auth/permissions.js";
import { audit } from "../audit.js";

const router = Router();

// GET /api/modules — modules ACTIFS auxquels l'utilisateur a accès, avec son niveau
router.get("/", requireAuth, async (req, res) => {
  const [mods, perms] = await Promise.all([
    prisma.module.findMany({ where: { enabled: true }, orderBy: [{ sortOrder: "asc" }, { label: "asc" }] }),
    getUserPermissions(req.user.sub),
  ]);
  const out = mods
    .filter((m) => perms[m.key])
    .map((m) => ({ key: m.key, label: m.label, description: m.description, category: m.category, level: perms[m.key] }));
  res.json(out);
});

// GET /api/modules/manage — tous les modules avec leur état (administrateur)
router.get("/manage", requireAuth, requireAdmin, async (_req, res) => {
  const mods = await prisma.module.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }] });
  res.json(mods.map((m) => ({ key: m.key, label: m.label, description: m.description, category: m.category, enabled: m.enabled })));
});

// PATCH /api/modules/:key — activer/désactiver (administrateur)
router.patch("/:key", requireAuth, requireAdmin, async (req, res) => {
  const enabled = !!(req.body && req.body.enabled);
  const m = await prisma.module.update({ where: { key: req.params.key }, data: { enabled } }).catch(() => null);
  if (m) audit(req, "module.toggle", { entity: "Module", entityId: m.key, details: { enabled: m.enabled } });
  m ? res.json({ key: m.key, enabled: m.enabled }) : res.status(404).json({ error: "Module inconnu" });
});

export default router;
