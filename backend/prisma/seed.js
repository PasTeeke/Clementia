import bcrypt from "bcryptjs";
import { prisma } from "../src/db.js";
import { env } from "../src/env.js";
import { assertAdminPassword, PUBLISHED_PASSWORDS } from "../src/check-secrets.js";

const REFERENCE = {
  risk_source: ["Cybercriminel", "Crime organisé", "Hacktiviste", "Concurrent", "État", "Initié", "Erreur interne"],
  treatment: ["Réduire", "Accepter", "Transférer", "Éviter"],
  control_category: ["Gouvernance", "Technique", "Organisationnel", "Physique"],
  doc_type: ["Procédure", "Mode opératoire", "Ouverture de flux", "Dérogation", "Politique"],
  evidence_type: ["Document", "Capture d'écran", "Configuration", "Journal / Log", "Attestation", "Rapport"],
  asset_category: ["Application", "Donnée", "Service", "Réseau", "Cloud", "Identité", "Processus"],
};

// Catalogue des modules. "administration" gouverne utilisateurs, droits, modules,
// référentiels, SMTP et journal d'audit.
const MODULES = [
  ["administration", "Administration", "Administration", "Utilisateurs, droits, modules, listes de valeurs, e-mails, journal d'audit"],
  ["dashboard", "Tableau de bord", "Pilotage", "Vue d'ensemble : risques, actions, conformité, échéances"],
  ["steering", "Suivi et rapports", "Pilotage", "Échéances, contrôles de cohérence, rapport de direction, déclaration d'applicabilité"],
  ["action_plan", "Plan d'action", "Pilotage", "Actions, responsables, échéances"],
  ["recurring", "Contrôles périodiques", "Pilotage", "Tâches à refaire chaque semaine, mois ou année"],
  ["asset_mapping", "Actifs", "Risques", "Actifs, dépendances et besoins de sécurité"],
  ["risk_analysis", "Risques", "Risques", "Registre des risques : niveau brut, actuel et résiduel, acceptation"],
  ["ebios", "EBIOS RM", "Risques", "Les cinq ateliers de la méthode, jusqu'au registre des risques"],
  ["findings", "Constats et vulnérabilités", "Risques", "Écarts d'audit, tests d'intrusion, vulnérabilités"],
  ["incidents", "Incidents", "Risques", "Registre des incidents et retour d'expérience"],
  ["continuity", "Continuité d'activité", "Risques", "Activités critiques, délais de reprise, tests"],
  ["compliance", "Conformité", "Conformité", "Référentiels, évaluation, audits"],
  ["controls", "Mesures de sécurité", "Conformité", "Mesures reliées aux risques et aux exigences"],
  ["evidence", "Preuves", "Conformité", "Preuves rattachées aux mesures et aux exigences"],
  ["documents", "Documents", "Conformité", "Politiques, procédures et leur date de revue"],
  ["exceptions", "Dérogations", "Conformité", "Écarts acceptés pour un temps limité"],
  ["privacy", "Vie privée (RGPD)", "Conformité", "Registre des traitements, demandes de droits, violations"],
  ["third_parties", "Fournisseurs", "Tiers et personnes", "Fournisseurs, questionnaire de sécurité, contrats"],
  ["phishing", "Sensibilisation", "Tiers et personnes", "Résultats des campagnes GoPhish"],
  ["signalements", "Signalements", "Tiers et personnes", "Questions et signalements (formulaire public)"],
].map(([key, label, category, description], sortOrder) => ({ key, label, category, description, sortOrder }));

// Modules retirés du produit (nettoyés s'ils existent d'une version antérieure). Ces clés ne doivent pas resservir.
const REMOVED_MODULES = ["soc", "vulnerabilities", "reports", "audits"];

