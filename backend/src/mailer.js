import nodemailer from "nodemailer";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { ADMIN_MODULE } from "./auth/permissions.js";
import { getSettings } from "./settings.js";

const MAIL_KEYS = [
  "smtp_host", "smtp_port", "smtp_secure", "smtp_user",
  "smtp_pass", "smtp_from", "signalement_notify_email",
];

/**
 * Configuration e-mail effective : ce qui est saisi dans l'interface (base de
 * données) a priorité, avec repli sur les variables d'environnement.
 */
export async function getMailConfig() {
  const s = await getSettings(MAIL_KEYS).catch(() => ({}));
  const host = s.smtp_host || env.SMTP_HOST || "";
  const port = parseInt(s.smtp_port || String(env.SMTP_PORT), 10) || 587;
  const secure = s.smtp_secure != null ? s.smtp_secure === "true" : env.SMTP_SECURE;
  const user = s.smtp_user || env.SMTP_USER || "";
  const pass = s.smtp_pass ? s.smtp_pass : env.SMTP_PASS || "";
  const from = s.smtp_from || env.SMTP_FROM;
  const notify = s.signalement_notify_email || env.SIGNALEMENT_NOTIFY_EMAIL || "";
  return { host, port, secure, user, pass, from, notify, enabled: !!host };
}

function buildTransport(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
  });
}

/**
 * Envoie un e-mail. Si le SMTP n'est pas configuré, l'e-mail est seulement
 * journalisé (l'application continue de fonctionner).
 */
export async function sendMail({ to, subject, text, html }, cfg) {
  const recipients = Array.isArray(to) ? to.filter(Boolean) : to ? [to] : [];
  if (!recipients.length) {
    console.warn("[mail] aucun destinataire, e-mail ignoré :", subject);
    return { sent: false, reason: "no_recipient" };
  }
  const c = cfg || (await getMailConfig());
  if (!c.enabled) {
    console.warn(`[mail] SMTP non configuré — e-mail non envoyé à ${recipients.join(", ")} : ${subject}`);
    return { sent: false, reason: "smtp_disabled" };
  }
  await buildTransport(c).sendMail({ from: c.from, to: recipients.join(", "), subject, text, html });
  return { sent: true };
}

/** Adresses e-mail des administrateurs (admin sur le module "administration"). */
export async function getAdminEmails() {
  const admins = await prisma.permission.findMany({
    where: { moduleKey: ADMIN_MODULE, level: "admin" },
    select: { userId: true },
  });
  if (!admins.length) return [];
  const users = await prisma.user.findMany({
    where: { id: { in: admins.map((a) => a.userId) }, status: "Actif" },
    select: { email: true },
  });
  return users.map((u) => u.email).filter(Boolean);
}

/** Notifie les administrateurs d'un nouveau signalement. */
export async function notifyNewSignalement(s) {
  const cfg = await getMailConfig();
  let recipients = cfg.notify ? [cfg.notify] : await getAdminEmails();
  if (!recipients.length) recipients = [env.SEED_ADMIN_EMAIL];

  const auteur = s.anonymous ? "Anonyme" : `${s.name || "Non précisé"}${s.email ? ` <${s.email}>` : ""}`;
  const subject = `[${env.ORG_NAME}] Nouveau signalement`;
  const lines = [
    `Un nouveau signalement a été déposé sur ${env.ORG_NAME}.`,
    "",
    `Auteur   : ${auteur}`,
    `Date     : ${new Date(s.createdAt || Date.now()).toLocaleString("fr-FR")}`,
    "",
    `Question :`,
    s.question || "(vide)",
  ];
  const text = lines.join("\n");
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const html = `
    <div style="font-family:Arial,sans-serif;font-size:14px;color:#212730">
      <p>Un nouveau signalement a été déposé sur <b>${esc(env.ORG_NAME)}</b>.</p>
      <p><b>Auteur :</b> ${esc(auteur)}<br><b>Date :</b> ${esc(new Date(s.createdAt || Date.now()).toLocaleString("fr-FR"))}</p>
      <p><b>Question :</b><br>${esc(s.question).replace(/\n/g, "<br>")}</p>
    </div>`;
  return sendMail({ to: recipients, subject, text, html }, cfg);
}

/** Envoie un e-mail de test avec la configuration enregistrée. */
export async function sendTestMail(to) {
  const cfg = await getMailConfig();
  if (!cfg.enabled) throw new Error("SMTP non configuré (renseignez au moins le serveur).");
  if (!to) throw new Error("Adresse de destination manquante.");
  await buildTransport(cfg).sendMail({
    from: cfg.from,
    to,
    subject: `[${env.ORG_NAME}] Test de configuration e-mail`,
    text: `Cet e-mail confirme que la configuration SMTP de ${env.ORG_NAME} fonctionne correctement.`,
  });
  return { sent: true, to };
}

/** Notifie le responsable d'une action du plan d'action qui vient de lui être assignée. */
export async function notifyActionAssigned(actionId) {
  const a = await prisma.action.findUnique({
    where: { id: actionId },
    include: {
      owner: { select: { displayName: true, email: true } },
      risk: { select: { title: true } },
      control: { select: { name: true } },
    },
  });
  if (!a || !a.owner || !a.owner.email) return { sent: false, reason: "no_owner" };
  const cfg = await getMailConfig();
  const due = a.dueDate ? new Date(a.dueDate).toLocaleDateString("fr-FR") : "non définie";
  const lines = [
    `Bonjour ${a.owner.displayName},`,
    "",
    `Une action du plan d'action ${env.ORG_NAME} vous a été assignée :`,
    "",
    `Titre    : ${a.title}`,
    `Priorité : ${a.priority}`,
    `Échéance : ${due}`,
  ];
  if (a.risk) lines.push(`Risque lié : ${a.risk.title}`);
  if (a.control) lines.push(`Mesure liée : ${a.control.name}`);
  if (a.description) lines.push("", a.description);
  return sendMail(
    { to: [a.owner.email], subject: `[${env.ORG_NAME}] Action assignée : ${a.title}`, text: lines.join("\n") },
    cfg
  );
}
