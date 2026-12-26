import { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { notifyNewSignalement } from "../mailer.js";

const router = Router();

// Anti-abus sur le dépôt public (10 / 10 min / IP)
const publicLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop d'envois, réessayez plus tard." },
});

// POST /api/signalements/public — PUBLIC, sans authentification
// { anonymous: bool, name?: string, email?: string, question: string }
router.post("/public", publicLimiter, async (req, res) => {
  const { anonymous, name, email, question } = req.body || {};
  if (!question || !String(question).trim())
    return res.status(400).json({ error: "La question est obligatoire" });

  const isAnon = anonymous === undefined ? true : !!anonymous;
  const created = await prisma.signalement.create({
    data: {
      anonymous: isAnon,
      name: isAnon ? null : (name ? String(name).slice(0, 200) : null),
      email: isAnon ? null : (email ? String(email).slice(0, 200) : null),
      question: String(question).slice(0, 5000),
    },
  });

  // Notification e-mail (n'échoue pas la requête si le SMTP est indisponible)
  notifyNewSignalement(created).catch((e) => console.error("[signalement] e-mail :", e.message));

  res.status(201).json({ ok: true });
});

// GET /api/signalements — consultation (au moins "viewer" sur le module signalements)
router.get("/", requireAuth, requirePerm("signalements", "viewer"), async (_req, res) => {
  const items = await prisma.signalement.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  res.json(items);
});

// PATCH /api/signalements/:id — changer le statut (au moins "modificateur")
router.patch("/:id", requireAuth, requirePerm("signalements", "modificateur"), async (req, res) => {
  const status = req.body?.status === "Traité" ? "Traité" : "Nouveau";
  const s = await prisma.signalement
    .update({ where: { id: req.params.id }, data: { status } })
    .catch(() => null);
  s ? res.json({ id: s.id, status: s.status }) : res.status(404).json({ error: "Introuvable" });
});

export default router;
