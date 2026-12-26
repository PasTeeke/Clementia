import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requireAdmin } from "../auth/permissions.js";

const router = Router();

// Lecture : tout utilisateur authentifié (listes partagées)
router.get("/", requireAuth, async (_req, res) => {
  const items = await prisma.referenceItem.findMany({
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { value: "asc" }],
  });
  const grouped = {};
  for (const i of items) (grouped[i.category] = grouped[i.category] || []).push({ id: i.id, value: i.value });
  res.json(grouped);
});

router.get("/:category", requireAuth, async (req, res) => {
  const items = await prisma.referenceItem.findMany({
    where: { category: req.params.category },
    orderBy: [{ sortOrder: "asc" }, { value: "asc" }],
  });
  res.json(items.map((i) => ({ id: i.id, value: i.value })));
});

// Écriture : administrateur de la plateforme
router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const { category, value } = req.body || {};
  if (!category || !value)
    return res.status(400).json({ error: "category et value sont requis" });
  try {
    const item = await prisma.referenceItem.create({ data: { category, value } });
    res.status(201).json({ id: item.id, value: item.value, category: item.category });
  } catch {
    res.status(409).json({ error: "Cette valeur existe déjà pour cette catégorie" });
  }
});

router.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  await prisma.referenceItem.delete({ where: { id: req.params.id } }).catch(() => {});
  res.status(204).end();
});

export default router;
