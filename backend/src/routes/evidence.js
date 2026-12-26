import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { day } from "../fields.js";
import { upload, storedPath, removeStored } from "../upload.js";

const router = Router();
router.use(requireAuth);
const MOD = "evidence";

router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const items = await prisma.evidence.findMany({
    orderBy: { collectedAt: "desc" },
    include: {
      control: { select: { id: true, name: true } },
      requirement: { select: { id: true, code: true, frameworkId: true, framework: { select: { name: true } } } },
    },
  });
  res.json(items.map((e) => ({
    id: e.id, name: e.name, evidenceType: e.evidenceType, description: e.description,
    collectedAt: e.collectedAt, expiresAt: e.expiresAt, fileName: e.fileName, hasFile: !!e.filePath,
    control: e.control ? { id: e.control.id, name: e.control.name } : null,
    requirement: e.requirement ? { id: e.requirement.id, code: e.requirement.code, frameworkId: e.requirement.frameworkId, framework: e.requirement.framework.name } : null,
  })));
});

function fields(b = {}) {
  const data = {};
  if (b.name !== undefined) data.name = String(b.name).trim();
  if (b.evidenceType !== undefined) data.evidenceType = b.evidenceType || null;
  if (b.expiresAt !== undefined) data.expiresAt = day(b.expiresAt);
  if (b.description !== undefined) data.description = b.description || null;
  if (b.controlId !== undefined) data.controlId = b.controlId || null;
  if (b.requirementId !== undefined) data.requirementId = b.requirementId || null;
  return data;
}

router.post("/", requirePerm(MOD, "modificateur"), upload.single("file"), async (req, res) => {
  const data = fields(req.body);
  if (!data.name) return res.status(400).json({ error: "Le nom est requis" });
  if (req.file) {
    data.fileName = req.file.originalname;
    data.filePath = req.file.filename;
    data.fileSize = req.file.size;
    data.mimeType = req.file.mimetype;
  }
  try {
    const e = await prisma.evidence.create({ data });
    audit(req, "evidence.create", { entity: "Evidence", entityId: e.id, details: { name: e.name } });
    res.status(201).json({ id: e.id });
  } catch { res.status(400).json({ error: "Mesure ou exigence liée invalide" }); }
});

router.patch("/:id", requirePerm(MOD, "modificateur"), upload.single("file"), async (req, res) => {
  const cur = await prisma.evidence.findUnique({ where: { id: req.params.id } });
  if (!cur) return res.status(404).json({ error: "Introuvable" });
  const data = fields(req.body);
  if (data.name === "") return res.status(400).json({ error: "Le nom est requis" });
  if (req.file) {
    removeStored(cur.filePath);
    data.fileName = req.file.originalname;
    data.filePath = req.file.filename;
    data.fileSize = req.file.size;
    data.mimeType = req.file.mimetype;
  }
  try {
    await prisma.evidence.update({ where: { id: cur.id }, data });
    audit(req, "evidence.update", { entity: "Evidence", entityId: cur.id });
    res.json({ ok: true });
  } catch { res.status(400).json({ error: "Mesure ou exigence liée invalide" }); }
});

router.delete("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  const cur = await prisma.evidence.findUnique({ where: { id: req.params.id } });
  if (cur) { removeStored(cur.filePath); await prisma.evidence.delete({ where: { id: cur.id } }).catch(() => {}); }
  audit(req, "evidence.delete", { entity: "Evidence", entityId: req.params.id });
  res.status(204).end();
});

router.get("/:id/file", requirePerm(MOD, "viewer"), async (req, res) => {
  const e = await prisma.evidence.findUnique({ where: { id: req.params.id } });
  if (!e || !e.filePath) return res.status(404).json({ error: "Aucun fichier" });
  res.download(storedPath(e.filePath), e.fileName || "preuve");
});

export default router;
