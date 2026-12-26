import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { day, note, pick, text } from "../fields.js";

const router = Router();
router.use(requireAuth);
const MOD = "risk_analysis";
const clamp14 = (v, d = 2) => Math.min(4, Math.max(1, parseInt(v, 10) || d));
const STATUSES = ["Ouvert", "Traité", "Accepté", "Clos"];

const MORE = { initialLikelihood: note, initialImpact: note, targetLikelihood: note, targetImpact: note, acceptedBy: text, acceptanceNote: text, acceptedUntil: day, reviewDate: day };

const shape = (r) => ({
  id: r.id, title: r.title, source: r.source, description: r.description,
  likelihood: r.likelihood, impact: r.impact, score: r.likelihood * r.impact,
  initialLikelihood: r.initialLikelihood, initialImpact: r.initialImpact, targetLikelihood: r.targetLikelihood, targetImpact: r.targetImpact,
  acceptedBy: r.acceptedBy, acceptanceNote: r.acceptanceNote, acceptedUntil: r.acceptedUntil, reviewDate: r.reviewDate,
  treatment: r.treatment, status: r.status, owner: r.owner,
  assets: r.assets.map((x) => ({ id: x.asset.id, name: x.asset.name })),
  controls: r.controls.map((x) => ({ id: x.control.id, name: x.control.name })),
  actionCount: r._count ? r._count.actions : undefined,
});

// GET /api/risks
router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const risks = await prisma.risk.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      assets: { include: { asset: { select: { id: true, name: true } } } },
      controls: { include: { control: { select: { id: true, name: true } } } },
      _count: { select: { actions: true } },
    },
  });
  res.json(risks.map(shape));
});

async function setLinks(riskId, assetIds, controlIds) {
  const tx = [];
  if (Array.isArray(assetIds)) {
    const valid = await prisma.asset.findMany({ where: { id: { in: assetIds } }, select: { id: true } });
    tx.push(prisma.riskAsset.deleteMany({ where: { riskId } }));
    tx.push(prisma.riskAsset.createMany({ data: valid.map((a) => ({ riskId, assetId: a.id })) }));
  }
  if (Array.isArray(controlIds)) {
    const valid = await prisma.control.findMany({ where: { id: { in: controlIds } }, select: { id: true } });
    tx.push(prisma.riskControl.deleteMany({ where: { riskId } }));
    tx.push(prisma.riskControl.createMany({ data: valid.map((c) => ({ riskId, controlId: c.id })) }));
  }
  if (tx.length) await prisma.$transaction(tx);
}

router.post("/", requirePerm(MOD, "modificateur"), async (req, res) => {
  const { title, source, description, likelihood, impact, treatment, status, owner, assetIds, controlIds } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: "Le titre est requis" });
  const r = await prisma.risk.create({ data: {
    title: String(title).trim(), source: source || null, description: description || null,
    likelihood: clamp14(likelihood), impact: clamp14(impact),
    treatment: treatment || null, status: STATUSES.includes(status) ? status : "Ouvert", owner: owner || null, ...pick(req.body, MORE),
  }});
  await setLinks(r.id, assetIds, controlIds);
  audit(req, "risk.create", { entity: "Risk", entityId: r.id, details: { title: r.title } });
  res.status(201).json({ id: r.id });
});

router.patch("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  const cur = await prisma.risk.findUnique({ where: { id: req.params.id } });
  if (!cur) return res.status(404).json({ error: "Introuvable" });
  const { title, source, description, likelihood, impact, treatment, status, owner, assetIds, controlIds } = req.body || {};
  const data = pick(req.body, MORE);
  if (title !== undefined) data.title = String(title).trim();
  if (source !== undefined) data.source = source || null;
  if (description !== undefined) data.description = description || null;
  if (likelihood !== undefined) data.likelihood = clamp14(likelihood);
  if (impact !== undefined) data.impact = clamp14(impact);
  if (treatment !== undefined) data.treatment = treatment || null;
  if (status !== undefined && STATUSES.includes(status)) data.status = status;
  if (owner !== undefined) data.owner = owner || null;
  await prisma.risk.update({ where: { id: cur.id }, data });
  await setLinks(cur.id, assetIds, controlIds);
  audit(req, "risk.update", { entity: "Risk", entityId: cur.id, details: { title: data.title || cur.title } });
  res.json({ ok: true });
});

router.delete("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  await prisma.risk.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "risk.delete", { entity: "Risk", entityId: req.params.id });
  res.status(204).end();
});

export default router;
