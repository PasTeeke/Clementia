import { Router } from "express";
import { requireAuth } from "../auth/middleware.js";
import { requireAdmin } from "../auth/permissions.js";
import { setSetting } from "../settings.js";
import { getMailConfig, sendTestMail } from "../mailer.js";
import { audit } from "../audit.js";

const router = Router();
router.use(requireAuth, requireAdmin); // réservé aux administrateurs de la plateforme

// GET /api/settings/mail — configuration SMTP (le mot de passe n'est jamais renvoyé)
router.get("/mail", async (_req, res) => {
  const c = await getMailConfig();
  res.json({
    host: c.host,
    port: c.port,
    secure: c.secure,
    user: c.user,
    from: c.from,
    notify: c.notify,
    configured: c.enabled,
    hasPassword: !!c.pass,
  });
});

// PUT /api/settings/mail — enregistre (le mot de passe n'est mis à jour que s'il est fourni)
router.put("/mail", async (req, res) => {
  const { host, port, secure, user, pass, from, notify } = req.body || {};
  if (host !== undefined) await setSetting("smtp_host", host || "");
  if (port !== undefined) await setSetting("smtp_port", String(parseInt(port, 10) || 587));
  if (secure !== undefined) await setSetting("smtp_secure", secure ? "true" : "false");
  if (user !== undefined) await setSetting("smtp_user", user || "");
  if (pass) await setSetting("smtp_pass", pass);
  if (from !== undefined) await setSetting("smtp_from", from || "");
  if (notify !== undefined) await setSetting("signalement_notify_email", notify || "");
  audit(req, "settings.mail", { entity: "Setting" });
  res.json({ ok: true });
});

// POST /api/settings/mail/test — envoie un e-mail de test (à l'adresse fournie ou à la sienne)
router.post("/mail/test", async (req, res) => {
  const to = (req.body && req.body.to) || req.user.email;
  try {
    const r = await sendTestMail(to);
    res.json({ ok: true, to: r.to });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

export default router;
