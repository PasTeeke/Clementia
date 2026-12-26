// Registres : une seule route pour tous, décrits dans src/registers.js.
import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { getLevel, getUserPermissions, rank } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { computed, nextDue, readRecord, REGISTERS } from "../registers.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res) => {
  const perms = await getUserPermissions(req.user.sub);
  res.json(Object.entries(REGISTERS).filter(([, d]) => perms[d.module]).map(([kind, d]) => ({ kind, module: d.module, label: d.label, one: d.one, statuses: d.statuses, closed: d.closed, due: d.due, questions: d.questions, periodic: d.periodic, toRisk: d.toRisk, level: d.level?.[0], fields: d.fields })));
});

router.param("kind", async (req, res, next, kind) => {
  const def = Object.hasOwn(REGISTERS, kind) && REGISTERS[kind];
  if (!def) return res.status(404).json({ error: "Registre inconnu" });
  const min = req.method === "GET" ? "viewer" : "modificateur";
  const level = await getLevel(req.user.sub, def.module).catch(() => null); // express ne rattrape pas une erreur ici
  if (rank(level) < rank(min)) return res.status(403).json({ error: "Droits insuffisants" });
  req.def = def; next();
});

const SOURCES = { asset: ["asset", "name"], risk: ["risk", "title"], control: ["control", "name"], document: ["document", "title"], action: ["action", "title"], requirement: ["requirement", "code"] };
// Remplace les identifiants liés par { id, label }. Un élément supprimé disparaît de la fiche.
async function shape(def, rows) {
  const links = def.fields.filter((x) => x.type === "link"), names = {};
  await Promise.all([...new Set(links.map((x) => x.to))].map(async (to) => {
    const ids = [...new Set(rows.flatMap((r) => links.filter((x) => x.to === to).flatMap((x) => r.data[x.key] || [])))];
    const [model, name] = SOURCES[to] || ["record", "title"];
    names[to] = new Map(ids.length ? (await prisma[model].findMany({ where: { id: { in: ids } } })).map((x) => [x.id, (x.ref ? `${x.ref} ` : "") + (to === "requirement" ? `${x.code} ${x.title}` : x[name])]) : []);
  }));
  return rows.map((r) => ({ ...r, ...computed(def, r.data), closed: def.closed.includes(r.status), data: { ...r.data, ...Object.fromEntries(links.map((x) => [x.key, (r.data[x.key] || []).filter((id) => names[x.to].has(id)).map((id) => ({ id, label: names[x.to].get(id) }))])) } }));
}
const find = async (req, res) => (await prisma.record.findFirst({ where: { id: req.params.id, kind: req.params.kind } })) || void res.status(404).json({ error: "Introuvable" });

router.get("/:kind", async (req, res) => res.json(await shape(req.def, await prisma.record.findMany({ where: { kind: req.params.kind }, orderBy: { createdAt: "desc" } }))));

router.get("/:kind/:id", async (req, res) => {
  const r = await find(req, res); if (!r) return;
  const perms = await getUserPermissions(req.user.sub);
  const [cited, history] = await Promise.all([
    prisma.$queryRaw`SELECT "id","kind","ref","title" FROM "Record" WHERE "id" <> ${r.id} AND position(${r.id} in "data"::text) > 0 LIMIT 50`,
    prisma.auditLog.findMany({ where: { entityId: r.id }, orderBy: { ts: "desc" }, take: 30, select: { ts: true, userEmail: true, action: true, details: true } }),
  ]);
  res.json({ ...(await shape(req.def, [r]))[0], citedBy: cited.filter((c) => perms[REGISTERS[c.kind]?.module]), history });
});

