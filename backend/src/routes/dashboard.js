import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { getUserPermissions } from "../auth/permissions.js";
import { isLate } from "./actions.js";
import { rate } from "../compliance.js";
import { deadlines } from "../due.js";
import { REGISTERS } from "../registers.js";

const router = Router();

// Bande de sévérité d'un score (vraisemblance × gravité, 1..16)
const band = (s) => (s <= 3 ? "Faible" : s <= 6 ? "Modéré" : s <= 9 ? "Élevé" : "Critique");

// GET /api/dashboard — agrégats limités aux modules auxquels l'utilisateur a accès
router.get("/", requireAuth, async (req, res) => {
  const perms = await getUserPermissions(req.user.sub);
  const out = {};

  if (perms.asset_mapping) {
    const [count, byCrit] = await Promise.all([
      prisma.asset.count(),
      prisma.asset.groupBy({ by: ["criticality"], _count: true }),
    ]);
    out.assets = { count, byCriticality: byCrit.map((x) => ({ criticality: x.criticality, count: x._count })) };
  }

  if (perms.risk_analysis) {
    const risks = await prisma.risk.findMany({ select: { likelihood: true, impact: true, status: true, title: true, id: true } });
    const open = risks.filter((r) => r.status === "Ouvert" || r.status === "Traité");
    const byBand = { Faible: 0, "Modéré": 0, "Élevé": 0, Critique: 0 };
    const matrix = {};
    for (const r of open) {
      const s = r.likelihood * r.impact;
      byBand[band(s)]++;
      const k = `${r.likelihood}-${r.impact}`;
      matrix[k] = (matrix[k] || 0) + 1;
    }
    const top = open.map((r) => ({ id: r.id, title: r.title, score: r.likelihood * r.impact }))
      .sort((a, b) => b.score - a.score).slice(0, 5);
    out.risks = { count: risks.length, open: open.length, byBand, matrix, top };
  }

  if (perms.action_plan) {
    const actions = await prisma.action.findMany({
      select: { id: true, title: true, status: true, dueDate: true, owner: { select: { displayName: true } } },
    });
    const late = actions.filter(isLate);
    out.actions = {
      count: actions.length,
      todo: actions.filter((a) => a.status === "À faire").length,
      doing: actions.filter((a) => a.status === "En cours").length,
      done: actions.filter((a) => a.status === "Terminée").length,
      late: late.length,
      lateList: late.slice(0, 5).map((a) => ({ id: a.id, title: a.title, dueDate: a.dueDate, owner: a.owner?.displayName || null })),
    };
  }

  if (perms.compliance) {
    const fws = await prisma.framework.findMany({ include: { requirements: { select: { status: true } } } });
    out.compliance = fws.map((f) => ({ id: f.id, name: f.name, total: f.requirements.length,
      evaluated: f.requirements.filter((r) => r.status !== "Non évalué").length, rate: rate(f.requirements) }));
  }

  if (perms.controls) {
    const byStatus = await prisma.control.groupBy({ by: ["status"], _count: true });
    out.controls = { count: byStatus.reduce((n, x) => n + x._count, 0), byStatus: byStatus.map((x) => ({ status: x.status, count: x._count })) };
  }

  if (perms.documents) out.documents = { count: await prisma.document.count() };
  if (perms.evidence) out.evidence = { count: await prisma.evidence.count() };
  if (perms.signalements) out.signalements = { new: await prisma.signalement.count({ where: { status: "Nouveau" } }) };

  const records = await prisma.record.findMany({ select: { kind: true, status: true } });
  out.registers = ["incident", "finding", "vulnerability", "exception"].filter((k) => perms[REGISTERS[k].module]).map((kind) => ({ kind, label: REGISTERS[kind].label, open: records.filter((r) => r.kind === kind && !REGISTERS[kind].closed.includes(r.status)).length })).filter((r) => r.open);
  if (perms.steering) out.deadlines = (await deadlines(perms)).filter((x) => x.days <= 30).slice(0, 12);

  res.json(out);
});

export default router;
