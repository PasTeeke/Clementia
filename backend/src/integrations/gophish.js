import { Agent } from "undici";
import { getSettings } from "../settings.js";

// Appelle l'API GoPhish. La clé part dans l'en-tête : dans l'adresse, elle finirait dans les journaux.
async function gophishFetch(path) {
  const s = await getSettings(["gophish_url", "gophish_api_key", "gophish_insecure"]);
  if (!s.gophish_url || !s.gophish_api_key)
    throw new Error("Intégration GoPhish non configurée");

  const base = s.gophish_url.replace(/\/+$/, "");
  const insecure = s.gophish_insecure === "true";
  const url = `${base}${path}`;

  const opts = { headers: { Authorization: `Bearer ${s.gophish_api_key}` } };
  if (insecure && base.startsWith("https"))
    opts.dispatcher = new Agent({ connect: { rejectUnauthorized: false } });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!res.ok) throw new Error(`GoPhish a répondu ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("GoPhish injoignable (délai dépassé)");
    throw new Error(e.message || "Erreur lors de l'appel à GoPhish");
  } finally {
    clearTimeout(timer);
  }
}

export async function gophishConfigured() {
  const s = await getSettings(["gophish_url", "gophish_api_key"]);
  return !!(s.gophish_url && s.gophish_api_key);
}

// Résumé des campagnes : GET /api/campaigns/summary
export async function getCampaignsSummary() {
  const data = await gophishFetch("/api/campaigns/summary");
  const list = Array.isArray(data?.campaigns) ? data.campaigns : [];
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    status: c.status,
    created_date: c.created_date,
    launch_date: c.launch_date,
    completed_date: c.completed_date,
    stats: {
      total: c.stats?.total ?? 0,
      sent: c.stats?.sent ?? 0,
      opened: c.stats?.opened ?? 0,
      clicked: c.stats?.clicked ?? 0,
      submitted_data: c.stats?.submitted_data ?? 0,
      reported: c.stats?.email_reported ?? 0,
    },
  }));
}

// Test de connexion : tente de lister les campagnes
export async function testConnection() {
  await gophishFetch("/api/campaigns/summary");
  return true;
}
