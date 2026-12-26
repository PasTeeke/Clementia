# Architecture

## Vue d'ensemble

```
Navigateur ──HTTPS──▶ Caddy (optionnel) ──▶ Backend Node/Express :4000
                                              │  sert l'interface (public/)
                                              │  API REST /api/*
                                              ├─▶ PostgreSQL 16 (Prisma)
                                              ├─▶ Annuaire AD via LDAPS (optionnel)
                                              ├─▶ GoPhish via API (optionnel)
                                              └─▶ SMTP (notifications, optionnel)
Volumes Docker : db_data (base) · uploads_data (fichiers documents/preuves)
```

Le front est une application single-page en HTML/JS vanilla servie par le back-end
(`backend/public/index.html`), plus une page publique `question.html` (`GET /question`).

## Modèle de droits

Table `Permission (userId, moduleKey, level)` : un niveau par utilisateur **et par module** :

| Niveau | Signification |
|---|---|
| *(absent)* | Aucun accès : le module n'apparaît pas |
| `viewer` | Lecture seule |
| `modificateur` | Création / édition / suppression dans le module |
| `admin` | Administration du module (ex. config GoPhish, création de référentiels) |

L'**administrateur de la plateforme** = `admin` sur le module spécial `administration`
(utilisateurs, droits, modules, listes de référence, SMTP, journal d'audit). Garde-fous :
impossible de se suspendre, se supprimer ou retirer son propre accès administrateur.
Chaque requête revalide le compte **en base** (statut, existence) : révocation immédiate.

## Modèle de données (entités principales)

| Entité | Rôle | Liens |
|---|---|---|
| `User` | Compte (prénom, nom, email, description, provider local/ldap) | → `Permission`, `Action.owner` |
| `Module` | Catalogue activable (`enabled`, `sortOrder`) | ← `Permission.moduleKey` |
| `Asset` | Actif du SI (criticité 1-4) | ↔ `AssetLink` (dépendances), ↔ `Risk` |
| `Risk` | Risque (vraisemblance × gravité, traitement, statut) | ↔ `Asset`, ↔ `Control`, ← `Action` |
| `Control` | Mesure de sécurité réutilisable | ↔ `Risk`, ↔ `Requirement`, ← `Evidence`, ← `Action` |
| `Action` | Tâche du plan d'action (échéance, priorité, statut) | → `User` (responsable), → `Risk`, → `Control` |
| `Framework` | Référentiel de conformité | → `Requirement` |
| `Requirement` | Exigence + évaluation (statut, commentaire) | ↔ `Control`, ↔ `Document`, ← `Evidence` |
| `Document` | GED (type, version, statut, fichier joint) | ↔ `Requirement` |
| `Evidence` | Preuve (fichier joint) | → `Control`, → `Requirement` |
| `Audit`, `AuditItem` | Évaluation datée d'un référentiel, pour un périmètre | → `Framework`, → `Requirement` |
| `Record` | Fiche d'un registre : incident, fournisseur, traitement, étape EBIOS RM… Les champs sont décrits dans `src/registers.js` et rangés dans `data` | liens gardés dans `data` |
| `Signalement` | Question déposée publiquement (anonyme possible) | — |
| `Setting` | Clé/valeur (SMTP, GoPhish) | — |
| `AuditLog` | Journal d'audit (qui, quoi, quand, IP) | — |

Les tables de liaison (`RiskAsset`, `RiskControl`, `RequirementControl`,
`RequirementDocument`, `AssetLink`) portent les relations plusieurs-à-plusieurs.

## Authentification

1. **Locale** : email + mot de passe (bcrypt). 2. **Active Directory** (si `LDAP_ENABLED`) :
bind d'un compte de service → recherche (`sAMAccountName`/UPN/uid/mail) → bind utilisateur
(vérification du mot de passe) → récupération de l'identité (`givenName`, `sn`, `mail`,
`description`), rafraîchie à chaque connexion. Compte provisionné **sans droit**.
Un JWT (8 h par défaut) est ensuite présenté en `Authorization: Bearer`.

## Fichiers, e-mails, audit

- **Uploads** (documents, preuves) : multer → volume `uploads_data` (`/app/uploads`),
  noms de stockage générés, téléchargement authentifié, 20 Mo max.
- **E-mails** (nodemailer) : configuration en base via l'interface (repli sur variables
  d'environnement). Notifient les signalements et les actions assignées.
- **Audit** : chaque écriture significative (login, CRUD métier, droits, modules,
  configuration) crée une entrée `AuditLog`, consultable par les administrateurs.

## Démarrage d'un conteneur

`docker-entrypoint.sh` : attente de la base → `prisma db push` (non destructif) →
`prisma/seed.js` (listes de référence, catalogue de modules, référentiel de démonstration,
compte admin initial avec tous les droits, idempotent) → `node src/index.js`.
