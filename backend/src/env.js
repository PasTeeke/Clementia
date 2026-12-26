import "dotenv/config";
import { assertJwtSecret } from "./check-secrets.js";

const bool = (v, d = false) =>
  v == null ? d : ["1", "true", "yes", "on"].includes(String(v).toLowerCase());

export const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: parseInt(process.env.PORT || "4000", 10),
  CORS_ORIGIN: process.env.CORS_ORIGIN || false,
  TRUST_PROXY: bool(process.env.TRUST_PROXY, false),
  ORG_NAME: process.env.ORG_NAME || "Clementia",
  BCRYPT_ROUNDS: parseInt(process.env.BCRYPT_ROUNDS || "12", 10),
  LOGIN_RATE_WINDOW_MS: parseInt(process.env.LOGIN_RATE_WINDOW_MS || "900000", 10),
  LOGIN_RATE_MAX: parseInt(process.env.LOGIN_RATE_MAX || "10", 10),

  JWT_SECRET: process.env.JWT_SECRET || (process.env.NODE_ENV === "development" ? "dev-secret" : ""),
  JWT_EXPIRES: process.env.JWT_EXPIRES || "8h",

  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || "admin@clementia.local",
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || (process.env.NODE_ENV === "development" ? "admin123" : ""),

  // --- Envoi d'e-mails (SMTP) ---
  // Renseignez au minimum SMTP_HOST pour activer l'envoi (sinon les e-mails sont
  // seulement journalisés). Sert notamment à notifier les signalements.
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: parseInt(process.env.SMTP_PORT || "587", 10),
  SMTP_SECURE: bool(process.env.SMTP_SECURE, false), // true = port 465 (TLS implicite)
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",
  SMTP_FROM: process.env.SMTP_FROM || "Clementia <no-reply@clementia.local>",
  // Destinataire des signalements. Vide = tous les administrateurs (admin du module
  // "administration"), avec repli sur SEED_ADMIN_EMAIL.
  SIGNALEMENT_NOTIFY_EMAIL: process.env.SIGNALEMENT_NOTIFY_EMAIL || "",
  get MAIL_ENABLED() {
    return !!this.SMTP_HOST;
  },

  // --- Active Directory / LDAPS (optionnel) ---
  LDAP_ENABLED: bool(process.env.LDAP_ENABLED, false),
  LDAP_URL: process.env.LDAP_URL || "ldaps://ldap:636",
  LDAP_BASE_DN: process.env.LDAP_BASE_DN || "dc=clementia,dc=local",
  LDAP_BIND_DN: process.env.LDAP_BIND_DN || "cn=admin,dc=clementia,dc=local",
  LDAP_BIND_PASSWORD: process.env.LDAP_BIND_PASSWORD || "adminpw",
  // {username} est remplacé par la saisie ; couvre AD (sAMAccountName/UPN) et LDAP générique
  LDAP_USER_FILTER:
    process.env.LDAP_USER_FILTER ||
    "(|(sAMAccountName={username})(userPrincipalName={username})(uid={username})(mail={username}))",
  LDAP_DEFAULT_DOMAIN: process.env.LDAP_DEFAULT_DOMAIN || "clementia.local",
  // En prod : laisser à true et fournir LDAP_CA. Pour un LDAP de test auto-signé : false.
  LDAP_TLS_REJECT_UNAUTHORIZED: bool(process.env.LDAP_TLS_REJECT_UNAUTHORIZED, true),
  LDAP_CA: process.env.LDAP_CA || null,
};

assertJwtSecret(env.JWT_SECRET);
