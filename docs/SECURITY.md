# Sécurité & durcissement

## Mesures déjà en place

- **En-têtes HTTP** durcis via Helmet ; `X-Powered-By` désactivé.
- **CORS** fermé par défaut (`CORS_ORIGIN`).
- **Rate-limiting** sur `/api/auth/login` (anti brute-force).
- **Mots de passe locaux** hachés avec bcrypt (`BCRYPT_ROUNDS`, défaut 12).
- **Mots de passe AD jamais stockés** : vérification par *bind* LDAP.
- **LDAPS** (si l'AD est activé) : TLS ; certificat vérifié par défaut (`LDAP_TLS_REJECT_UNAUTHORIZED` + `LDAP_CA`).
- **JWT** signés et expirables (`JWT_EXPIRES`).
- **Droits par module** : chaque route exige un niveau (viewer/modificateur/admin) sur son
  module ; administration réservée aux admins du module « administration ». Garde-fous
  anti auto-exclusion. **Revalidation en base à chaque requête** (révocation immédiate).
- **Échappement systématique** des données affichées (anti-XSS), y compris les données
  externes (noms de campagnes GoPhish).
- **Journal d'audit** : connexions (réussites/échecs), écritures métier, changements de
  droits et de configuration, consultable par les administrateurs.
- **Fichiers déposés** : noms de stockage générés (pas de traversée de chemin),
  téléchargement authentifié, limite 20 Mo, volume dédié.
- **Validation de configuration** : démarrage refusé si `JWT_SECRET` par défaut en production ;
  avertissements si TLS non vérifié ou CORS ouvert.
- **Conteneur non-root**, `tini` comme PID 1, taille de payload limitée (`1mb`), arrêt propre.
- **Builds reproductibles** (`package-lock.json` + `npm ci`).

## Checklist avant mise en production

- [ ] `NODE_ENV=production`.
- [ ] `JWT_SECRET` aléatoire et secret (`openssl rand -base64 48`), non versionné.
- [ ] `SEED_ADMIN_PASSWORD` fort, puis **changé** après le premier déploiement.
- [ ] `CORS_ORIGIN` restreint à l'origine exacte du front-end (pas de `*`).
- [ ] (Si AD activé) `LDAP_TLS_REJECT_UNAUTHORIZED=true` **et** `LDAP_CA` renseigné (PKI d'entreprise).
- [ ] (Si AD activé) Compte de service AD avec **droits de lecture uniquement** (moindre privilège).
- [ ] `TRUST_PROXY=true` uniquement derrière un reverse proxy de confiance.
- [ ] TLS de bout en bout : reverse proxy avec certificat valide, redirection 80→443.
- [ ] Base de données **non exposée** publiquement (réseau interne ou base managée).
- [ ] Secrets gérés hors fichier en clair si possible (Docker secrets / Vault / K8s secrets).
- [ ] Sauvegardes PostgreSQL planifiées et **testées** (restauration).
- [ ] Journaux centralisés et surveillés (connexions échouées, erreurs).
- [ ] Procédure de mise à jour des images (correctifs Node/Postgres/dépendances).

## Recommandations complémentaires

- **Rotation des secrets** : prévoir le renouvellement périodique de `JWT_SECRET` (invalide
  les jetons en cours) et du mot de passe du compte de service AD.
- **Verrouillage de compte** : la politique de verrouillage reste gérée par AD pour les
  comptes `ldap`. Pour les comptes `local`, le rate-limiting limite le brute-force ; un
  verrouillage applicatif peut être ajouté si nécessaire.
- **Audit** : journaliser les actions sensibles (création/suppression d'utilisateurs,
  changements de rôle) dans une table dédiée pour la traçabilité.
- **Rate-limiting distribué** : derrière plusieurs instances, utiliser un store Redis pour
  une limite globale.
- **Analyse de dépendances** : intégrer `npm audit` / un scanner d'images dans la CI.

## Signalement de vulnérabilité

Définissez un canal interne (ex. l'adresse de la RSSI) pour la remontée responsable des
vulnérabilités, et un délai de traitement cible.
