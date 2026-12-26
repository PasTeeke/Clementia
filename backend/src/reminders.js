// Rappels par e-mail : chacun reçoit ses actions, les administrateurs reçoivent toutes les échéances.
import { prisma } from "./db.js";
import { env } from "./env.js";
import { deadlines } from "./due.js";
import { getAdminEmails, getMailConfig, sendMail } from "./mailer.js";
import { getSettings, setSetting } from "./settings.js";
import { REGISTERS } from "./registers.js";

const KEYS = ["reminder_frequency", "reminder_days", "reminder_hour", "reminder_last"];
const clamp = (v, min, max, def) => { const n = parseInt(v, 10); return n >= min && n <= max ? n : def; };
export async function getReminders() {
  const s = await getSettings(KEYS);
  return { frequency: s.reminder_frequency || "never", days: clamp(s.reminder_days, 0, 90, 7), hour: clamp(s.reminder_hour, 0, 23, 8), last: s.reminder_last || null };
}
export async function saveReminders({ frequency, days, hour }) {
  if (["never", "daily", "weekly"].includes(frequency)) await setSetting("reminder_frequency", frequency);
  if (days !== undefined) await setSetting("reminder_days", String(clamp(days, 0, 90, 7)));
  if (hour !== undefined) await setSetting("reminder_hour", String(clamp(hour, 0, 23, 8)));
}

export const isDue = (cfg, now, todayKey) => cfg.frequency !== "never" && now.getHours() >= cfg.hour && cfg.last !== todayKey && (cfg.frequency === "daily" || now.getDay() === 1);

const line = (x) => `- ${x.date.toLocaleDateString("fr-FR")} ${x.days < 0 ? `(en retard de ${-x.days} j)` : x.days ? `(dans ${x.days} j)` : "(aujourd'hui)"} ${x.type} : ${x.title}${x.owner ? `, ${x.owner}` : ""}`;
const body = (list) => `${list.length} échéance(s) à suivre dans ${env.ORG_NAME} :\n\n${list.map(line).join("\n")}\n`;

// only : adresse unique, pour l'essai depuis l'administration.
export async function sendReminders(only) {
  const cfg = await getMailConfig(), { days } = await getReminders();
  if (!cfg.enabled) throw new Error("Serveur d'e-mail non configuré");
  const everything = Object.fromEntries(["action_plan", "risk_analysis", "documents", "evidence", "compliance", ...Object.values(REGISTERS).map((d) => d.module)].map((k) => [k, "admin"]));
  const list = (await deadlines(everything)).filter((x) => x.days <= days);
  const subject = `[${env.ORG_NAME}] ${list.length} échéance(s) à suivre`;
  if (only) { await sendMail({ to: only, subject, text: body(list) }, cfg); return { sent: 1, items: list.length }; }
  let sent = 0;
  const send = async (to, mine) => { if (mine.length) try { await sendMail({ to, subject: subject.replace(/\d+/, mine.length), text: body(mine) }, cfg); sent++; } catch (e) { console.error("[rappels]", e.message); } };
  const admins = await getAdminEmails();
  for (const to of admins) await send(to, list);
  const actions = await prisma.action.findMany({ where: { id: { in: list.filter((x) => x.view === "actions").map((x) => x.id) }, owner: { status: "Actif" } }, include: { owner: { select: { email: true } } } });
  for (const to of new Set(actions.map((a) => a.owner.email))) if (!admins.includes(to)) await send(to, list.filter((x) => actions.some((a) => a.id === x.id && a.owner.email === to)));
  return { sent, items: list.length };
}

export function startReminders() {
  const tick = async () => {
    const cfg = await getReminders(), now = new Date(), key = now.toLocaleDateString("sv-SE");
    if (!isDue(cfg, now, key)) return;
    await setSetting("reminder_last", key); // avant l'envoi : un échec ne doit pas renvoyer le même e-mail toutes les 10 minutes
    console.log("[rappels]", JSON.stringify(await sendReminders()));
  };
  setInterval(() => tick().catch((e) => console.error("[rappels]", e.message)), 10 * 60_000).unref();
}
