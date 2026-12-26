# Guide de déploiement

Déploiement de l'application avec Docker Compose. Une commande, et conçu pour **redéployer
sans perdre les données**.

L'authentification **Active Directory est optionnelle** (activée par `LDAP_ENABLED=true`).
Par défaut, l'application fonctionne avec des comptes locaux.

---

## Prérequis

Un serveur Linux avec **Docker** et **Docker Compose v2** (`docker compose version`).
Installation de Docker si besoin : `curl -fsSL https://get.docker.com | sh`.

---

## Installation automatique

`./install.sh` crée `.env`, génère les secrets et démarre l'application. `DOMAIN=grc.exemple.fr ./install.sh --https` ajoute Caddy et un certificat Let's Encrypt. Voir le [README](../README.md#installer).

Les étapes manuelles ci-dessous restent disponibles si vous préférez tout contrôler.

---

## 1. Configurer

```bash
cp .env.example .env
nano .env
```

Il y a **4 choses à renseigner**, tout le reste a des valeurs par défaut qui fonctionnent :

**1) `JWT_SECRET`** : la clé secrète qui sécurise les connexions (signature des jetons). Vous
ne l'inventez pas : vous la générez et vous collez le résultat. Lancez :
```bash
openssl rand -base64 48
```
puis collez la longue chaîne obtenue :
```ini
JWT_SECRET=k7Qx9f2... (le résultat de la commande)
```

**2) `POSTGRES_PASSWORD`** : un mot de passe pour la base de données. Choisissez-en un
(lettres et chiffres) ; vous n'avez pas à le retenir, il est utilisé en interne :
```ini
POSTGRES_PASSWORD=MotDePasseBaseDeDonnees123
```

**3) `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`** : le compte administrateur **créé au premier
démarrage**. Ce sont vos identifiants pour vous connecter à l'application la première fois :
```ini
SEED_ADMIN_EMAIL=admin@entreprise.com
SEED_ADMIN_PASSWORD=MonMotDePasseAdmin
```

**4) `ORG_NAME`** : le nom affiché en haut de la page de connexion :
```ini
ORG_NAME=Ma Société
```

**5) E-mails (SMTP) : pour recevoir les signalements.** Le formulaire public « Question /
signalement » envoie un e-mail aux administrateurs. Renseignez votre serveur SMTP :
```ini
SMTP_HOST=smtp.entreprise.com
SMTP_PORT=587            # 587 = STARTTLS (SMTP_SECURE=false) · 465 = TLS implicite (SMTP_SECURE=true)
SMTP_SECURE=false
SMTP_USER=clementia@entreprise.com
SMTP_PASS=__mot_de_passe_smtp__
SMTP_FROM=Clementia <no-reply@entreprise.com>
# Facultatif : adresse unique destinataire. Vide = tous les administrateurs.
SIGNALEMENT_NOTIFY_EMAIL=
```
> Si `SMTP_HOST` est laissé vide, l'application fonctionne mais les signalements ne sont
> qu'enregistrés (consultables dans le module **Signalements**), pas envoyés par e-mail.

C'est tout. Vous n'avez **pas** à toucher à la connexion de la base : `DATABASE_URL` est
construite automatiquement à partir du mot de passe ci-dessus. L'Active Directory reste
désactivé tant que `LDAP_ENABLED=false`. Avec l'AD activé, le prénom, le nom, l'e-mail et la
description des comptes sont récupérés automatiquement depuis l'annuaire (`givenName`, `sn`,
`mail`, `description`).

> Sécurisez le fichier : `chmod 600 .env`.

---

## 2. Déployer (toujours la dernière version stable)

```bash
docker compose build --pull        # reconstruit l'appli sur la dernière base + votre dernier code
docker compose up -d --pull always # tire les dernières images (PostgreSQL, Caddy) puis (re)démarre
```

Chaque déploiement récupère donc la **dernière version stable** des images et de votre code,
jamais une image figée. (En HTTPS, ajoutez `-f docker-compose.https.yml` aux deux commandes.)

Vérifiez que tout tourne :
```bash
docker compose ps
curl http://127.0.0.1:4000/api/health      # -> {"status":"ok"}
```

> **Versions des images.** Le back-end suit la dernière **LTS** de Node, et Caddy la dernière
> stable, vous êtes toujours à jour. PostgreSQL reste volontairement sur sa **majeure 16** :
> vous recevez tous les correctifs 16.x à chaque déploiement, mais pas un saut de version
> majeure qui rendrait le répertoire de données incompatible et **casserait la base** au
> redémarrage. Un changement de majeure PostgreSQL est une opération de migration délibérée,
> jamais un simple redéploiement.

---

## 3. Accès

La page de connexion et l'API sont servies sur le **port 4000**.

- **Directement** : ouvrez `http://localhost:4000` sur le serveur. Pour y accéder depuis une
  autre machine, mettez l'adresse du serveur dans `BIND_IP` (fichier `.env`).
  Connectez-vous avec `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
- **Avec un nom de domaine et/ou du HTTPS** : placez un reverse proxy (nginx, HAProxy, Traefik,
  Caddy… au choix) devant, pointant vers le port 4000, et mettez `TRUST_PROXY=true` dans `.env`.
  L'application n'a pas besoin de gérer le certificat : c'est le proxy qui s'en occupe.
- **HTTPS automatique (fourni)** : avec `DOMAIN` et `SEED_ADMIN_EMAIL` dans `.env`, lancez
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
  ```
  Caddy obtient et renouvelle le certificat Let's Encrypt automatiquement (ports 80/443) et le
  back-end n'est plus exposé directement. C'est ce que fait `./install.sh --https`.

---

## 4. Redéployer sans casser la base

Les données sont stockées dans le **volume Docker `db_data`**, indépendant des conteneurs.
Pour déployer une nouvelle version, relancez simplement :

```bash
docker compose up -d --build
```

L'application est reconstruite et redémarrée ; **la base et ses données sont conservées**. La
mise à jour du schéma au démarrage est non destructive (aucune donnée supprimée).

> ⚠️ La **seule** commande qui efface les données est `docker compose down -v` (le `-v` supprime
> le volume). Un `docker compose down` **sans** `-v` arrête l'appli et **garde** les données.

---

## 5. Sauvegarde et restauration

Voir le [README](../README.md#sauvegarder-et-restaurer).

---

## 6. Mise à jour

Lancez `./update.sh`. Le script sauvegarde avant de mettre à jour et revient en arrière si la nouvelle version ne démarre pas.

---

## 7. Dépannage

| Symptôme | Cause probable | Solution |
|----------|----------------|----------|
| Démarrage refusé : `JWT_SECRET…` | `JWT_SECRET` non renseigné | Le générer et le coller dans `.env` |
| Connexion `401` | mauvais identifiants | Vérifier `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` |
| Onglet « Active Directory » absent | `LDAP_ENABLED=false` | Passer à `true` puis `docker compose up -d` |
| `503 db_error` sur `/api/health` | base indisponible | `docker compose logs db` |
| Back-end redémarre en boucle | base pas prête | Voir les logs ; l'entrypoint réessaie 10× |
| Modifications non prises en compte | déploiement sans `--build` | Relancer avec `docker compose up -d --build` |

Active Directory et sécurité : [CONFIGURATION.md](CONFIGURATION.md), [SECURITY.md](SECURITY.md).

---

## 8. Désinstallation

```bash
docker compose down            # arrête, CONSERVE les données
docker compose down -v         # arrête ET SUPPRIME les données
```
