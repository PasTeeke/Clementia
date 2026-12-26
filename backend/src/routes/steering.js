// Suivi : échéances, contrôles de cohérence, rapport, recherche et rappels par e-mail.
import { Router } from "express";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { requireAuth } from "../auth/middleware.js";
import { getUserPermissions, requireAdmin, requirePerm } from "../auth/permissions.js";
import { deadlines, quality } from "../due.js";
import { getReminders, saveReminders, sendReminders } from "../reminders.js";
import { maturity, rate } from "../compliance.js";
import { REGISTERS } from "../registers.js";
import { audit } from "../audit.js";

const router = Router();
router.use(requireAuth);
const MOD = "steering";

router.get("/deadlines", requirePerm(MOD, "viewer"), async (req, res) => res.json(await deadlines(await getUserPermissions(req.user.sub))));
router.get("/quality", requirePerm(MOD, "viewer"), async (req, res) => res.json(await quality(await getUserPermissions(req.user.sub))));

// Matière du rapport de direction, limitée aux modules que la personne peut lire.
router.get("/report", requirePerm(MOD, "viewer"), async (req, res) => {
  const p = await getUserPermissions(req.user.sub), out = { org: env.ORG_NAME, date: new Date() };
  if (p.risk_analysis) out.risks = (await prisma.risk.findMany({ where: { status: { not: "Clos" } }, include: { controls: { include: { control: { select: { name: true } } } }, _count: { select: { actions: true } } } })).sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact);
  if (p.compliance) out.frameworks = (await prisma.framework.findMany({ orderBy: { name: "asc" }, include: { requirements: { select: { status: true, maturity: true } } } })).map((f) => ({ id: f.id, name: f.name, version: f.version, rate: rate(f.requirements), maturity: maturity(f.requirements), total: f.requirements.length, evaluated: f.requirements.filter((r) => r.status !== "Non évalué").length, gaps: f.requirements.filter((r) => r.status === "Non conforme").length }));
  if (p.controls) out.controls = (await prisma.control.groupBy({ by: ["status"], _count: true })).map((x) => ({ status: x.status, count: x._count }));
  if (p.action_plan) out.actions = await prisma.action.findMany({ where: { status: { not: "Terminée" } }, orderBy: { dueDate: "asc" }, include: { owner: { select: { displayName: true } } } });
  const open = await prisma.record.findMany({ orderBy: { createdAt: "desc" } });
  out.registers = Object.entries(REGISTERS).filter(([, d]) => p[d.module] && d.module !== "ebios").map(([kind, d]) => { const l = open.filter((r) => r.kind === kind); return { label: d.label, total: l.length, open: l.filter((r) => !d.closed.includes(r.status)).length }; }).filter((r) => r.total);
  if (p.incidents) out.incidents = open.filter((r) => r.kind === "incident" && !REGISTERS.incident.closed.includes(r.status)).map((r) => ({ ref: r.ref, title: r.title, status: r.status, severity: r.data.severity }));
  res.json(out);
});

// Déclaration d'applicabilité d'un référentiel
router.get("/soa/:id", requirePerm("compliance", "viewer"), async (req, res) => {
  const f = await prisma.framework.findUnique({ where: { id: req.params.id }, include: { requirements: { orderBy: [{ sortOrder: "asc" }, { code: "asc" }], include: { controls: { include: { control: { select: { name: true, status: true } } } }, documents: { include: { document: { select: { title: true } } } }, _count: { select: { evidences: true } } } } } });
  if (!f) return res.status(404).json({ error: "Introuvable" });
  res.json({ org: env.ORG_NAME, name: f.name, version: f.version, notice: f.notice, rate: rate(f.requirements), requirements: f.requirements.map((r) => ({ code: r.code, title: r.title, status: r.status, maturity: r.maturity, comment: r.comment, evidences: r._count.evidences, controls: r.controls.map((c) => c.control), documents: r.documents.map((d) => d.document.title) })) });
});

router.get("/search", async (req, res) => {
  const q = String(req.query.q || "").trim(); if (q.length < 2) return res.json([]);
  const p = await getUserPermissions(req.user.sub), like = { contains: q, mode: "insensitive" }, take = 6, out = [];
  const look = async (perm, view, label, model, keys, title) => { if (p[perm]) for (const x of await prisma[model].findMany({ where: { OR: keys.map((k) => ({ [k]: like })) }, take })) out.push({ view, label, id: x.id, parent: x.frameworkId, title: title(x) }); };
  await look("asset_mapping", "assets", "Actif", "asset", ["name", "description"], (x) => x.name);
  await look("risk_analysis", "risks", "Risque", "risk", ["title", "description"], (x) => x.title);
  await look("controls", "controls", "Mesure", "control", ["name", "description"], (x) => x.name);
  await look("action_plan", "actions", "Action", "action", ["title", "description"], (x) => x.title);
  await look("compliance", "compliance", "Exigence", "requirement", ["code", "title"], (x) => `${x.code} ${x.title}`);
  await look("documents", "documents", "Document", "document", ["title", "description"], (x) => x.title);
  await look("evidence", "evidence", "Preuve", "evidence", ["name", "description"], (x) => x.name);
  const kinds = Object.keys(REGISTERS).filter((k) => p[REGISTERS[k].module]);
  for (const x of await prisma.record.findMany({ where: { kind: { in: kinds }, OR: [{ title: like }, { ref: like }] }, take: 12 })) out.push({ view: "register", kind: x.kind, label: REGISTERS[x.kind].label, id: x.id, title: `${x.ref} ${x.title}` });
  res.json(out);
});

router.get("/reminders", requireAdmin, async (_req, res) => res.json(await getReminders()));
router.put("/reminders", requireAdmin, async (req, res) => { await saveReminders(req.body || {}); audit(req, "settings.reminders", { entity: "Setting" }); res.json(await getReminders()); });
router.post("/reminders/test", requireAdmin, async (req, res) => {
  try { res.json(await sendReminders(req.user.email)); } catch (e) { res.status(502).json({ error: e.message }); }
});

export default router;
