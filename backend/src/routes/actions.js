import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { audit } from "../audit.js";
import { notifyActionAssigned } from "../mailer.js";

const router = Router();
router.use(requireAuth);
const MOD = "action_plan";
const STATUSES = ["À faire", "En cours", "Terminée"];
const PRIORITIES = ["Basse", "Moyenne", "Haute"];

// Une action est en retard à partir du lendemain de son échéance.
export const isLate = (a) => !!a.dueDate && a.status !== "Terminée" && a.dueDate.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10);

const shape = (a) => ({
  id: a.id, title: a.title, description: a.description, status: a.status,
  priority: a.priority, dueDate: a.dueDate,
  owner: a.owner ? { id: a.owner.id, displayName: a.owner.displayName, email: a.owner.email } : null,
  risk: a.risk ? { id: a.risk.id, title: a.risk.title } : null,
  control: a.control ? { id: a.control.id, name: a.control.name } : null,
  late: isLate(a),
});

router.get("/", requirePerm(MOD, "viewer"), async (_req, res) => {
  const items = await prisma.action.findMany({
    orderBy: [{ status: "asc" }, { dueDate: "asc" }],
    include: {
      owner: { select: { id: true, displayName: true, email: true } },
      risk: { select: { id: true, title: true } },
      control: { select: { id: true, name: true } },
    },
  });
  res.json(items.map(shape));
});

function parseBody(b = {}) {
  const data = {};
  if (b.title !== undefined) data.title = String(b.title).trim();
  if (b.description !== undefined) data.description = b.description || null;
  if (b.status !== undefined && STATUSES.includes(b.status)) data.status = b.status;
  if (b.priority !== undefined && PRIORITIES.includes(b.priority)) data.priority = b.priority;
  if (b.dueDate !== undefined) data.dueDate = b.dueDate ? new Date(b.dueDate) : null;
  if (b.ownerId !== undefined) data.ownerId = b.ownerId || null;
  if (b.riskId !== undefined) data.riskId = b.riskId || null;
  if (b.controlId !== undefined) data.controlId = b.controlId || null;
  return data;
}

router.post("/", requirePerm(MOD, "modificateur"), async (req, res) => {
  const data = parseBody(req.body);
  if (!data.title) return res.status(400).json({ error: "Le titre est requis" });
  try {
    const a = await prisma.action.create({ data });
    audit(req, "action.create", { entity: "Action", entityId: a.id, details: { title: a.title } });
    if (a.ownerId) notifyActionAssigned(a.id).catch(() => {});
    res.status(201).json({ id: a.id });
  } catch { res.status(400).json({ error: "Références invalides (responsable, risque ou mesure)" }); }
});

router.patch("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  const cur = await prisma.action.findUnique({ where: { id: req.params.id } });
  if (!cur) return res.status(404).json({ error: "Introuvable" });
  const data = parseBody(req.body);
  try {
    const a = await prisma.action.update({ where: { id: cur.id }, data });
    audit(req, "action.update", { entity: "Action", entityId: a.id, details: { title: a.title, status: a.status } });
    if (data.ownerId !== undefined && a.ownerId && a.ownerId !== cur.ownerId)
      notifyActionAssigned(a.id).catch(() => {});
    res.json({ ok: true });
  } catch { res.status(400).json({ error: "Références invalides (responsable, risque ou mesure)" }); }
});

router.delete("/:id", requirePerm(MOD, "modificateur"), async (req, res) => {
  await prisma.action.delete({ where: { id: req.params.id } }).catch(() => {});
  audit(req, "action.delete", { entity: "Action", entityId: req.params.id });
  res.status(204).end();
});

export default router;
