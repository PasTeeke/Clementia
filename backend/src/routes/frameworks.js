import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { ASSESS, maturity as average, rate } from "../compliance.js";

const router = Router();
router.use(requireAuth);
const MOD = "compliance";

// GET /api/frameworks — référentiels + statistiques
router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const fws = await prisma.framework.findMany({
    orderBy: { name: "asc" },
    include: { requirements: { select: { status: true, maturity: true } } },
  });
  res.json(fws.map((f) => ({
    id: f.id, name: f.name, version: f.version, description: f.description,
    total: f.requirements.length,
    evaluated: f.requirements.filter((r) => r.status !== "Non évalué").length,
    rate: rate(f.requirements), maturity: average(f.requirements), notice: f.notice,
  })));
});

// Création/édition/suppression d'un référentiel : admin du module conformité
router.post("/", requirePerm(MOD, "admin"), async (req, res) => {
  const { name, version, description } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Le nom est requis" });
  const f = await prisma.framework.create({ data: { name: String(name).trim(), version: version || null, description: description || null } });
  audit(req, "framework.create", { entity: "Framework", entityId: f.id, details: { name: f.name } });
  res.status(201).json({ id: f.id });
});

router.patch("/:id", requirePerm(MOD, "admin"), async (req, res) => {
  const { name, version, description } = req.body || {};
  const data = {};
  if (name !== undefined) data.name = String(name).trim();
  if (version !== undefined) data.version = version || null;
  if (description !== undefined) data.description = description || null;
  const f = await prisma.framework.update({ where: { id: req.params.id }, data }).catch(() => null);
  f ? res.json({ ok: true }) : res.status(404).json({ error: "Introuvable" });
});

router.delete("/:id", requirePerm(MOD, "admin"), async (req, res) => {
  await prisma.framework.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "framework.delete", { entity: "Framework", entityId: req.params.id });
  res.status(204).end();
});

// GET /api/frameworks/:id/requirements — exigences avec liens (mesures, documents, preuves)
router.get("/:id/requirements", requirePerm(MOD, "viewer"), async (req, res) => {
  const reqs = await prisma.requirement.findMany({
    where: { frameworkId: req.params.id },
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    include: {
      controls: { include: { control: { select: { id: true, name: true, status: true } } } },
      documents: { include: { document: { select: { id: true, title: true, status: true } } } },
      _count: { select: { evidences: true } },
    },
  });
  res.json(reqs.map((r) => ({
    id: r.id, code: r.code, title: r.title, description: r.description,
    status: r.status, comment: r.comment, theme: r.theme, maturity: r.maturity, sortOrder: r.sortOrder,
    controls: r.controls.map((x) => ({ id: x.control.id, name: x.control.name, status: x.control.status })),
    documents: r.documents.map((x) => ({ id: x.document.id, title: x.document.title, status: x.document.status })),
    evidenceCount: r._count.evidences,
  })));
});

// Ajout / édition de la structure des exigences : admin du module
router.post("/:id/requirements", requirePerm(MOD, "admin"), async (req, res) => {
  const { code, title, description, sortOrder } = req.body || {};
  if (!code || !title) return res.status(400).json({ error: "code et titre sont requis" });
  const fw = await prisma.framework.findUnique({ where: { id: req.params.id } });
  if (!fw) return res.status(404).json({ error: "Référentiel introuvable" });
  const r = await prisma.requirement.create({ data: {
    frameworkId: fw.id, code: String(code).trim(), title: String(title).trim(),
    description: description || null, sortOrder: parseInt(sortOrder, 10) || 0,
  }});
  audit(req, "requirement.create", { entity: "Requirement", entityId: r.id, details: { code: r.code } });
  res.status(201).json({ id: r.id });
});

router.patch("/requirements/:rid", requirePerm(MOD, "admin"), async (req, res) => {
  const { code, title, description, sortOrder } = req.body || {};
  const data = {};
  if (code !== undefined) data.code = String(code).trim();
  if (title !== undefined) data.title = String(title).trim();
  if (description !== undefined) data.description = description || null;
  if (sortOrder !== undefined) data.sortOrder = parseInt(sortOrder, 10) || 0;
  const r = await prisma.requirement.update({ where: { id: req.params.rid }, data }).catch(() => null);
  r ? res.json({ ok: true }) : res.status(404).json({ error: "Introuvable" });
});

router.delete("/requirements/:rid", requirePerm(MOD, "admin"), async (req, res) => {
  await prisma.requirement.delete({ where: { id: req.params.rid } }).catch(() => {});
  audit(req, "requirement.delete", { entity: "Requirement", entityId: req.params.rid });
  res.status(204).end();
});

// Évaluation d'une exigence : modificateur du module
router.patch("/requirements/:rid/assessment", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { status, comment, maturity } = req.body || {};
  const data = {};
  if (status !== undefined) {
    if (!ASSESS.includes(status)) return res.status(400).json({ error: "Statut invalide" });
    data.status = status;
  }
  if (comment !== undefined) data.comment = comment || null;
  if (maturity !== undefined) { const n = parseInt(maturity, 10); data.maturity = n >= 0 && n <= 5 ? n : null; }
  const r = await prisma.requirement.update({ where: { id: req.params.rid }, data }).catch(() => null);
  if (!r) return res.status(404).json({ error: "Introuvable" });
  audit(req, "requirement.assess", { entity: "Requirement", entityId: r.id, details: { code: r.code, status: r.status } });
  res.json({ ok: true });
});

// Même thème dans les autres référentiels : évite d'évaluer deux fois la même chose.
router.get("/requirements/:rid/similar", requirePerm(MOD, "viewer"), async (req, res) => {
  const r = await prisma.requirement.findUnique({ where: { id: req.params.rid } });
  if (!r) return res.status(404).json({ error: "Introuvable" });
  const same = r.theme ? await prisma.requirement.findMany({ where: { theme: r.theme, frameworkId: { not: r.frameworkId }, status: { not: "Non évalué" } }, take: 12, include: { framework: { select: { name: true } } } }) : [];
  res.json(same.map((x) => ({ framework: x.framework.name, code: x.code, title: x.title, status: x.status, comment: x.comment })));
});

// Liens exigence ↔ mesures / documents : modificateur du module
router.put("/requirements/:rid/links", requirePerm(MOD, "modificateur"), async (req, res) => {
  const rid = req.params.rid;
  const reqmt = await prisma.requirement.findUnique({ where: { id: rid } });
  if (!reqmt) return res.status(404).json({ error: "Introuvable" });
  const { controlIds, documentIds } = req.body || {};
  const tx = [];
  if (Array.isArray(controlIds)) {
    const valid = await prisma.control.findMany({ where: { id: { in: controlIds } }, select: { id: true } });
    tx.push(prisma.requirementControl.deleteMany({ where: { requirementId: rid } }));
    tx.push(prisma.requirementControl.createMany({ data: valid.map((c) => ({ requirementId: rid, controlId: c.id })) }));
  }
  if (Array.isArray(documentIds)) {
    const valid = await prisma.document.findMany({ where: { id: { in: documentIds } }, select: { id: true } });
    tx.push(prisma.requirementDocument.deleteMany({ where: { requirementId: rid } }));
    tx.push(prisma.requirementDocument.createMany({ data: valid.map((d) => ({ requirementId: rid, documentId: d.id })) }));
  }
  if (tx.length) await prisma.$transaction(tx);
  audit(req, "requirement.links", { entity: "Requirement", entityId: rid });
  res.json({ ok: true });
});

export default router;
