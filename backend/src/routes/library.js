// Bibliothèque : référentiels, mesures et scénarios fournis avec Clementia.
import { readFileSync } from "node:fs";
import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../library/${name}.json`, import.meta.url), "utf8"));
const FRAMEWORKS = read("frameworks"), CATALOG = read("catalog");

const router = Router();
router.use(requireAuth);

// Relie des mesures et des exigences de même thème. Le statut des exigences ne change pas.
async function linkByTheme(controls, requirements) {
  const data = controls.flatMap((c) => requirements.filter((r) => r.theme && r.theme === c.theme).map((r) => ({ controlId: c.id, requirementId: r.id })));
  return data.length ? (await prisma.requirementControl.createMany({ data, skipDuplicates: true })).count : 0;
}
const themed = { where: { theme: { not: null } }, select: { id: true, theme: true } };

router.get("/", async (_req, res) => {
  const [adopted, controls] = await Promise.all([prisma.framework.findMany({ where: { libraryKey: { not: null } }, select: { libraryKey: true } }), prisma.control.findMany({ select: { name: true } })]);
  const has = new Set(adopted.map((x) => x.libraryKey)), names = new Set(controls.map((c) => c.name));
  res.json({ themes: CATALOG.themes, scenarios: CATALOG.scenarios,
    frameworks: Object.entries(FRAMEWORKS).map(([key, f]) => ({ key, name: f.name, version: f.version, description: f.description, notice: f.notice, count: f.requirements.length, adopted: has.has(key) })),
    controls: CATALOG.controls.map((c) => ({ ...c, adopted: names.has(c.name) })) });
});

router.post("/frameworks/:key", requirePerm("compliance", "admin"), async (req, res) => {
  const f = Object.hasOwn(FRAMEWORKS, req.params.key) && FRAMEWORKS[req.params.key];
  if (!f) return res.status(404).json({ error: "Référentiel inconnu" });
  if (await prisma.framework.findFirst({ where: { libraryKey: req.params.key } })) return res.status(409).json({ error: "Ce référentiel est déjà ajouté" });
  const made = await prisma.framework.create({ include: { requirements: { select: { id: true, theme: true } } }, data: { name: f.name, version: f.version, description: f.description, notice: f.notice, libraryKey: req.params.key,
    requirements: { create: f.requirements.map(([code, title, description, theme], sortOrder) => ({ code, title, description: description || null, theme, sortOrder })) } } });
  const linked = await linkByTheme(await prisma.control.findMany(themed), made.requirements);
  audit(req, "framework.create", { entity: "Framework", entityId: made.id, details: { name: made.name, source: "bibliothèque" } });
  res.status(201).json({ id: made.id, linked });
});

router.post("/controls", requirePerm("controls", "modificateur"), async (req, res) => {
  const wanted = new Set([].concat(req.body?.names || []));
  const known = new Set((await prisma.control.findMany({ select: { name: true } })).map((c) => c.name));
  const made = await Promise.all(CATALOG.controls.filter((c) => wanted.has(c.name) && !known.has(c.name)).map((c) => prisma.control.create({ data: c })));
  const linked = await linkByTheme(made, await prisma.requirement.findMany(themed));
  audit(req, "control.library", { entity: "Control", details: { count: made.length } });
  res.status(201).json({ created: made.length, linked });
});

export default router;
