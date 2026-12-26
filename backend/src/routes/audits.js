// Audits : une évaluation datée d'un référentiel, sans toucher à l'état courant tant qu'on ne l'applique pas.
import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { day, pick, text } from "../fields.js";
import { ASSESS, maturity, rate } from "../compliance.js";

const router = Router();
router.use(requireAuth);
const MOD = "compliance";

router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const list = await prisma.audit.findMany({ orderBy: { startDate: "desc" }, include: { framework: { select: { name: true } }, items: { select: { status: true, maturity: true } } } });
  res.json(list.map(({ items, ...a }) => ({ ...a, framework: a.framework.name, total: items.length, evaluated: items.filter((i) => i.status !== "Non évalué").length, rate: rate(items), maturity: maturity(items) })));
});

router.get("/:id", requirePerm(MOD, "viewer"), async (req, res) => {
  const a = await prisma.audit.findUnique({ where: { id: req.params.id }, include: { framework: { select: { name: true } }, items: { include: { requirement: { select: { code: true, title: true, description: true, sortOrder: true } } } } } });
  if (!a) return res.status(404).json({ error: "Introuvable" });
  const before = await prisma.audit.findFirst({ where: { frameworkId: a.frameworkId, scope: a.scope, status: "Terminé", startDate: { lt: a.startDate } }, orderBy: { startDate: "desc" }, include: { items: { select: { status: true } } } });
  a.items.sort((x, y) => x.requirement.sortOrder - y.requirement.sortOrder);
  res.json({ ...a, rate: rate(a.items), maturity: maturity(a.items), previous: before && { name: before.name, rate: rate(before.items) }, items: a.items.map(({ requirement, ...i }) => ({ ...i, ...requirement })) });
});

router.post("/", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { name, frameworkId, copy } = req.body || {};
  if (!text(name)) return res.status(400).json({ error: "Le nom est requis" });
  const reqs = await prisma.requirement.findMany({ where: { frameworkId: String(frameworkId || "") } });
  if (!reqs.length) return res.status(400).json({ error: "Choisissez un référentiel qui contient des exigences" });
  const a = await prisma.audit.create({ data: { name: text(name), frameworkId, ...pick(req.body, { scope: text, auditor: text, dueDate: day }),
    items: { create: reqs.map((r) => ({ requirementId: r.id, ...(copy ? { status: r.status, maturity: r.maturity, comment: r.comment } : {}) })) } } });
  audit(req, "audit.create", { entity: "Audit", entityId: a.id, details: { name: a.name } });
  res.status(201).json({ id: a.id });
});

const open = async (req, res) => {
  const a = await prisma.audit.findUnique({ where: { id: req.params.id } });
  if (!a) return void res.status(404).json({ error: "Introuvable" });
  if (a.status !== "En cours") return void res.status(409).json({ error: "Cet audit est terminé" });
  return a;
};
router.patch("/:id/items/:rid", requirePerm(MOD, "modificateur"), async (req, res) => {
  if (!(await open(req, res))) return;
  if (req.body?.status !== undefined && !ASSESS.includes(req.body.status)) return res.status(400).json({ error: "Statut invalide" });
  const data = pick(req.body, { status: String, comment: text, maturity: (v) => { const n = parseInt(v, 10); return n >= 0 && n <= 5 ? n : null; } });
  const i = await prisma.auditItem.update({ where: { auditId_requirementId: { auditId: req.params.id, requirementId: req.params.rid } }, data }).catch(() => null);
  i ? res.json({ ok: true }) : res.status(404).json({ error: "Introuvable" });
});

// Termine l'audit. Avec apply, ses réponses deviennent l'état courant du référentiel.
router.post("/:id/close", requirePerm(MOD, "modificateur"), async (req, res) => {
  const a = await open(req, res); if (!a) return;
  const items = req.body?.apply ? await prisma.auditItem.findMany({ where: { auditId: a.id, status: { not: "Non évalué" } } }) : [];
  await prisma.$transaction([
    prisma.audit.update({ where: { id: a.id }, data: { status: "Terminé", closedAt: new Date() } }),
    ...items.map((i) => prisma.requirement.update({ where: { id: i.requirementId }, data: { status: i.status, maturity: i.maturity, comment: i.comment } })),
  ]);
  audit(req, "audit.close", { entity: "Audit", entityId: a.id, details: { name: a.name, applied: items.length } });
  res.json({ applied: items.length });
});

router.delete("/:id", requirePerm(MOD, "admin"), async (req, res) => {
  await prisma.audit.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "audit.delete", { entity: "Audit", entityId: req.params.id });
  res.status(204).end();
});

export default router;
