// Tous les registres sont décrits ici : la route, l'écran, le tri et les contrôles en découlent.
// Pour ajouter un registre, ajouter une entrée. Le module cité doit exister dans prisma/seed.js.
import { day } from "./fields.js";

const LEVELS = ["Faible", "Modérée", "Élevée", "Critique"];
const LEVELS_M = ["Faible", "Modéré", "Élevé", "Critique"];
const YES = ["Oui", "Non"];
const f = (key, label, type = "text", more = {}) => ({ key, label, type, ...more });
const pick = (key, label, options, more) => f(key, label, "select", { options, ...more });
const link = (key, label, to, many = true) => f(key, label, "link", { to, many });
const assets = link("assets", "Actifs concernés", "asset");
const actions = link("actions", "Actions", "action");

export const QUESTIONS = [
  "Une politique de sécurité approuvée et diffusée",
  "Un responsable de la sécurité désigné",
  "Une certification ou un audit externe de moins d'un an",
  "L'authentification multifacteur sur les accès à nos données",
  "Des droits d'accès revus au moins une fois par an",
  "Un personnel formé à la sécurité chaque année",
  "Nos données chiffrées pendant l'échange et au repos",
  "Des correctifs de sécurité appliqués dans des délais fixés",
  "Des sauvegardes testées et une copie hors ligne",
  "Un plan de continuité testé",
  "Une notification des incidents sous 48 heures",
  "Une liste à jour de ses propres sous-traitants",
  "Un hébergement des données dans l'Union européenne",
  "La restitution puis l'effacement de nos données en fin de contrat",
  "Un droit d'audit prévu au contrat",
];
// Oui = 1, Partiel = 0,5, Non = 0. Sans objet et sans réponse ne comptent pas.
export function score(answers = {}) {
  const v = Object.values(answers).map((a) => ({ Oui: 1, Partiel: 0.5, Non: 0 })[a]).filter((x) => x !== undefined);
  return v.length ? Math.round((100 * v.reduce((a, b) => a + b, 0)) / v.length) : null;
}

