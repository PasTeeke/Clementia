import express from "express";
import "./async-routes.js";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./env.js";
import { prisma } from "./db.js";
import authRoutes from "./auth/routes.js";
import usersRoutes from "./routes/users.js";
import referenceRoutes from "./routes/reference.js";
import modulesRoutes from "./routes/modules.js";
import gophishRoutes from "./routes/gophish.js";
import signalementsRoutes from "./routes/signalements.js";
import settingsRoutes from "./routes/settings.js";
import assetsRoutes from "./routes/assets.js";
import risksRoutes from "./routes/risks.js";
import actionsRoutes from "./routes/actions.js";
import controlsRoutes from "./routes/controls.js";
import frameworksRoutes from "./routes/frameworks.js";
import documentsRoutes from "./routes/documents.js";
import evidenceRoutes from "./routes/evidence.js";
import dashboardRoutes from "./routes/dashboard.js";
import recordsRoutes from "./routes/records.js";
import libraryRoutes from "./routes/library.js";
import auditsRoutes from "./routes/audits.js";
import steeringRoutes from "./routes/steering.js";
import { startReminders } from "./reminders.js";
import auditlogRoutes from "./routes/auditlog.js";
import { notFound, errorHandler } from "./middleware/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = env.NODE_ENV === "production";

// --- Validation de la configuration au démarrage ---
function validateConfig() {
  if (isProd && env.LDAP_ENABLED && !env.LDAP_TLS_REJECT_UNAUTHORIZED)
    console.warn("[config] LDAP_TLS_REJECT_UNAUTHORIZED=false : le certificat LDAPS n'est pas vérifié.");
  if (!env.MAIL_ENABLED)
    console.warn("[config] SMTP non configuré (SMTP_HOST vide) : les e-mails de signalement ne seront pas envoyés.");
}
validateConfig();

const app = express();
if (env.TRUST_PROXY) app.set("trust proxy", 1);
app.disable("x-powered-by");

// CSP : on conserve les protections Helmet par défaut, on autorise les scripts en ligne de
// la page servie, et on retire upgrade-insecure-requests (compat HTTP direct ET HTTPS via proxy).
const cspDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();
cspDirectives["script-src"] = ["'self'", "'unsafe-inline'"];
cspDirectives["script-src-attr"] = ["'unsafe-inline'"];
delete cspDirectives["upgrade-insecure-requests"];
app.use(helmet({ contentSecurityPolicy: { directives: cspDirectives } }));
app.use(compression());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json({ limit: "1mb" }));
// Un signalement peut être anonyme : son adresse IP ne va pas dans les journaux.
app.use(morgan(isProd ? "combined" : "dev", { skip: (req) => req.originalUrl.startsWith("/api/signalements/public") }));

// Limitation des tentatives de connexion (anti brute-force)
const loginLimiter = rateLimit({
  windowMs: env.LOGIN_RATE_WINDOW_MS,
  max: env.LOGIN_RATE_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop de tentatives de connexion, réessayez plus tard." },
});

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "db_error" });
  }
});

// Configuration publique consommée par la page de connexion
app.get("/api/config", (_req, res) =>
  res.json({ orgName: env.ORG_NAME, ldapEnabled: env.LDAP_ENABLED })
);

// Un nom, un titre ou un code peut être modifié, jamais vidé.
app.use("/api", (req, res, next) => {
  const blank = req.method === "PATCH" && ["name", "title", "code"].some((k) => req.body?.[k] !== undefined && !String(req.body[k] ?? "").trim());
  blank ? res.status(400).json({ error: "Le nom ou le titre est requis" }) : next();
});
app.use("/api/auth/login", loginLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/reference", referenceRoutes);
app.use("/api/modules", modulesRoutes);
app.use("/api/integrations/gophish", gophishRoutes);
app.use("/api/signalements", signalementsRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/assets", assetsRoutes);
app.use("/api/risks", risksRoutes);
app.use("/api/actions", actionsRoutes);
app.use("/api/controls", controlsRoutes);
app.use("/api/frameworks", frameworksRoutes);
app.use("/api/documents", documentsRoutes);
app.use("/api/evidence", evidenceRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/audit", auditlogRoutes);
app.use("/api/records", recordsRoutes);
app.use("/api/library", libraryRoutes);
app.use("/api/audits", auditsRoutes);
app.use("/api/steering", steeringRoutes);

// Interface web servie par le backend
app.use(express.static(path.join(__dirname, "..", "public")));
// Page publique de question / signalement (URL propre, sans extension)
app.get("/question", (_req, res) =>
  res.sendFile(path.join(__dirname, "..", "public", "question.html"))
);

app.use("/api", notFound);
app.use(errorHandler);

const server = app.listen(env.PORT, () =>
  console.log(`Clementia API (${env.NODE_ENV}) → http://localhost:${env.PORT}`)
);

startReminders();

// --- Arrêt propre (signaux Docker/K8s) ---
async function shutdown(signal) {
  console.log(`\n${signal} reçu, arrêt en cours…`);
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
