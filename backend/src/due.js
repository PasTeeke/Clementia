// Tout ce qui a une date limite, et tout ce qui manque de cohérence, en un seul endroit.
import { prisma } from "./db.js";
import { REGISTERS } from "./registers.js";

const DAY = 864e5;
export const today = () => new Date(new Date().toISOString().slice(0, 10));
export const daysLeft = (date, from = today()) => Math.round((new Date(date.toISOString().slice(0, 10)) - from) / DAY);

export async function deadlines(perms) {
  const out = [];
  const add = (view, id, type, title, date, owner, kind) => date && out.push({ view, id, kind, type, title, date, owner: owner || null, days: daysLeft(date) });
  const set = { not: null };
  const jobs = [];
  if (perms.action_plan) jobs.push(prisma.action.findMany({ where: { dueDate: set, status: { not: "Terminée" } }, include: { owner: true } }).then((l) => l.forEach((x) => add("actions", x.id, "Action", x.title, x.dueDate, x.owner?.displayName))));
  if (perms.risk_analysis) jobs.push(prisma.risk.findMany({ where: { status: { not: "Clos" } } }).then((l) => l.forEach((x) => { add("risks", x.id, "Revue de risque", x.title, x.reviewDate, x.owner); if (x.status === "Accepté") add("risks", x.id, "Fin d'acceptation", x.title, x.acceptedUntil, x.acceptedBy); })));
  if (perms.documents) jobs.push(prisma.document.findMany({ where: { reviewDate: set, status: { not: "Obsolète" } } }).then((l) => l.forEach((x) => add("documents", x.id, "Revue de document", x.title, x.reviewDate, x.owner))));
  if (perms.evidence) jobs.push(prisma.evidence.findMany({ where: { expiresAt: set } }).then((l) => l.forEach((x) => add("evidence", x.id, "Preuve à renouveler", x.name, x.expiresAt))));
  if (perms.compliance) jobs.push(prisma.audit.findMany({ where: { dueDate: set, status: "En cours" } }).then((l) => l.forEach((x) => add("compliance", x.id, "Audit", x.name, x.dueDate, x.auditor))));
  jobs.push(prisma.record.findMany({ where: { dueDate: set } }).then((l) => l.forEach((x) => {
    const def = REGISTERS[x.kind];
    if (def && perms[def.module] && !def.closed.includes(x.status)) add("register", x.id, `${def.label} : ${def.due[0].toLowerCase()}${def.due.slice(1)}`, `${x.ref} ${x.title}`, x.dueDate, x.owner, x.kind);
  })));
  await Promise.all(jobs);
  return out.sort((a, b) => a.date - b.date);
}

// Contrôles de cohérence : chaque ligne dit quoi corriger et où.
export async function quality(perms) {
  const out = [];
  const add = (view, message, list, name = "title") => list.length && out.push({ view, message, count: list.length, items: list.slice(0, 20).map((x) => ({ id: x.id, label: x.code ? `${x.code} ${x[name]}` : x[name], parent: x.frameworkId })) });
  const jobs = [];
  if (perms.risk_analysis) jobs.push(prisma.risk.findMany({ where: { status: { not: "Clos" } }, include: { _count: { select: { controls: true, actions: true, assets: true } } } }).then((l) => {
    const score = (r) => r.likelihood * r.impact;
    add("risks", "Risques sans propriétaire", l.filter((r) => !r.owner));
    add("risks", "Risques sans décision de traitement", l.filter((r) => !r.treatment));
    add("risks", "Risques élevés ou critiques sans action ni mesure", l.filter((r) => score(r) > 6 && r.status !== "Accepté" && !r._count.actions && !r._count.controls));
    add("risks", "Risques acceptés sans nom ou sans date de fin", l.filter((r) => r.status === "Accepté" && (!r.acceptedBy || !r.acceptedUntil)));
    add("risks", "Niveau résiduel plus haut que le niveau actuel", l.filter((r) => r.targetLikelihood && r.targetImpact && r.targetLikelihood * r.targetImpact > score(r)));
  }));
  if (perms.controls) jobs.push(prisma.control.findMany({ where: { status: "En place" }, include: { _count: { select: { evidences: true } } } }).then((l) => {
    add("controls", "Mesures en place sans preuve", l.filter((c) => !c._count.evidences), "name");
    add("controls", "Mesures en place sans responsable", l.filter((c) => !c.owner), "name");
  }));
  if (perms.compliance) jobs.push(prisma.requirement.findMany({ where: { status: { in: ["Conforme", "Non conforme"] } }, include: { _count: { select: { evidences: true, controls: true, documents: true } } } }).then((l) => {
    add("compliance", "Exigences dites conformes sans mesure, document ni preuve", l.filter((r) => r.status === "Conforme" && !r._count.evidences && !r._count.controls && !r._count.documents));
    add("compliance", "Exigences non conformes sans commentaire", l.filter((r) => r.status === "Non conforme" && !r.comment));
  }));
  if (perms.asset_mapping) jobs.push(prisma.asset.findMany({ where: { criticality: { gte: 3 } }, include: { _count: { select: { risks: true } } } }).then((l) => {
    add("assets", "Actifs critiques sans propriétaire", l.filter((a) => !a.owner), "name");
    add("assets", "Actifs critiques sans risque étudié", l.filter((a) => !a._count.risks), "name");
  }));
  if (perms.documents) jobs.push(prisma.document.findMany({ where: { status: "Validé" } }).then((l) => {
    add("documents", "Documents validés sans fichier", l.filter((d) => !d.filePath));
    add("documents", "Documents validés sans date de revue", l.filter((d) => !d.reviewDate));
  }));
  if (perms.action_plan) jobs.push(prisma.action.findMany({ where: { status: { not: "Terminée" } } }).then((l) => add("actions", "Actions sans responsable ou sans échéance", l.filter((a) => !a.ownerId || !a.dueDate))));
  if (perms.third_parties) jobs.push(prisma.record.findMany({ where: { kind: "third_party" } }).then((l) => add("third_parties", "Fournisseurs critiques sans questionnaire", l.filter((t) => ["Élevée", "Critique"].includes(t.data.criticality) && !REGISTERS.third_party.closed.includes(t.status) && !Object.keys(t.data.answers || {}).length))));
  if (perms.privacy) jobs.push(prisma.record.findMany({ where: { kind: "processing" } }).then((l) => add("privacy", "Traitements sans base légale ou sans durée de conservation", l.filter((t) => t.status !== "Arrêté" && (!t.data.legalBasis || !t.data.retention)))));
  await Promise.all(jobs);
  return out;
}
