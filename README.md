# Clementia

Clementia suit la gouvernance, les risques et la conformité (GRC) d'une organisation : risques, référentiels, audits, incidents, fournisseurs, RGPD et continuité, reliés entre eux. Elle s'adresse à un RSSI, un DPO ou une petite équipe sécurité qui veut quitter les tableurs.

![Tableau de bord : chiffres, échéances des 30 jours et matrice des risques](docs/images/clementia-tableau.jpg)

## Sommaire

- [Fonctions](#fonctions)
- [Cas d'usage](#cas-dusage)
- [Comment ça marche](#comment-ça-marche)
- [Installer](#installer)
- [Premiers pas](#premiers-pas)
- [Utiliser](#utiliser)
- [Visite guidée](#visite-guidée)
- [Ouvrir l'accès](#ouvrir-laccès)
- [Configurer](#configurer)
- [Comptes et droits](#comptes-et-droits)
- [Sauvegarder et restaurer](#sauvegarder-et-restaurer)
- [Mettre à jour](#mettre-à-jour)
- [Arrêter ou désinstaller](#arrêter-ou-désinstaller)
- [API](#api)
- [Dépannage](#dépannage)
- [Questions fréquentes](#questions-fréquentes)
- [Sécurité et limites](#sécurité-et-limites)
- [Commandes utiles](#commandes-utiles)
- [Contenu du dépôt](#contenu-du-dépôt)
- [Glossaire](#glossaire)
- [Documentation](#documentation)
- [Travailler sur le code](#travailler-sur-le-code)
- [Licence](#licence)

## Fonctions

| Module | Contenu |
|---|---|
| Tableau de bord | Chiffres, matrice des risques, échéances des 30 jours, premiers pas |
| Suivi et rapports | Toutes les échéances, contrôles de cohérence, rapport de direction et déclaration d'applicabilité (PDF par l'impression) |
| Plan d'action | Responsable prévenu par e-mail, échéance, retard |
| Contrôles périodiques | Tâches à refaire chaque semaine, mois, trimestre, semestre ou année |
| Actifs | Criticité, besoins en disponibilité, intégrité, confidentialité et traçabilité, dépendances |
| Risques | Niveau brut, actuel et visé, 15 scénarios types, acceptation avec date de fin, revue |
| EBIOS RM | Les cinq ateliers, puis création du risque |
| Constats et vulnérabilités | Gravité, correction, création d'une action ou d'un risque |
| Incidents | Traitement, notification, leçons tirées |
| Continuité d'activité | Activités critiques (RTO, RPO), tests et exercices |
| Conformité | Référentiels, évaluation, maturité de 0 à 5, audits datés par périmètre |
| Mesures de sécurité | 37 mesures proposées, reliées aux exigences de même thème |
| Preuves, Documents | Fichiers joints (20 Mo), date d'expiration ou de revue |
| Dérogations | Approbation et fin de validité obligatoires |
| Vie privée (RGPD) | Registre des traitements, demandes de droits (échéance à un mois), violations (échéance à 72 heures) |
| Fournisseurs | Questionnaire de sécurité noté, contrats, repères DORA |
| Sensibilisation | Résultats des campagnes GoPhish |
| Signalements | Formulaire public sur `/question`, anonyme ou avec son nom |
| Administration | Comptes, droits, modules, listes, e-mails, rappels, journal d'audit |

### Référentiels fournis

Dans *Conformité*, la bibliothèque ajoute en un clic :

- le guide d'hygiène de l'ANSSI (42 mesures et leur niveau renforcé) ;
- NIST CSF 2.0, en anglais ;
- NIS 2, RGPD et DORA, en résumés rédigés pour Clementia. Le texte officiel fait foi.

Un court extrait d'ISO/IEC 27001 sert de démonstration. Le texte complet est protégé et n'est pas fourni. Si vous l'avez acheté, collez votre liste avec « Ajouter toute une liste ».

## Cas d'usage

**Partir de zéro dans une PME.** Ajoutez le guide d'hygiène de l'ANSSI. Évaluez les 42 mesures en une ou deux réunions. Les réponses « Non conforme » deviennent des actions.

**Savoir où vous en êtes de NIS 2.** Ajoutez le résumé NIS 2, reliez-le aux mesures déjà décrites, puis regardez ce qui reste sans réponse. Vérifiez chaque point dans le texte officiel.

**Préparer un audit.** Créez un audit daté sur le périmètre choisi. Rassemblez les preuves, puis imprimez la déclaration d'applicabilité.

**Traiter une fuite de données.** Ouvrez une violation dans *Vie privée*. L'échéance de 72 heures apparaît dans le suivi. Reliez l'incident et les actions.

**Présenter à la direction.** Le rapport réunit les risques élevés, les retards et l'avancement par référentiel.

## Comment ça marche

```mermaid
flowchart LR
  A[Actifs] --> R[Risques]
  M[Mesures] --> R
  M --> E[Exigences]
  P[Preuves] --> E
  D[Documents] --> E
  E --> T[Référentiels et audits]
  C[Constats et incidents] --> X[Plan d'action]
  C --> R
```

L'idée est de décrire une chose une seule fois. Une mesure, par exemple la sauvegarde quotidienne, réduit des risques et répond à des exigences de plusieurs référentiels.

| Service Compose | Rôle | Port | Données |
|---|---|---|---|
| `backend` | Interface, API, rappels | 4000, sur la machine seulement | Volume `uploads_data` : fichiers joints |
| `db` | Base PostgreSQL 16 | aucun port publié | Volume `db_data` |

### Adresses contactées sur Internet

Aucune en marche normale. Clementia ne sort que vers les services que vous réglez : serveur SMTP, GoPhish, annuaire LDAP. Seule la construction de l'image télécharge des paquets.

## Installer

Il faut une machine Linux ou macOS avec Docker, son plugin `docker compose`, `git` et `openssl`. Sous Linux, si Docker manque : `curl -fsSL https://get.docker.com | sudo sh`. Prévoyez 1 Go de mémoire et 2 Go de disque, plus la place des fichiers joints.

### Avec le script

```bash
git clone https://github.com/PasTeeke/Clementia.git
cd Clementia
ADMIN_EMAIL=vous@exemple.fr ./install.sh
```

Remplacez l'adresse par la vôtre : elle sert d'identifiant. Le script :

1. crée `.env` à partir de `.env.example` et y écrit des secrets tirés au hasard ;
2. construit l'image et démarre les conteneurs ;
3. attend que l'application réponde ;
4. affiche l'adresse, l'identifiant et le mot de passe.

L'interface est alors sur `http://localhost:4000`. Le mot de passe reste lisible dans `.env`, à la ligne `SEED_ADMIN_PASSWORD`. Relancer le script ne change pas un `.env` déjà présent.

### À la main

```bash
cp .env.example .env
chmod 600 .env
```

Remplissez dans `.env` :

- `JWT_SECRET` : le résultat de `openssl rand -hex 32` ;
- `POSTGRES_PASSWORD` : le résultat de `openssl rand -hex 24` ;
- `SEED_ADMIN_EMAIL` et `SEED_ADMIN_PASSWORD` : votre premier compte.

Puis démarrez :

```bash
docker compose up -d --build
```

## Premiers pas

La carte « Premiers pas » du tableau de bord suit le même ordre :

1. *Administration → Utilisateurs* : créez les comptes et donnez leurs droits, module par module.
2. *Administration → Modules* : coupez ce qui ne vous sert pas. Les données sont gardées.
3. *Actifs* : déclarez ce qui compte (serveurs, applications, données, prestataires).
4. *Conformité* : ajoutez un référentiel. Le guide de l'ANSSI est un bon départ.
5. *Risques* : partez d'un des 15 scénarios types et adaptez-le.

## Utiliser

**Évaluer la conformité.** Ouvrez un référentiel, puis une exigence : statut, maturité, commentaire, preuves, mesures liées. Pour une revue officielle, créez un audit daté : il garde sa propre évaluation, sur le périmètre choisi.

**Suivre un risque.** Donnez un niveau actuel et un niveau visé, reliez les actifs et les mesures. « Accepter » demande une date de fin, et la revue revient dans les échéances.

**Ne rien oublier.** *Suivi et rapports* réunit toutes les dates : actions, revues, preuves qui expirent, contrats, notifications à la CNIL. Les rappels partent par e-mail si le SMTP est réglé.

**Préparer un comité.** Le rapport de direction et la déclaration d'applicabilité s'impriment en PDF depuis le navigateur.

**Recevoir des signalements.** Donnez l'adresse `/question` à vos collègues. Le formulaire est public, et chacun choisit de donner son nom ou non.

Les liens entre mesures et exigences sont proposés par thème. Relisez-les avant un audit.

### Coter un risque

Le score est le produit de la vraisemblance et de la gravité. Donnez trois niveaux : brut (sans mesure), actuel (avec les mesures en place) et visé (après le plan d'action). L'écart entre actuel et visé justifie les actions.

### Noter la maturité

| Note | Repère proposé |
|---|---|
| 0 Inexistant | Rien n'existe |
| 1 Improvisé | Fait au cas par cas |
| 2 Reproductible | Fait régulièrement, sans règle écrite |
| 3 Défini | Écrit et appliqué |
| 4 Mesuré | Suivi par des contrôles |
| 5 Optimisé | Amélioré à partir des résultats |

Ces repères sont une aide. Si votre référentiel définit les siens, utilisez-les et notez-le dans un document.

## Visite guidée

Les captures montrent des données fictives.

### Tableau de bord

![Tableau de bord : chiffres, échéances et matrice des risques](docs/images/clementia-tableau.jpg)

Les chiffres du moment, la matrice des risques et les échéances des 30 jours. La carte « Premiers pas » guide une installation neuve.

### Échéances

![Liste des échéances de tous les modules](docs/images/clementia-echeances.jpg)

Toutes les dates au même endroit : actions, revues, incidents, constats, contrats. Les retards sont en rouge. La liste se filtre et s'exporte en CSV.

### Rapport de direction

![Rapport de direction prêt à imprimer](docs/images/clementia-rapport.jpg)

Une synthèse à imprimer en PDF depuis le navigateur.

### Déclaration d'applicabilité

![Déclaration d'applicabilité d'un référentiel](docs/images/clementia-applicabilite.jpg)

Pour chaque exigence : retenue ou non, statut et justification.

### Plan d'action

![Actions avec responsable et échéance](docs/images/clementia-actions.jpg)

Une action a un responsable, une date et un état. Le responsable est prévenu par e-mail si le SMTP est réglé.

### Contrôles périodiques

![Contrôles à refaire régulièrement](docs/images/clementia-periodiques.jpg)

Les tâches qui reviennent : revue des comptes, test de sauvegarde. « Fait » calcule la date suivante.

### Actifs

![Actifs et leur criticité](docs/images/clementia-actifs.jpg)

Serveurs, applications, données, prestataires. Chaque actif a ses besoins de sécurité et ses dépendances.

### Risques

![Registre des risques](docs/images/clementia-risques.jpg)

Vraisemblance et gravité donnent un niveau brut, actuel et visé. Un risque se relie aux actifs touchés et aux mesures qui le réduisent.

### EBIOS RM

![Ateliers EBIOS RM](docs/images/clementia-ebios.jpg)

Les cinq ateliers de la méthode de l'ANSSI. Un scénario retenu devient un risque du registre.

### Constats et vulnérabilités

![Constats et vulnérabilités](docs/images/clementia-constats.jpg)

Ce qu'un audit, un scan ou un collègue a relevé. Un bouton en fait une action ou un risque.

### Incidents

![Fiche d'un incident](docs/images/clementia-incident.jpg)

La fiche garde les faits, les conséquences, les actions menées, les autorités prévenues et les leçons tirées.

### Continuité d'activité

![Activités critiques et exercices](docs/images/clementia-continuite.jpg)

Les activités critiques, leur durée d'interruption admissible (RTO) et la perte de données admise (RPO), puis les exercices.

### Conformité

![Référentiels en cours et leur avancement](docs/images/clementia-conformite.jpg)

L'avancement et la maturité de chaque référentiel. La bibliothèque en ajoute en un clic.

### Exigences

![Exigences d'un référentiel](docs/images/clementia-exigences.jpg)

« Évaluer » ouvre l'exigence : statut, maturité de 0 à 5, commentaire, mesures, documents et preuves.

### Mesures de sécurité

![Mesures de sécurité et leur état](docs/images/clementia-mesures.jpg)

Une mesure sert à plusieurs exigences et à plusieurs risques. Vous la décrivez une seule fois.

### Preuves

![Preuves avec date d'expiration](docs/images/clementia-preuves.jpg)

Fichiers joints, avec une date de fin. Une preuve périmée revient dans les échéances.

### Documents

![Politiques et procédures avec leur date de revue](docs/images/clementia-documents.jpg)

Politiques et procédures, avec une date de revue et les exigences qu'elles couvrent.

### Dérogations

![Dérogations approuvées](docs/images/clementia-derogations.jpg)

Un écart accepté, par qui, pourquoi et jusqu'à quand.

### Vie privée

![Registre des traitements](docs/images/clementia-rgpd.jpg)

Registre des traitements, demandes de droits et violations de données, avec leurs délais légaux.

### Fournisseurs

![Fournisseurs, questionnaire et contrats](docs/images/clementia-fournisseurs.jpg)

Un questionnaire noté par fournisseur, ses contrats et leurs dates de fin.

### Administration

![Comptes et droits par module](docs/images/clementia-administration.jpg)

Comptes, droits, modules, listes de valeurs, e-mails, rappels et journal d'audit.

### Mode sombre

![Le tableau de bord en mode sombre](docs/images/clementia-sombre.jpg)

Le bouton en bas du menu change de thème. Le choix est gardé dans le navigateur.

## Ouvrir l'accès

Après l'installation, Clementia ne répond que sur la machine elle-même. Trois façons de l'ouvrir :

### Tunnel SSH

Rien à changer sur le serveur. Depuis votre poste :

```bash
ssh -L 4000:127.0.0.1:4000 vous@serveur
```

Ouvrez ensuite `http://localhost:4000`.

### Réseau privé

Mettez l'adresse privée du serveur dans `BIND_IP` (fichier `.env`), puis lancez `docker compose up -d`. Le trafic passe en clair : gardez ce mode pour un réseau de confiance.

### Domaine en HTTPS

Faites pointer le domaine vers le serveur, ouvrez les ports 80 et 443, puis :

```bash
DOMAIN=clementia.exemple.fr ./install.sh --https
```

Caddy demande le certificat à Let's Encrypt et le renouvelle. Le port 4000 n'est plus publié. La commande marche aussi sur une installation locale déjà en place : les données restent. Elle enregistre le domaine dans `.env`, sous le nom `DOMAIN`.

Avec ce mode, toute commande Compose lancée à la main prend les deux fichiers :

```bash
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

### Derrière un proxy que vous avez déjà

Proxy installé sur le serveur (nginx, HAProxy, Caddy) : gardez l'installation locale, envoyez le domaine vers `127.0.0.1:4000` et mettez `TRUST_PROXY=true` dans `.env`.

Proxy en conteneur : lancez `./install.sh --proxy`. Clementia rejoint le réseau Docker `edge` sans publier de port. Raccordez votre proxy à ce réseau et envoyez le domaine vers `clementia:4000`. Avec Caddy :

```
clementia.exemple.fr {
    reverse_proxy clementia:4000
}
```

Avec `--proxy`, les données sont rangées dans d'autres volumes que dans les deux premiers modes. Choisissez-le dès l'installation : y passer plus tard montrerait une application vide.

`docker-compose.solo.yml` regroupe dans un seul fichier l'application, la base et Caddy.

## Configurer

Tous les réglages de démarrage sont dans `.env`. Après un changement, lancez `docker compose up -d`. Ne publiez jamais ce fichier : il contient vos secrets, et `.gitignore` l'exclut de git. « Créé » veut dire qu'`install.sh` tire la valeur au hasard.

### À remplir

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `JWT_SECRET` | créé | Signe les connexions. 32 caractères au moins. Le changer déconnecte tout le monde |
| `POSTGRES_PASSWORD` | créé | Mot de passe de la base, en lettres et chiffres. À ne plus changer ensuite |
| `SEED_ADMIN_EMAIL` | `admin@exemple.fr` | Identifiant du premier administrateur |
| `SEED_ADMIN_PASSWORD` | créé | Son mot de passe, lu au premier démarrage seulement |
| `ORG_NAME` | `Clementia` | Nom affiché |

### Réseau

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `BIND_IP` | `127.0.0.1` | Adresse d'écoute. IP du réseau local, ou `0.0.0.0` pour toutes |
| `TRUST_PROXY` | `false` | `true` si un proxy est placé devant. Laissez `false` sinon : un client pourrait mentir sur son adresse IP |
| `DOMAIN` | exemple | Domaine servi en HTTPS. Rempli par `./install.sh --https` |
| `TLS_EMAIL` | exemple | E-mail donné à Let's Encrypt, lu par `docker-compose.solo.yml` seulement. Ailleurs, c'est `SEED_ADMIN_EMAIL` |
| `CORS_ORIGIN` | vide | Adresse d'un autre site autorisé à appeler l'API |

### E-mails

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `SMTP_HOST`, `SMTP_PORT` | vide, `587` | Serveur d'envoi. Vide : aucun e-mail, les signalements restent lisibles à l'écran |
| `SMTP_SECURE` | `false` | `true` pour le port 465 seulement |
| `SMTP_USER`, `SMTP_PASS` | vide | Identifiants |
| `SMTP_FROM` | `Clementia <no-reply@exemple.fr>` | Expéditeur |
| `SIGNALEMENT_NOTIFY_EMAIL` | vide | Destinataire des signalements. Vide : tous les administrateurs |

### Annuaire LDAPS, facultatif

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `LDAP_ENABLED` | `false` | `true` active la connexion par annuaire |
| `LDAP_URL` |  | Contrôleur de domaine, par exemple `ldaps://dc01.exemple.fr:636` |
| `LDAP_BASE_DN` |  | Où chercher les comptes, par exemple `DC=exemple,DC=fr` |
| `LDAP_BIND_DN`, `LDAP_BIND_PASSWORD` |  | Compte de service, en lecture seule |
| `LDAP_USER_FILTER` | sAMAccountName, UPN ou e-mail | Filtre de recherche. `{username}` est remplacé par la saisie |
| `LDAP_DEFAULT_DOMAIN` |  | Domaine ajouté si l'annuaire ne donne pas d'e-mail |
| `LDAP_TLS_REJECT_UNAUTHORIZED` | `true` | Vérifie le certificat de l'annuaire |
| `LDAP_CA` |  | Certificat de votre autorité interne, au format PEM, sur une ligne avec `\n` |

### Technique

| Variable | Valeur de départ | Rôle |
|---|---|---|
| `POSTGRES_USER`, `POSTGRES_DB` | `clementia` | Noms techniques de la base. À laisser |
| `JWT_EXPIRES` | `8h` | Durée d'une session |
| `BCRYPT_ROUNDS` | `12` | Coût du hachage des mots de passe |
| `LOGIN_RATE_MAX`, `LOGIN_RATE_WINDOW_MS` | `10`, `900000` | Essais de connexion permis par adresse IP, et sur quelle durée (15 minutes) |
| `NODE_ENV` | `production` | À laisser : active les contrôles de sécurité |

Le SMTP et GoPhish se règlent aussi à l'écran, dans *Administration*. Ce qui est saisi à l'écran passe devant `.env`. Plus de détails : [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Comptes et droits

Chaque compte reçoit un niveau par module. Sans niveau, le module est invisible.

| Niveau | Peut |
|---|---|
| Viewer | Lire |
| Modificateur | Créer et modifier |
| Admin | Tout dans ce module. Sur le module Administration : gérer la plateforme |

Un compte d'annuaire est créé à la première connexion, sans aucun droit. Un administrateur lui ouvre ensuite les modules.

## Sauvegarder et restaurer

```bash
./backup.sh                    # dans backups/
./backup.sh /mnt/sauvegardes   # dans un autre dossier
```

L'archive contient la base, les documents et preuves joints et le fichier `.env`. Clementia continue de tourner. Les 14 dernières archives sont gardées, ou un autre nombre avec `KEEP=30 ./backup.sh`.

Pour une sauvegarde chaque nuit à 2 h 17, ajoutez cette ligne avec `crontab -e`, en adaptant les chemins. Choisissez si possible un autre disque :

```
17 2 * * * /chemin/vers/Clementia/backup.sh /mnt/sauvegardes
```

### Chiffrer les archives

Une archive contient des mots de passe. Pour la chiffrer, créez une fois un fichier de clé :

```bash
(umask 077; openssl rand -hex 32 > ~/.clementia-backup.key)
```

Donnez ensuite son chemin à `backup.sh`, `restore.sh` et `update.sh`, y compris dans la ligne `crontab` :

```bash
BACKUP_KEY_FILE=~/.clementia-backup.key ./backup.sh
```

Gardez une copie de la clé hors du serveur. Sans elle, l'archive est perdue.

### Restaurer

```bash
./restore.sh backups/clementia-2027-01-31_021700.tar.gz
```

Le script sauvegarde les données actuelles, puis les remplace. Sur une machine neuve, clonez le dépôt et lancez la même commande : elle installe d'abord Clementia avec le `.env` de l'archive. Si l'ancienne installation était en HTTPS, lancez ensuite `./install.sh --https`.

## Mettre à jour

```bash
./update.sh
```

Le script sauvegarde, récupère la nouvelle version, reconstruit et vérifie que Clementia répond. Sinon, il remet l'ancienne version avec ses données. Il signale aussi les réglages ajoutés à `.env.example`. Clementia s'arrête quelques secondes au redémarrage.

Les changements de chaque version sont dans [CHANGELOG.md](CHANGELOG.md).

## Arrêter ou désinstaller

```bash
docker compose stop       # arrêter, tout garder
docker compose start      # relancer
docker compose down       # supprimer les conteneurs, garder les données
docker compose down -v    # tout supprimer, données comprises
```

La dernière commande est définitive.

## API

L'interface passe par une API JSON que vous pouvez appeler. Les exemples utilisent `curl` et `jq`.

```bash
JETON=$(curl -s http://localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"vous@exemple.fr","password":"votre mot de passe"}' | jq -r .token)

curl -s http://localhost:4000/api/risks -H "Authorization: Bearer $JETON"
```

| Requête | Effet |
|---|---|
| `GET /api/assets`, `/api/risks`, `/api/actions` | Actifs, risques, actions |
| `GET /api/frameworks` | Référentiels et avancement |
| `GET /api/audits` | Audits |
| `GET /api/records/:kind` | Registres : `incident`, `finding`, `vulnerability`, `third_party`, `contract`, `exception`, `processing`, `rights_request`, `breach`, `bia`, `exercise`, `periodic` |
| `GET /api/steering/deadlines` | Échéances |
| `GET /api/steering/report` | Données du rapport de direction |
| `GET /api/health` | État du serveur, sans jeton |

L'API applique les mêmes droits que l'écran. La référence complète est dans [docs/API.md](docs/API.md).

## Dépannage

Commencez par le journal :

```bash
docker compose ps
docker compose logs --tail 50 backend
```

| Problème | Cause probable | Que faire |
|---|---|---|
| `JWT_SECRET` refusé au démarrage | Valeur vide, trop courte ou recopiée du modèle | Mettez le résultat de `openssl rand -hex 32` dans `.env`, puis `docker compose up -d` |
| `Authentication failed against database` | `POSTGRES_PASSWORD` a changé après l'installation | Remettez l'ancienne valeur : la base a été créée avec elle |
| Page inaccessible depuis un autre poste | L'application n'écoute que sur la machine | Voir [Ouvrir l'accès](#ouvrir-laccès) |
| « port is already allocated » | Un autre programme utilise le port 4000 | Arrêtez-le, ou changez le premier `4000` de la ligne `ports` dans `docker-compose.yml` |
| Certificat HTTPS refusé par le navigateur | Le domaine ne pointe pas vers le serveur, ou le port 80 est fermé | Corrigez, puis lisez `docker compose -f docker-compose.yml -f docker-compose.https.yml logs caddy` |
| Un changement dans `.env` ne fait rien | Le conteneur garde les anciennes valeurs | `docker compose up -d` (pas `restart`) |
| Aucun e-mail ne part | SMTP vide ou refusé | *Administration → Envoi d'e-mails*, bouton de test |
| GoPhish refusé | Certificat auto-signé | Cochez la case prévue dans les réglages GoPhish |
| Un compte d'annuaire ne voit rien | Il arrive sans droits | *Administration → Utilisateurs* |

### Mot de passe oublié

L'interface ne propose pas de le changer, et modifier `SEED_ADMIN_PASSWORD` après le premier démarrage n'a pas d'effet. Cette commande donne un nouveau mot de passe à un compte local :

```bash
docker compose exec backend node -e '
  const { PrismaClient } = require("@prisma/client"), bcrypt = require("bcryptjs"), [email, mdp] = process.argv.slice(1);
  new PrismaClient().user.update({ where: { email }, data: { passwordHash: bcrypt.hashSync(mdp, 12) } })
    .then(() => console.log("Mot de passe changé."), () => console.log("Compte introuvable."))
    .finally(() => process.exit())' vous@exemple.fr 'nouveau mot de passe'
```

## Questions fréquentes

**Clementia rend-elle conforme ?**
Non. Elle organise le travail et garde les preuves. La conformité dépend de ce que vous faites, et un organisme extérieur la juge.

**Pourquoi ISO 27001 n'est-elle pas fournie ?**
Son texte est protégé par le droit d'auteur. Si vous l'avez acheté, collez votre liste d'exigences.

**Puis-je ajouter mon propre référentiel ?**
Oui : *Conformité*, créez-le, puis « Ajouter toute une liste » avec un code et un titre par ligne.

**Peut-on couper un module inutile ?**
Oui, dans *Administration → Modules*. Ses données restent et reviennent si vous le rallumez.

**Les signalements sont-ils vraiment anonymes ?**
La personne choisit : anonyme au départ, ou avec son nom. En anonyme, Clementia n'enregistre ni nom ni adresse e-mail. Un proxy placé devant peut garder les adresses IP dans ses journaux : réglez-le en conséquence.

**Comment exporter les données ?**
Les longues listes ont un bouton CSV. Pour tout reprendre, l'archive de `backup.sh` contient la base entière.

## Sécurité et limites

- Clementia n'a pas reçu d'audit de sécurité externe. Elle contient vos faiblesses : gardez-la derrière un VPN ou une liste d'adresses permises. Seule la page `/question` a vocation à être publique.
- Les mots de passe saisis à l'écran (SMTP, GoPhish) sont en clair dans la base. Protégez vos sauvegardes.
- Pas de double authentification, pas de commentaires entre utilisateurs.
- Clementia aide à suivre une conformité. Elle ne la certifie pas.

Plus de détails : [docs/SECURITY.md](docs/SECURITY.md).

## Commandes utiles

À lancer depuis le dossier du dépôt.

| Commande | Effet |
|---|---|
| `./install.sh` | Crée `.env`, construit les images, démarre et affiche les identifiants |
| `DOMAIN=clementia.exemple.fr ./install.sh --https` | Pareil, avec un certificat Let's Encrypt |
| `./install.sh --proxy` | Pareil, derrière un proxy en conteneur |
| `./backup.sh [dossier]` | Fait une archive de la base, des fichiers et du `.env` |
| `./restore.sh <archive>` | Remet une archive, après avoir sauvegardé l'état actuel |
| `./update.sh` | Sauvegarde, installe la nouvelle version, et revient en arrière si elle ne répond pas |
| `docker compose ps` | État des conteneurs |
| `docker compose logs -f backend` | Journal en direct, Ctrl+C pour sortir |
| `docker compose restart backend` | Redémarre sans relire `.env` |
| `docker compose up -d` | Applique un changement du `.env` |
| `curl http://localhost:4000/api/health` | Répond quand l'application tourne |

## Contenu du dépôt

| Chemin | Rôle |
|---|---|
| `backend/src/` | Code du serveur |
| `backend/src/registers.js` | Champs des registres : incidents, fournisseurs, traitements… |
| `backend/prisma/schema.prisma` | Tables de la base |
| `backend/public/` | Interface web, polices et bibliothèques, servies sans CDN |
| `docs/` | Guides détaillés |
| `docker-compose.yml` | Installation de base |
| `docker-compose.https.yml`, `Caddyfile` | HTTPS automatique avec Caddy |
| `docker-compose.together.yml` | Installation derrière un proxy en conteneur |
| `docker-compose.solo.yml` | Montage avec HTTPS en un seul fichier |
| `.env.example` | Modèle de configuration, à copier en `.env` |
| `tests/run.sh` | Vérifications lancées aussi par GitHub |
| `CHANGELOG.md` | Ce qui change à chaque version |

## Glossaire

| Mot | Sens |
|---|---|
| BIA | Analyse des conséquences d'une interruption |
| Dérogation | Écart accepté, pour une durée limitée |
| DORA | Règlement européen sur la résilience du secteur financier |
| DPO | Délégué à la protection des données |
| EBIOS RM | Méthode d'analyse de risque de l'ANSSI |
| GRC | Gouvernance, risques et conformité |
| NIS 2 | Directive européenne de cybersécurité |
| Référentiel | Liste d'exigences à respecter |
| RPO | Perte de données acceptable, en temps |
| RSSI | Responsable de la sécurité des systèmes d'information |
| RTO | Durée d'interruption acceptable |
| SoA | Déclaration d'applicabilité |

## Documentation

- [Déploiement](docs/DEPLOYMENT.md)
- [Configuration](docs/CONFIGURATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Sécurité](docs/SECURITY.md)

## Travailler sur le code

Le back-end Node.js (Express) sert l'API et une page HTML sans étape de build. Les registres (incidents, fournisseurs, RGPD…) sont décrits dans `backend/src/registers.js`, les référentiels dans `backend/src/library/`.

```bash
npm --prefix backend ci
(cd backend && npx prisma generate)
tests/run.sh
```

`tests/run.sh` vérifie les pages, le refus des secrets d'exemple, les registres, les calculs d'échéance, la bibliothèque, les scripts et les fichiers Compose. Il n'a besoin ni de base ni de conteneur. Sur GitHub, chaque proposition lance ces tests, cherche les failles connues dans les dépendances et construit l'image. Dependabot propose les mises à jour chaque semaine.

Pour publier une version : complétez `CHANGELOG.md`, puis `git tag v2.4.0` et `git push --tags`.

## Licence

[MIT](LICENSE). Le dépôt contient aussi les polices Atkinson Hyperlegible Next et Mono, Cytoscape.js, asciinema-player et les icônes Lucide, avec leur licence dans `backend/public/suite/`. Le guide d'hygiène de l'ANSSI est sous Licence Ouverte Etalab 2.0, le NIST CSF 2.0 dans le domaine public.
