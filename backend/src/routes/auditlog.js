import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requireAdmin } from "../auth/permissions.js";

const router = Router();
router.use(requireAuth, requireAdmin); // journal réservé aux administrateurs

// GET /api/audit?q=texte — 300 dernières entrées, filtre simple
router.get("/", async (req, res) => {
  const q = (req.query.q || "").toString().trim();
  const where = q ? { OR: [
    { userEmail: { contains: q, mode: "insensitive" } },
    { action: { contains: q, mode: "insensitive" } },
    { entity: { contains: q, mode: "insensitive" } },
    { details: { contains: q, mode: "insensitive" } },
  ]} : {};
  const items = await prisma.auditLog.findMany({ where, orderBy: { ts: "desc" }, take: 300 });
  res.json(items);
});

export default router;
