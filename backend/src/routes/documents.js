import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { day } from "../fields.js";
import { upload, storedPath, removeStored } from "../upload.js";

const router = Router();
router.use(requireAuth);
const MOD = "documents";
const STATUSES = ["Brouillon", "Validé", "Obsolète"];

router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const docs = await prisma.document.findMany({
    orderBy: { updatedAt: "desc" },
    include: { requirements: { include: { requirement: { select: { id: true, code: true, framework: { select: { name: true } } } } } } },
  });
  res.json(docs.map((d) => ({
    id: d.id, title: d.title, docType: d.docType, version: d.version, status: d.status,
    owner: d.owner, description: d.description,
    fileName: d.fileName, fileSize: d.fileSize, hasFile: !!d.filePath, updatedAt: d.updatedAt, reviewDate: d.reviewDate,
    requirements: d.requirements.map((x) => ({ id: x.requirement.id, code: x.requirement.code, framework: x.requirement.framework.name })),
  })));
});

function fields(b = {}) {
  const data = {};
  if (b.title !== undefined) data.title = String(b.title).trim();
  if (b.docType !== undefined) data.docType = b.docType || null;
  if (b.version !== undefined) data.version = b.version || "1.0";
  if (b.status !== undefined && STATUSES.includes(b.status)) data.status = b.status;
  if (b.reviewDate !== undefined) data.reviewDate = day(b.reviewDate);
  if (b.owner !== undefined) data.owner = b.owner || null;
  if (b.description !== undefined) data.description = b.description || null;
  return data;
}

// Création (multipart : champs + fichier optionnel "file")
router.post("/", requirePerm(MOD, "modificateur"), upload.single("file"), async (req, res) => {
  const data = fields(req.body);
  if (!data.title) return res.status(400).json({ error: "Le titre est requis" });
  if (req.file) {
    data.fileName = req.file.originalname;
    data.filePath = req.file.filename;
    data.fileSize = req.file.size;
    data.mimeType = req.file.mimetype;
  }
  const d = await prisma.document.create({ data });
  audit(req, "document.create", { entity: "Document", entityId: d.id, details: { title: d.title } });
  res.status(201).json({ id: d.id });
});

// Édition (multipart : nouveau fichier optionnel remplace l'ancien)
router.patch("/:id", requirePerm(MOD, "modificateur"), upload.single("file"), async (req, res) => {
  const cur = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!cur) return res.status(404).json({ error: "Introuvable" });
  const data = fields(req.body);
  if (data.title === "") return res.status(400).json({ error: "Le titre est requis" });
  if (req.file) {
    removeStored(cur.filePath);
    data.fileName = req.file.originalname;
    data.filePath = req.file.filename;
    data.fileSize = req.file.size;
    data.mimeType = req.file.mimetype;
  }
  const d = await prisma.document.update({ where: { id: cur.id }, data });
  audit(req, "document.update", { entity: "Document", entityId: d.id, details: { title: d.title } });
  res.json({ ok: true });
});

router.delete("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  const cur = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (cur) { removeStored(cur.filePath); await prisma.document.delete({ where: { id: cur.id } }).catch(() => {}); }
  audit(req, "document.delete", { entity: "Document", entityId: req.params.id });
  res.status(204).end();
});

// Téléchargement du fichier
router.get("/:id/file", requirePerm(MOD, "viewer"), async (req, res) => {
  const d = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!d || !d.filePath) return res.status(404).json({ error: "Aucun fichier" });
  res.download(storedPath(d.filePath), d.fileName || "document");
});

// Liens document ↔ exigences
router.put("/:id/requirements", requirePerm(MOD, "modificateur"), async (req, res) => {
  const d = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!d) return res.status(404).json({ error: "Introuvable" });
  const ids = Array.isArray(req.body?.requirementIds) ? req.body.requirementIds : [];
  const valid = await prisma.requirement.findMany({ where: { id: { in: ids } }, select: { id: true } });
  await prisma.$transaction([
    prisma.requirementDocument.deleteMany({ where: { documentId: d.id } }),
    prisma.requirementDocument.createMany({ data: valid.map((r) => ({ documentId: d.id, requirementId: r.id })) }),
  ]);
  audit(req, "document.links", { entity: "Document", entityId: d.id });
  res.json({ ok: true });
});

export default router;