// Numéro suivant du registre. Deux créations au même instant : la seconde réessaie.
async function create(kind, def, body) {
  const data = readRecord(def, body);
  for (let tries = 0; ; tries++) {
    const last = await prisma.record.findMany({ where: { kind }, select: { ref: true } });
    const n = last.reduce((m, x) => Math.max(m, parseInt(x.ref.split("-")[1], 10) || 0), 0) + 1;
    try { return await prisma.record.create({ data: { ...data, kind, ref: `${def.prefix}-${String(n).padStart(3, "0")}` } }); }
    catch (e) { if (e.code !== "P2002" || tries > 4) throw e; }
  }
}
router.post("/:kind", async (req, res) => {
  const r = await create(req.params.kind, req.def, req.body || {});
  audit(req, `${r.kind}.create`, { entity: "Record", entityId: r.id, details: { title: r.title } });
  res.status(201).json({ id: r.id, ref: r.ref });
});
router.patch("/:kind/:id", async (req, res) => {
  const cur = await find(req, res); if (!cur) return;
  const r = await prisma.record.update({ where: { id: cur.id }, data: readRecord(req.def, req.body || {}, cur) });
  audit(req, `${r.kind}.update`, { entity: "Record", entityId: r.id, details: cur.status === r.status ? { title: r.title } : { statut: `${cur.status} → ${r.status}` } });
  res.json({ ok: true });
});
router.delete("/:kind/:id", async (req, res) => {
  const r = await find(req, res); if (!r) return;
  await prisma.record.delete({ where: { id: r.id } });
  audit(req, `${r.kind}.delete`, { entity: "Record", entityId: r.id, details: { title: r.title } });
  res.status(204).end();
});

// Contrôle périodique fait : la prochaine échéance part d'aujourd'hui.
router.post("/:kind/:id/done", async (req, res) => {
  const r = await find(req, res); if (!r) return;
  if (!req.def.periodic) return res.status(400).json({ error: "Ce registre n'est pas périodique" });
  const now = new Date().toISOString().slice(0, 10);
  const u = await prisma.record.update({ where: { id: r.id }, data: { dueDate: nextDue(now, r.data.frequency), data: { ...r.data, lastDone: now } } });
  audit(req, `${r.kind}.done`, { entity: "Record", entityId: r.id, details: { note: String(req.body?.note || "").slice(0, 500) } });
  res.json({ dueDate: u.dueDate });
});

const LEVEL_NOTE = { Faible: 1, "Modérée": 2, "Élevée": 3, Critique: 4 };
// Crée une action ou un risque à partir d'une fiche, et les relie.
const derive = (key, module, make) => async (req, res) => {
  const r = await find(req, res); if (!r) return;
  if (!req.def.fields.some((x) => x.key === key)) return res.status(400).json({ error: "Impossible depuis ce registre" });
  if (rank(await getLevel(req.user.sub, module)) < rank("modificateur")) return res.status(403).json({ error: "Droits insuffisants" });
  const made = await make(r);
  await prisma.record.update({ where: { id: r.id }, data: { data: { ...r.data, [key]: [...(r.data[key] || []), made.id] } } });
  audit(req, `${r.kind}.${key}`, { entity: "Record", entityId: r.id, details: { title: made.title } });
  res.status(201).json({ id: made.id });
};
router.post("/:kind/:id/action", derive("actions", "action_plan", (r) => prisma.action.create({ data: {
  title: `${r.ref} : ${r.title}`.slice(0, 300), description: r.data.recommendation || r.data.fix || r.data.description || null, dueDate: r.dueDate,
  priority: ["Élevée", "Critique"].includes(r.data.severity) ? "Haute" : "Moyenne" } })));
router.post("/:kind/:id/risk", derive("risks", "risk_analysis", async (r) => {
  const known = await prisma.asset.findMany({ where: { id: { in: r.data.assets || [] } }, select: { id: true } });
  const controls = await prisma.control.findMany({ where: { id: { in: r.data.controls || [] } }, select: { id: true } });
  return prisma.risk.create({ data: { title: r.title, description: r.data.description || null, owner: r.owner, likelihood: Number(r.data.likelihood) || (r.data.exploited === "Oui" ? 4 : 2), impact: Number(r.data.impactLevel) || LEVEL_NOTE[r.data.severity] || 2,
    assets: { create: known.map((a) => ({ assetId: a.id })) }, controls: { create: controls.map((c) => ({ controlId: c.id })) } } });
}));

export default router;
