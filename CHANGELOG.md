# Changements

## Non publié

- README refait : visite guidée en images, schéma, cas d'usage, API, questions fréquentes et glossaire.

## 2.3.0

- Clementia a son propre dépôt, avec ses scripts : ils ne demandent plus le nom de l'application.
- `./install.sh --https` met en place le HTTPS avec un domaine, et `ADMIN_EMAIL` choisit l'identifiant du premier compte.
- Le README décrit l'installation, l'usage et chaque variable du `.env`.

## 2.2.0

- Le certificat de l'annuaire est vérifié par défaut, et aucun autre site ne peut appeler l'API (`CORS_ORIGIN` vide).
- La clé GoPhish ne passe plus dans l'adresse, et le certificat de GoPhish est vérifié par défaut.
- `backup.sh` chiffre les archives quand `BACKUP_KEY_FILE` est renseigné.

## 2.1.0

- Un compte d'annuaire ne peut plus prendre les droits d'un compte local qui porte le même e-mail. Pour passer un compte local à l'annuaire, supprimez-le d'abord.
- L'adresse IP d'un signalement n'est plus écrite dans les journaux de l'application.

## 2.0.0

- Interface refaite, en clair, en sombre et sur mobile.
- Référentiels fournis, audits, registres, EBIOS RM, échéances, rapports.
- Scripts `install.sh`, `backup.sh`, `restore.sh` et `update.sh`.
- Images en Node.js 24.
