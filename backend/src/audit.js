import { prisma } from "./db.js";

/**
 * Trace une action dans le journal d'audit (best effort : ne bloque jamais la requête).
 * audit(req, "risk.create", { entity: "Risk", entityId: id, details: {...} })
 */
export function audit(req, action, opts = {}) {
  const data = {
    userEmail: opts.userEmail || req?.user?.email || null,
    action,
    entity: opts.entity || null,
    entityId: opts.entityId ? String(opts.entityId) : null,
    details: opts.details ? JSON.stringify(opts.details).slice(0, 2000) : null,
    ip: req?.ip || null,
  };
  prisma.auditLog.create({ data }).catch((e) => console.error("[audit]", e.message));
}
