import { Router } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { requireAuth } from "../auth/middleware.js";
import { requireAdmin, LEVELS, ADMIN_MODULE } from "../auth/permissions.js";
import { audit } from "../audit.js";

const router = Router();

// Annuaire minimal (id, nom, e-mail des comptes actifs) — tout utilisateur authentifié.
// Sert à assigner un responsable dans le plan d'action.
router.get("/directory", requireAuth, async (_req, res) => {
  const users = await prisma.user.findMany({
    where: { status: "Actif" },
    orderBy: { displayName: "asc" },
    select: { id: true, displayName: true, email: true },
  });
  res.json(users);
});

// Tout le reste est réservé aux administrateurs de la plateforme
router.use(requireAuth, requireAdmin);

const fullName = (first, last, email) =>
  [first, last].filter(Boolean).join(" ").trim() || (email ? email.split("@")[0] : "Utilisateur");

function publicRow(u, adminSet) {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    displayName: u.displayName,
    description: u.description,
    provider: u.provider,
    status: u.status,
    lastLogin: u.lastLogin,
    isAdmin: adminSet.has(u.id),
  };
}

// GET /api/users — liste enrichie avec indicateur "administrateur"
router.get("/", async (_req, res) => {
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
  const admins = await prisma.permission.findMany({
    where: { moduleKey: ADMIN_MODULE, level: "admin" },
    select: { userId: true },
  });
  const adminSet = new Set(admins.map((a) => a.userId));
  res.json(users.map((u) => publicRow(u, adminSet)));
});

// POST /api/users — crée un compte local (prénom, nom, email, description). Sans droit au départ.
router.post("/", async (req, res) => {
  const { email, firstName, lastName, description, password } = req.body || {};
  if (!email || !password)
    return res.status(400).json({ error: "email et mot de passe sont requis" });
  if (!firstName || !lastName)
    return res.status(400).json({ error: "prénom et nom sont requis" });
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ error: "Cet email est déjà utilisé" });
  const user = await prisma.user.create({
    data: {
      email,
      firstName,
      lastName,
      displayName: fullName(firstName, lastName, email),
      description: description || null,
      provider: "local",
      passwordHash: await bcrypt.hash(password, env.BCRYPT_ROUNDS),
    },
  });
  audit(req, "user.create", { entity: "User", entityId: user.id, details: { email: user.email } });
  res.status(201).json({ id: user.id, email: user.email, displayName: user.displayName });
});

// PATCH /api/users/:id — met à jour l'identité (prénom, nom, email, description)
router.patch("/:id", async (req, res) => {
  const cur = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!cur) return res.status(404).json({ error: "Introuvable" });
  const { email, firstName, lastName, description } = req.body || {};

  const data = {};
  if (email !== undefined && email !== cur.email) {
    const clash = await prisma.user.findUnique({ where: { email } });
    if (clash) return res.status(409).json({ error: "Cet email est déjà utilisé" });
    data.email = email;
  }
  if (firstName !== undefined) data.firstName = firstName || null;
  if (lastName !== undefined) data.lastName = lastName || null;
  if (description !== undefined) data.description = description || null;
  const newFirst = data.firstName !== undefined ? data.firstName : cur.firstName;
  const newLast = data.lastName !== undefined ? data.lastName : cur.lastName;
  const newEmail = data.email || cur.email;
  data.displayName = fullName(newFirst, newLast, newEmail);

  const user = await prisma.user.update({ where: { id: cur.id }, data });
  audit(req, "user.update", { entity: "User", entityId: user.id, details: { email: user.email } });
  res.json({ id: user.id, email: user.email, displayName: user.displayName, description: user.description });
});

// PATCH /api/users/:id/status — bascule Actif/Suspendu
router.patch("/:id/status", async (req, res) => {
  const cur = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!cur) return res.status(404).json({ error: "Introuvable" });
  if (cur.id === req.user.sub)
    return res.status(400).json({ error: "Vous ne pouvez pas suspendre votre propre compte" });
  const user = await prisma.user.update({
    where: { id: cur.id },
    data: { status: cur.status === "Actif" ? "Suspendu" : "Actif" },
  });
  audit(req, "user.status", { entity: "User", entityId: user.id, details: { status: user.status } });
  res.json({ id: user.id, status: user.status });
});

// DELETE /api/users/:id
router.delete("/:id", async (req, res) => {
  if (req.params.id === req.user.sub)
    return res.status(400).json({ error: "Vous ne pouvez pas supprimer votre propre compte" });
  await prisma.user.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "user.delete", { entity: "User", entityId: req.params.id });
  res.status(204).end();
});

// GET /api/users/:id/permissions
router.get("/:id/permissions", async (req, res) => {
  const perms = await prisma.permission.findMany({ where: { userId: req.params.id } });
  res.json(perms.map((p) => ({ moduleKey: p.moduleKey, level: p.level })));
});

// PUT /api/users/:id/permissions  { permissions: [{ moduleKey, level }] }
router.put("/:id/permissions", async (req, res) => {
  const userId = req.params.id;
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return res.status(404).json({ error: "Utilisateur introuvable" });

  const input = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
  const validKeys = new Set((await prisma.module.findMany({ select: { key: true } })).map((m) => m.key));
  const clean = input.filter((p) => p && validKeys.has(p.moduleKey) && LEVELS.includes(p.level));

  if (userId === req.user.sub) {
    const keepsAdmin = clean.some((p) => p.moduleKey === ADMIN_MODULE && p.level === "admin");
    if (!keepsAdmin)
      return res.status(400).json({ error: "Vous ne pouvez pas retirer votre propre accès administrateur" });
  }

  await prisma.$transaction([
    prisma.permission.deleteMany({ where: { userId } }),
    prisma.permission.createMany({
      data: clean.map((p) => ({ userId, moduleKey: p.moduleKey, level: p.level })),
    }),
  ]);
  audit(req, "user.permissions", {
    entity: "User", entityId: userId,
    details: { permissions: clean.map((p) => `${p.moduleKey}:${p.level}`).join(",") },
  });
  res.json({ ok: true, count: clean.length });
});

export default router;
