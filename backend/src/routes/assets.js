import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { note, pick } from "../fields.js";

const router = Router();
router.use(requireAuth);
const MOD = "asset_mapping";
const NEEDS = { confidentiality: note, integrity: note, availability: note, traceability: note }; // besoins de sécurité
const clampCrit = (v) => Math.min(4, Math.max(1, parseInt(v, 10) || 2));

// GET /api/assets — liste avec nombre de risques et de dépendances
router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const assets = await prisma.asset.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { risks: true, outgoing: true, incoming: true } } },
  });
  res.json(assets.map((a) => ({
    id: a.id, name: a.name, category: a.category, criticality: a.criticality,
    owner: a.owner, description: a.description,
    confidentiality: a.confidentiality, integrity: a.integrity, availability: a.availability, traceability: a.traceability,
    riskCount: a._count.risks, dependsOn: a._count.outgoing, requiredBy: a._count.incoming,
  })));
});

// GET /api/assets/:id — détail avec dépendances
router.get("/:id", requirePerm(MOD, "viewer"), async (req, res) => {
  const a = await prisma.asset.findUnique({
    where: { id: req.params.id },
    include: {
      outgoing: { include: { to: { select: { id: true, name: true } } } },
      incoming: { include: { from: { select: { id: true, name: true } } } },
      risks: { include: { risk: { select: { id: true, title: true } } } },
    },
  });
  if (!a) return res.status(404).json({ error: "Introuvable" });
  res.json({
    id: a.id, name: a.name, category: a.category, criticality: a.criticality,
    owner: a.owner, description: a.description,
    dependsOn: a.outgoing.map((l) => ({ linkId: l.id, id: l.to.id, name: l.to.name, note: l.note })),
    requiredBy: a.incoming.map((l) => ({ linkId: l.id, id: l.from.id, name: l.from.name, note: l.note })),
    risks: a.risks.map((r) => ({ id: r.risk.id, title: r.risk.title })),
  });
});

router.post("/", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { name, category, criticality, owner, description } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Le nom est requis" });
  const a = await prisma.asset.create({ data: {
    name: String(name).trim(), category: category || null, criticality: clampCrit(criticality),
    owner: owner || null, description: description || null, ...pick(req.body, NEEDS),
  }});
  audit(req, "asset.create", { entity: "Asset", entityId: a.id, details: { name: a.name } });
  res.status(201).json({ id: a.id });
});

router.patch("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { name, category, criticality, owner, description } = req.body || {};
  const data = pick(req.body, NEEDS);
  if (name !== undefined) data.name = String(name).trim();
  if (category !== undefined) data.category = category || null;
  if (criticality !== undefined) data.criticality = clampCrit(criticality);
  if (owner !== undefined) data.owner = owner || null;
  if (description !== undefined) data.description = description || null;
  const a = await prisma.asset.update({ where: { id: req.params.id }, data }).catch(() => null);
  if (!a) return res.status(404).json({ error: "Introuvable" });
  audit(req, "asset.update", { entity: "Asset", entityId: a.id, details: { name: a.name } });
  res.json({ ok: true });
});

router.delete("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  await prisma.asset.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "asset.delete", { entity: "Asset", entityId: req.params.id });
  res.status(204).end();
});

// Dépendances : POST /api/assets/:id/links { toId, note? } / DELETE /api/assets/links/:linkId
router.post("/:id/links", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { toId, note } = req.body || {};
  if (!toId || toId === req.params.id) return res.status(400).json({ error: "Actif cible invalide" });
  try {
    const l = await prisma.assetLink.create({ data: { fromId: req.params.id, toId, note: note || null } });
    audit(req, "asset.link", { entity: "Asset", entityId: req.params.id, details: { toId } });
    res.status(201).json({ id: l.id });
  } catch { res.status(409).json({ error: "Dépendance déjà existante ou actif inconnu" }); }
});

router.delete("/links/:linkId", requirePerm(MOD, "modificateur"), async (req, res) => {
  await prisma.assetLink.delete({ where: { id: req.params.linkId } }).catch(() => {});
  res.status(204).end();
});

export default router;