export const REGISTERS = {
  incident: { module: "incidents", label: "Incidents", one: "Nouvel incident", prefix: "INC", statuses: ["Ouvert", "En traitement", "Résolu", "Clos"], closed: ["Résolu", "Clos"], due: "Résolution prévue",
    fields: [f("detectedAt", "Détecté le", "date"), pick("severity", "Gravité", LEVELS, { column: true }), pick("type", "Type", ["Rançongiciel", "Hameçonnage", "Fuite de données", "Compte compromis", "Indisponibilité", "Perte ou vol", "Erreur humaine", "Fournisseur", "Autre"], { column: true }),
      f("description", "Ce qui s'est passé", "area"), f("impact", "Conséquences", "area"), f("response", "Actions menées", "area"), pick("notify", "Autorité à prévenir (CNIL, ANSSI, assureur…)", ["À évaluer", ...YES]), f("notifiedAt", "Autorité prévenue le", "date"), f("lessons", "Cause et leçons tirées", "area"),
      assets, link("risks", "Risques liés", "risk"), link("thirdParties", "Fournisseurs concernés", "third_party"), actions] },

  finding: { module: "findings", label: "Constats", one: "Nouveau constat", prefix: "CST", statuses: ["Ouvert", "En correction", "Corrigé", "Accepté"], closed: ["Corrigé", "Accepté"], due: "À corriger avant",
    fields: [pick("severity", "Gravité", LEVELS, { column: true }), pick("origin", "Origine", ["Audit interne", "Audit externe", "Test d'intrusion", "Contrôle", "Autorité", "Autre"], { column: true }), f("description", "Constat", "area"), f("recommendation", "Recommandation", "area"), assets, link("controls", "Mesures concernées", "control"), actions] },
  vulnerability: { module: "findings", label: "Vulnérabilités", one: "Nouvelle vulnérabilité", prefix: "VUL", statuses: ["À évaluer", "À corriger", "Corrigée", "Acceptée", "Faux positif"], closed: ["Corrigée", "Acceptée", "Faux positif"], due: "À corriger avant", toRisk: true,
    fields: [f("cve", "Identifiant CVE", "text", { column: true }), pick("severity", "Gravité", LEVELS, { column: true }), f("cvss", "Score CVSS", "number", { max: 10, column: true }), pick("exploited", "Exploitée activement", ["Inconnu", ...YES]), f("description", "Description", "area"), f("fix", "Correction prévue", "area"), assets, link("risks", "Risques liés", "risk"), actions] },

  third_party: { module: "third_parties", label: "Fournisseurs", one: "Nouveau fournisseur", prefix: "FRS", statuses: ["À évaluer", "Validé", "Sous réserve", "Refusé", "Terminé"], closed: ["Refusé", "Terminé"], due: "Prochaine évaluation", questions: QUESTIONS,
    fields: [pick("criticality", "Criticité", LEVELS, { column: true }), pick("service", "Service rendu", ["Hébergement", "Logiciel en ligne", "Infogérance", "Télécom", "Conseil", "Sécurité", "Autre"], { column: true }), f("country", "Pays"), f("contact", "Contact"), pick("personalData", "Traite nos données personnelles", YES), pick("ictCritical", "Soutient une fonction critique (DORA)", YES), pick("replaceable", "Remplaçable", ["Facilement", "Difficilement", "Non"]), f("lei", "Code LEI (DORA)"), f("exitPlan", "Plan de sortie", "area"), assets, link("documents", "Documents", "document"), actions] },
  contract: { module: "third_parties", label: "Contrats", one: "Nouveau contrat", prefix: "CTR", statuses: ["En négociation", "Actif", "Résilié", "Expiré"], closed: ["Résilié", "Expiré"], due: "Fin ou préavis",
    fields: [link("thirdParty", "Fournisseur", "third_party", false), f("startDate", "Début", "date"), f("amount", "Montant annuel (€)", "number"), pick("securityClauses", "Clauses de sécurité", ["Oui", "Partiel", "Non"], { column: true }), pick("auditRight", "Droit d'audit", YES), pick("dpa", "Clauses RGPD (article 28)", ["Oui", "Non", "Sans objet"], { column: true }), f("subcontractors", "Sous-traitants ultérieurs", "area"), f("notes", "Notes", "area"), link("documents", "Documents", "document")] },

  exception: { module: "exceptions", label: "Dérogations", one: "Nouvelle dérogation", prefix: "DER", statuses: ["Demandée", "Approuvée", "Refusée", "Terminée"], closed: ["Refusée", "Terminée"], due: "Fin de validité", needs: { status: "Approuvée", fields: ["approvedBy"], due: true },
    fields: [f("reason", "Pourquoi", "area"), pick("severity", "Risque induit", LEVELS_M, { column: true }), f("compensation", "Mesures compensatoires", "area"), f("requester", "Demandeur"), f("approvedBy", "Approuvée par", "text", { column: true }), assets, link("controls", "Mesures non appliquées", "control"), link("requirements", "Exigences concernées", "requirement"), link("risks", "Risques liés", "risk")] },

  processing: { module: "privacy", label: "Traitements", one: "Nouveau traitement", prefix: "TRT", statuses: ["À compléter", "Actif", "Arrêté"], closed: ["Arrêté"], due: "Prochaine revue",
    fields: [f("purpose", "Finalité", "area"), pick("legalBasis", "Base légale", ["Consentement", "Contrat", "Obligation légale", "Intérêts vitaux", "Mission d'intérêt public", "Intérêt légitime"], { column: true }), f("people", "Personnes concernées"), f("dataTypes", "Données traitées", "area"), pick("sensitive", "Données sensibles", YES, { column: true }), f("recipients", "Destinataires", "area"), f("retention", "Durée de conservation", "text", { column: true }), f("transfers", "Transferts hors UE et garanties"), f("security", "Mesures de sécurité", "area"), pick("dpia", "Analyse d'impact (AIPD)", ["À évaluer", "Non requise", "À faire", "Faite"], { column: true }), f("controller", "Responsable de traitement"), link("thirdParties", "Sous-traitants", "third_party"), assets, link("documents", "Documents", "document")] },
  rights_request: { module: "privacy", label: "Demandes de droits", one: "Nouvelle demande", prefix: "DRT", statuses: ["Reçue", "En cours", "Répondue", "Refusée"], closed: ["Répondue", "Refusée"], due: "Réponse avant", autoDue: { from: "receivedAt", months: 1 },
    fields: [f("receivedAt", "Reçue le", "date", { required: true }), pick("right", "Droit", ["Accès", "Rectification", "Effacement", "Opposition", "Limitation", "Portabilité"], { column: true }), pick("identity", "Identité vérifiée", YES), f("answeredAt", "Répondue le", "date"), f("notes", "Suivi", "area"), link("processings", "Traitements concernés", "processing")] },
  breach: { module: "privacy", label: "Violations de données", one: "Nouvelle violation", prefix: "VIO", statuses: ["À évaluer", "Notifiée", "Documentée sans notification"], closed: ["Notifiée", "Documentée sans notification"], due: "Notification CNIL avant", autoDue: { from: "knownAt", days: 3 },
    fields: [f("knownAt", "Connue le", "date", { required: true }), pick("nature", "Nature", ["Confidentialité", "Intégrité", "Disponibilité"], { column: true }), f("people", "Nombre de personnes", "number", { column: true }), pick("severity", "Risque pour les personnes", ["Aucun", "Risque", "Risque élevé"], { column: true }), f("description", "Faits", "area"), f("consequences", "Conséquences probables", "area"), f("response", "Mesures prises", "area"), f("notifiedAt", "CNIL prévenue le", "date"), pick("informed", "Personnes informées", ["Oui", "Non", "Non requis"]), link("incidents", "Incident lié", "incident"), link("processings", "Traitements concernés", "processing")] },

  bia: { module: "continuity", label: "Activités critiques", one: "Nouvelle activité", prefix: "ACT", statuses: ["À analyser", "Analysée", "Abandonnée"], closed: ["Abandonnée"], due: "Prochaine revue",
    fields: [f("description", "Activité", "area"), pick("severity", "Gravité d'un arrêt", LEVELS, { column: true }), f("rto", "Reprise visée, RTO (heures)", "number", { column: true }), f("rpo", "Perte de données admise, RPO (heures)", "number", { column: true }), f("mtpd", "Arrêt maximal supportable (heures)", "number"), f("peak", "Périodes sensibles"), f("fallback", "Mode dégradé", "area"), f("recovery", "Procédure de reprise", "area"), assets, link("thirdParties", "Fournisseurs nécessaires", "third_party"), link("documents", "Plans et procédures", "document")] },
  exercise: { module: "continuity", label: "Tests et exercices", one: "Nouveau test", prefix: "TST", statuses: ["Prévu", "Réussi", "Réussi avec écarts", "Échoué"], closed: ["Réussi", "Réussi avec écarts", "Échoué"], due: "Date prévue",
    fields: [pick("type", "Type", ["Restauration", "Reprise informatique", "Crise sur table", "Alerte et appel", "Autre"], { column: true }), f("scenario", "Scénario", "area"), f("measured", "Durée de reprise mesurée (heures)", "number", { column: true }), f("result", "Résultat et écarts", "area"), link("activities", "Activités testées", "bia"), actions] },

  periodic: { module: "recurring", label: "Contrôles périodiques", one: "Nouveau contrôle périodique", prefix: "PER", statuses: ["Actif", "Suspendu"], closed: ["Suspendu"], due: "Prochaine échéance", periodic: true,
    fields: [pick("frequency", "Fréquence", ["Chaque semaine", "Chaque mois", "Chaque trimestre", "Chaque semestre", "Chaque année"], { column: true, required: true }), f("procedure", "Comment faire", "area"), f("lastDone", "Fait la dernière fois", "date", { column: true, auto: true }), link("controls", "Mesures vérifiées", "control"), assets] },

  study: { module: "ebios", label: "1. Cadrage", one: "Nouvelle étude", prefix: "ETU", statuses: ["En cours", "Validée", "Archivée"], closed: ["Archivée"], due: "Prochaine revue",
    fields: [f("mission", "Mission étudiée", "area"), f("scope", "Périmètre", "area"), f("participants", "Participants"), f("baseline", "Socle de sécurité et écarts", "area"), assets] },
  feared: { module: "ebios", label: "Événements redoutés", one: "Nouvel événement redouté", prefix: "ER", statuses: ["À valider", "Retenu", "Écarté"], closed: [], study: true,
    fields: [f("value", "Valeur métier touchée", "text", { column: true }), pick("impactLevel", "Gravité", ["1", "2", "3", "4"], { column: true }), f("impacts", "Impacts", "area"), assets] },
  rovt: { module: "ebios", label: "2. Sources de risque", one: "Nouveau couple source et objectif", prefix: "SR", statuses: ["À valider", "Retenu", "Écarté"], closed: [], study: true, level: ["Pertinence", ["motivation", "resources", "activity"], (m, r, a) => Math.round((m + r + a) / 3)],
    fields: [f("source", "Source de risque", "text", { column: true }), f("objective", "Objectif visé", "text", { column: true }), pick("motivation", "Motivation", ["1", "2", "3", "4"]), pick("resources", "Ressources", ["1", "2", "3", "4"]), pick("activity", "Activité", ["1", "2", "3", "4"]), f("notes", "Notes", "area")] },
  stakeholder: { module: "ebios", label: "3. Parties prenantes", one: "Nouvelle partie prenante", prefix: "PP", statuses: ["À valider", "Retenue", "Écartée"], closed: [], study: true, level: ["Niveau de menace", ["dependency", "penetration", "maturity", "trust"], (d, p, m, t) => Math.round((10 * d * p) / (m * t)) / 10],
    fields: [pick("dependency", "Dépendance", ["1", "2", "3", "4"]), pick("penetration", "Pénétration", ["1", "2", "3", "4"]), pick("maturity", "Maturité cyber", ["1", "2", "3", "4"]), pick("trust", "Confiance", ["1", "2", "3", "4"]), link("thirdParties", "Fournisseur", "third_party"), f("measures", "Mesures sur l'écosystème", "area")] },
  strategic: { module: "ebios", label: "Scénarios stratégiques", one: "Nouveau scénario stratégique", prefix: "SS", statuses: ["À valider", "Retenu", "Écarté"], closed: [], study: true,
    fields: [f("path", "Chemin d'attaque", "area"), pick("impactLevel", "Gravité", ["1", "2", "3", "4"], { column: true }), link("rovts", "Source de risque", "rovt"), link("feared", "Événements redoutés", "feared"), link("stakeholders", "Parties prenantes utilisées", "stakeholder")] },
  operational: { module: "ebios", label: "4. Scénarios opérationnels", one: "Nouveau scénario opérationnel", prefix: "SO", statuses: ["À valider", "Retenu", "Écarté"], closed: [], study: true, toRisk: true,
    fields: [f("description", "Mode opératoire", "area"), pick("likelihood", "Vraisemblance", ["1", "2", "3", "4"], { column: true }), pick("impactLevel", "Gravité", ["1", "2", "3", "4"], { column: true }), link("strategic", "Scénario stratégique", "strategic"), assets, link("controls", "Mesures existantes", "control"), link("risks", "5. Risque à traiter", "risk")] },
};
for (const d of Object.values(REGISTERS)) if (d.study) d.fields.unshift(link("study", "Étude", "study", false));

