import { Router } from "express";
import { getSetting, setSetting } from "../settings.js";
import { requireAuth } from "../auth/middleware.js";
import { requirePerm } from "../auth/permissions.js";
import { getCampaignsSummary, testConnection } from "../integrations/gophish.js";
import { audit } from "../audit.js";

const router = Router();

// Configuration : admin du module "phishing" — ne renvoie jamais la clé API
router.get("/config", requireAuth, requirePerm("phishing", "admin"), async (_req, res) => {
  const url = await getSetting("gophish_url", "");
  const key = await getSetting("gophish_api_key", "");
  const insecure = (await getSetting("gophish_insecure", "false")) === "true";
  res.json({ url, insecure, configured: !!(url && key) });
});

router.put("/config", requireAuth, requirePerm("phishing", "admin"), async (req, res) => {
  const { url, apiKey, insecure } = req.body || {};
  if (url !== undefined) await setSetting("gophish_url", url || "");
  if (apiKey) await setSetting("gophish_api_key", apiKey);
  if (insecure !== undefined) await setSetting("gophish_insecure", insecure ? "true" : "false");
  audit(req, "gophish.config", { entity: "Setting" });
  res.json({ ok: true });
});

router.post("/test", requireAuth, requirePerm("phishing", "admin"), async (_req, res) => {
  try {
    await testConnection();
    res.json({ ok: true });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Résultats : lecture pour qui a au moins "viewer" sur le module phishing
router.get("/campaigns", requireAuth, requirePerm("phishing", "viewer"), async (_req, res) => {
  try {
    res.json(await getCampaignsSummary());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

export default router;