// Référentiel de démonstration (extrait, intitulés génériques) pour découvrir le module conformité.
const DEMO_FRAMEWORK = {
  name: "ISO/IEC 27001:2022 — extrait de démonstration",
  version: "2022",
  description: "Dix mesures de l'annexe A, à titre d'exemple. Le texte complet est payant : importez votre exemplaire avec « Ajouter toute une liste ».",
  requirements: [
    { code: "A.5.1",  title: "Politiques de sécurité de l'information" },
    { code: "A.5.9",  title: "Inventaire des actifs (informations et autres actifs associés)" },
    { code: "A.5.15", title: "Contrôle d'accès" },
    { code: "A.5.19", title: "Sécurité de l'information dans les relations fournisseurs" },
    { code: "A.5.24", title: "Planification et préparation de la gestion des incidents" },
    { code: "A.6.3",  title: "Sensibilisation et formation à la sécurité de l'information" },
    { code: "A.8.5",  title: "Authentification sécurisée" },
    { code: "A.8.7",  title: "Protection contre les logiciels malveillants" },
    { code: "A.8.8",  title: "Gestion des vulnérabilités techniques" },
    { code: "A.8.13", title: "Sauvegarde des informations" },
  ],
};

async function main() {
  for (const [category, values] of Object.entries(REFERENCE)) {
    let order = 0;
    for (const value of values) {
      await prisma.referenceItem.upsert({
        where: { category_value: { category, value } },
        update: { sortOrder: order },
        create: { category, value, sortOrder: order },
      });
      order++;
    }
  }
  console.log("Listes de référence initialisées.");

  await prisma.module.deleteMany({ where: { key: { in: REMOVED_MODULES } } });
  for (const m of MODULES) {
    await prisma.module.upsert({
      where: { key: m.key },
      update: { label: m.label, description: m.description, category: m.category, sortOrder: m.sortOrder },
      create: m,
    });
  }
  console.log("Catalogue des modules initialisé.");

  // Référentiel de démonstration si aucun référentiel n'existe encore
  if ((await prisma.framework.count()) === 0) {
    await prisma.framework.create({
      data: {
        name: DEMO_FRAMEWORK.name,
        version: DEMO_FRAMEWORK.version,
        description: DEMO_FRAMEWORK.description,
        requirements: {
          create: DEMO_FRAMEWORK.requirements.map((r, i) => ({ code: r.code, title: r.title, sortOrder: i })),
        },
      },
    });
    console.log("Référentiel de démonstration créé.");
  }

  // Compte administrateur initial (local). Créé si la base est vide.
  let admin = await prisma.user.findUnique({ where: { email: env.SEED_ADMIN_EMAIL } });
  if (!admin && (await prisma.user.count()) === 0) {
    assertAdminPassword(env.SEED_ADMIN_PASSWORD);
    admin = await prisma.user.create({
      data: {
        email: env.SEED_ADMIN_EMAIL,
        firstName: "Administrateur",
        lastName: "Clementia",
        displayName: "Administrateur Clementia",
        description: "Compte administrateur initial",
        provider: "local",
        passwordHash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, env.BCRYPT_ROUNDS),
      },
    });
    console.log(`Compte admin local créé : ${env.SEED_ADMIN_EMAIL}`);
  }

  // Installation antérieure : un mot de passe d'exemple encore en base est remplacé par celui de .env.
  if (admin?.passwordHash && PUBLISHED_PASSWORDS.some((p) => bcrypt.compareSync(p, admin.passwordHash))) {
    assertAdminPassword(env.SEED_ADMIN_PASSWORD);
    await prisma.user.update({ where: { id: admin.id }, data: { passwordHash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, env.BCRYPT_ROUNDS) } });
    console.log(`Mot de passe d'exemple remplacé pour ${admin.email}`);
  }

  // L'admin initial reçoit le niveau "admin" sur tous les modules (bootstrap, idempotent).
  if (admin) {
    for (const m of MODULES) {
      await prisma.permission.upsert({
        where: { userId_moduleKey: { userId: admin.id, moduleKey: m.key } },
        update: { level: "admin" },
        create: { userId: admin.id, moduleKey: m.key, level: "admin" },
      });
    }
    console.log("Droits administrateur attribués au compte initial.");
  }

  console.log("Seed terminé.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
