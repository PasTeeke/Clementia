# Configuration

Tout passe par des **variables d'environnement** (fichier `.env` lu par Docker Compose).
Le SMTP peut aussi être configuré **dans l'interface** (Administration → Envoi d'e-mails) ;
les valeurs saisies dans l'interface sont stockées en base et **priment** sur le `.env`.

## Application

| Variable | Défaut | Description |
|----------|--------|-------------|
| `NODE_ENV` | `development` | `production` active les contrôles stricts |
| `PORT` | `4000` | Port d'écoute |
| `CORS_ORIGIN` | vide | Adresse d'un autre site autorisé à appeler l'API. Vide : aucun |
| `TRUST_PROXY` | `false` | `true` derrière un reverse proxy (Caddy, Nginx…) |
| `ORG_NAME` | `Clementia` | Nom affiché (connexion, e-mails, page /question) |

## Secrets & comptes

| Variable | Défaut | Description |
|----------|--------|-------------|
| `JWT_SECRET` | `dev-secret-change-me` | **Obligatoire en production** (démarrage refusé sinon). `openssl rand -base64 48` |
| `JWT_EXPIRES` | `8h` | Durée de vie des jetons |
| `BCRYPT_ROUNDS` | `12` | Coût de hachage des mots de passe locaux |
| `LOGIN_RATE_WINDOW_MS` / `LOGIN_RATE_MAX` | 15 min / 10 | Anti brute-force sur la connexion |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | — | Compte administrateur créé au premier démarrage (tous droits) |

## Base de données

| Variable | Défaut | Description |
|----------|--------|-------------|
| `POSTGRES_USER` / `POSTGRES_DB` | `clementia` | Identifiants techniques |
| `POSTGRES_PASSWORD` | — | **Lettres et chiffres uniquement** (injecté dans l'URL de connexion) |

`DATABASE_URL` est construite automatiquement par Docker Compose, ne pas la définir à la main.

## E-mails (SMTP)

Utilisés pour notifier les **signalements** et les **actions assignées**. Si `SMTP_HOST`
est vide (et rien en base), les e-mails sont seulement journalisés.

| Variable | Défaut | Description |
|----------|--------|-------------|
| `SMTP_HOST` / `SMTP_PORT` | — / `587` | Serveur. 587 = STARTTLS, 465 = TLS implicite |
| `SMTP_SECURE` | `false` | `true` uniquement pour le port 465 |
| `SMTP_USER` / `SMTP_PASS` | — | Authentification (vide = SMTP ouvert interne) |
| `SMTP_FROM` | `Clementia <no-reply@…>` | Expéditeur affiché |
| `SIGNALEMENT_NOTIFY_EMAIL` | *(vide)* | Destinataire des signalements ; vide = tous les administrateurs |

## Active Directory / LDAPS (optionnel)

`LDAP_ENABLED=false` par défaut : seuls les comptes locaux existent. Une fois activé,
l'identité (prénom `givenName`, nom `sn`, e-mail `mail`, description `description`/`title`)
est récupérée de l'annuaire à chaque connexion. **Les droits ne viennent pas de l'AD** :
les comptes arrivent sans accès et un administrateur les attribue dans l'interface.

| Variable | Défaut | Description |
|----------|--------|-------------|
| `LDAP_URL` | `ldaps://ldap:636` | URL LDAPS du contrôleur de domaine |
| `LDAP_BASE_DN` | — | Base de recherche (ex. `DC=corp,DC=exemple,DC=fr`) |
| `LDAP_BIND_DN` / `LDAP_BIND_PASSWORD` | — | Compte de service (lecture seule suffit) |
| `LDAP_USER_FILTER` | sAMAccountName / UPN / uid / mail | `{username}` est remplacé par la saisie |
| `LDAP_DEFAULT_DOMAIN` | `clementia.local` | Suffixe e-mail si l'annuaire n'en fournit pas |
| `LDAP_TLS_REJECT_UNAUTHORIZED` | `true` | Vérifie le certificat de l'annuaire. Pour une autorité interne, renseigner `LDAP_CA` |
| `LDAP_CA` | — | Certificat CA (PEM) de l'AD |

## Fichiers

| Variable | Défaut | Description |
|----------|--------|-------------|
| `UPLOAD_DIR` | `uploads` (= `/app/uploads` en conteneur) | Stockage des documents/preuves, volume Docker `uploads_data` |

## HTTPS automatique

| Variable | Défaut | Description |
|----------|--------|-------------|
| `DOMAIN` | — | Domaine servi par Caddy (`docker-compose.https.yml`). L'e-mail Let's Encrypt = `SEED_ADMIN_EMAIL` |
