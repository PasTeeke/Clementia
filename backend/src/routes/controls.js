import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";

const router = Router();
router.use(requireAuth);
const MOD = "controls";
const STATUSES = ["À l'étude", "Planifiée", "En place", "Non applicable"];

router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const items = await prisma.control.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { risks: true, requirements: true, evidences: true, actions: true } } },
  });
  res.json(items.map((c) => ({
    id: c.id, name: c.name, category: c.category, description: c.description,
    status: c.status, owner: c.owner,
    riskCount: c._count.risks, requirementCount: c._count.requirements,
    evidenceCount: c._count.evidences, actionCount: c._count.actions,
  })));
});

router.post("/", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { name, category, description, status, owner } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Le nom est requis" });
  const c = await prisma.control.create({ data: {
    name: String(name).trim(), category: category || null, description: description || null,
    status: STATUSES.includes(status) ? status : "À l'étude", owner: owner || null,
  }});
  audit(req, "control.create", { entity: "Control", entityId: c.id, details: { name: c.name } });
  res.status(201).json({ id: c.id });
});

router.patch("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { name, category, description, status, owner } = req.body || {};
  const data = {};
  if (name !== undefined) data.name = String(name).trim();
  if (category !== undefined) data.category = category || null;
  if (description !== undefined) data.description = description || null;
  if (status !== undefined && STATUSES.includes(status)) data.status = status;
  if (owner !== undefined) data.owner = owner || null;
  const c = await prisma.control.update({ where: { id: req.params.id }, data }).catch(() => null);
  if (!c) return res.status(404).json({ error: "Introuvable" });
  audit(req, "control.update", { entity: "Control", entityId: c.id, details: { name: c.name } });
  res.json({ ok: true });
});

router.delete("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  await prisma.control.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "control.delete", { entity: "Control", entityId: req.params.id });
  res.status(204).end();
});

export default router;