export function computed(def, data) {
  const out = {};
  if (def.questions) out.score = score(data.answers);
  if (def.level) {
    const v = def.level[1].map((k) => Number(data[k]) || 0);
    out.level = v.every(Boolean) ? def.level[2](...v) : null;
  }
  return out;
}

export function addMonths(date, n) {
  const d = new Date(date), wanted = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(wanted, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
}
const MONTHS = { "Chaque mois": 1, "Chaque trimestre": 3, "Chaque semestre": 6, "Chaque année": 12 };
export const nextDue = (from, frequency) => (MONTHS[frequency] ? addMonths(from, MONTHS[frequency]) : new Date(+new Date(from) + 7 * 864e5));

// Vérifie et nettoie une fiche. `current` : la fiche déjà en base lors d'une modification.
export function readRecord(def, body, current) {
  const bad = (message) => { throw Object.assign(new Error(message), { status: 400, publicMessage: message }); };
  const out = { data: { ...(current?.data || {}) } };
  if (body.title !== undefined || !current) out.title = String(body.title ?? "").trim() || bad("Le titre est requis");
  if (body.status !== undefined || !current) {
    out.status = body.status || def.statuses[0];
    if (!def.statuses.includes(out.status)) bad("Statut invalide");
  }
  if (body.owner !== undefined) out.owner = String(body.owner || "").trim() || null;
  if (body.dueDate !== undefined) { out.dueDate = day(body.dueDate); if (body.dueDate && !out.dueDate) bad("Date invalide"); }

  const given = body.data || {};
  for (const x of def.fields) {
    if (given[x.key] === undefined) { if (x.required && !out.data[x.key]) bad(`« ${x.label} » est requis`); continue; }
    let v = given[x.key];
    if (x.type === "link") v = [...new Set([].concat(v || []).map(String))].slice(0, x.many ? 200 : 1);
    else if (v === "" || v == null) v = null;
    else if (x.type === "number") { v = Number(v); if (!Number.isFinite(v) || v < 0 || v > (x.max ?? 1e12)) bad(`« ${x.label} » : nombre invalide`); }
    else if (x.type === "date") { const d = day(v); if (!d) bad(`« ${x.label} » : date invalide`); v = d.toISOString().slice(0, 10); }
    else if (x.type === "select") { if (!x.options.includes(v)) bad(`« ${x.label} » : choix inconnu`); }
    else v = String(v).slice(0, 10000);
    if (x.required && !v) bad(`« ${x.label} » est requis`);
    out.data[x.key] = v;
  }
  if (def.questions && given.answers !== undefined)
    out.data.answers = Object.fromEntries(def.questions.map((_, i) => [i, given.answers?.[i]]).filter(([, a]) => ["Oui", "Partiel", "Non", "Sans objet"].includes(a)));

  const due = out.dueDate === undefined ? current?.dueDate : out.dueDate;
  if (!due) {
    const from = def.autoDue && out.data[def.autoDue.from];
    if (from) out.dueDate = def.autoDue.months ? addMonths(from, def.autoDue.months) : new Date(+new Date(from) + def.autoDue.days * 864e5);
    else if (def.periodic) out.dueDate = nextDue(new Date(new Date().toISOString().slice(0, 10)), out.data.frequency);
  }
  const need = def.needs;
  if (need && (out.status ?? current?.status) === need.status) {
    for (const k of need.fields) if (!out.data[k]) bad(`Pour ce statut, remplissez « ${def.fields.find((x) => x.key === k).label} »`);
    if (need.due && !due) bad(`Pour ce statut, remplissez « ${def.due} »`);
  }
  return out;
}
