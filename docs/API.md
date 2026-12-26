# API Clementia : référence rapide

Toutes les routes (sauf mention *public*) exigent `Authorization: Bearer <jwt>`.
Le niveau requis est indiqué entre parenthèses : **V** = viewer, **M** = modificateur,
**A** = admin *du module concerné*, **Adm** = admin de la plateforme (admin sur « administration »).

## Authentification
- `POST /api/auth/login` *(public)* : `{ username, password, provider? }` → `{ token, user }`
- `GET /api/auth/me` : profil + permissions

## Utilisateurs (Adm, sauf annuaire)
- `GET /api/users/directory` : annuaire minimal (tout utilisateur authentifié)
- `GET /api/users` · `POST /api/users` : création locale (prénom, nom, email, description, mot de passe)
- `PATCH /api/users/:id` : identité · `PATCH /api/users/:id/status` · `DELETE /api/users/:id`
- `GET /api/users/:id/permissions` · `PUT /api/users/:id/permissions` : `{ permissions:[{moduleKey,level}] }`

## Modules
- `GET /api/modules` : modules actifs accessibles à l'utilisateur, avec son niveau
- `GET /api/modules/manage` (Adm) · `PATCH /api/modules/:key` (Adm) : `{ enabled }`

## Référentiels de listes
- `GET /api/reference` · `GET /api/reference/:category` : lecture (authentifié)
- `POST /api/reference` (Adm) · `DELETE /api/reference/:id` (Adm)

## Actifs : module `asset_mapping`
- `GET /api/assets` (V) · `GET /api/assets/:id` (V) : détail + dépendances + risques liés
- `POST /api/assets` (M) · `PATCH /api/assets/:id` (M) · `DELETE /api/assets/:id` (M)
- `POST /api/assets/:id/links` (M) : `{ toId, note? }` · `DELETE /api/assets/links/:linkId` (M)

## Risques : module `risk_analysis`
- `GET /api/risks` (V) : inclut actifs et mesures liés, score = vraisemblance × gravité
- `POST /api/risks` (M) · `PATCH /api/risks/:id` (M) : champs + `assetIds[]`, `controlIds[]`
- `DELETE /api/risks/:id` (M)

## Plan d'action : module `action_plan`
- `GET /api/actions` (V) : responsable, risque/mesure liés, indicateur de retard
- `POST /api/actions` (M) · `PATCH /api/actions/:id` (M) : `ownerId` déclenche un e-mail au responsable
- `DELETE /api/actions/:id` (M)

## Conformité : module `compliance`
- `GET /api/frameworks` (V) : référentiels + taux de conformité
- `POST /api/frameworks` (A) · `PATCH /api/frameworks/:id` (A) · `DELETE /api/frameworks/:id` (A)
- `GET /api/frameworks/:id/requirements` (V) : exigences + mesures/documents liés + nb preuves
- `POST /api/frameworks/:id/requirements` (A) · `PATCH /api/frameworks/requirements/:rid` (A) · `DELETE …/:rid` (A)
- `PATCH /api/frameworks/requirements/:rid/assessment` (M) : `{ status, comment, maturity }`
- `GET /api/frameworks/requirements/:rid/similar` (V) : exigences de même thème déjà évaluées ailleurs
- `PUT /api/frameworks/requirements/:rid/links` (M) : `{ controlIds[], documentIds[] }`

## Audits : module `compliance`
- `GET /api/audits` (V) · `GET /api/audits/:id` (V) · `DELETE /api/audits/:id` (A)
- `POST /api/audits` (M) : `{ name, frameworkId, scope?, auditor?, dueDate?, copy? }`
- `PATCH /api/audits/:id/items/:rid` (M) : `{ status?, maturity?, comment? }`
- `POST /api/audits/:id/close` (M) : `{ apply }`, recopie les réponses dans le référentiel si `apply` est vrai

## Registres : module selon le registre
- `GET /api/records` : registres accessibles et description de leurs champs
- `GET|POST /api/records/:kind` · `GET|PATCH|DELETE /api/records/:kind/:id` : `{ title, status, owner, dueDate, data }`
- `POST /api/records/:kind/:id/action` · `POST …/risk` : crée une action ou un risque relié
- `POST /api/records/periodic/:id/done` : `{ note? }`, calcule l'échéance suivante

Les registres sont décrits dans `backend/src/registers.js`. Une entrée ajoutée à ce fichier donne la route, l'écran et les échéances.

## Bibliothèque
- `GET /api/library` · `POST /api/library/frameworks/:key` (A de `compliance`) · `POST /api/library/controls` (M de `controls`) : `{ names[] }`

## Suivi : module `steering`
- `GET /api/steering/deadlines` · `/quality` · `/report` (V) · `GET /api/steering/soa/:id` (V de `compliance`)
- `GET /api/steering/search?q=` : recherche dans les modules accessibles
- `GET|PUT /api/steering/reminders` (Adm) : `{ frequency: never|daily|weekly, days, hour }` · `POST …/reminders/test` (Adm)

## Mesures : module `controls`
- `GET /api/controls` (V) : avec compteurs (risques, exigences, preuves, actions)
- `POST` (M) · `PATCH /:id` (M) · `DELETE /:id` (M)

## Preuves : module `evidence` *(multipart : champ fichier `file`, 20 Mo max)*
- `GET /api/evidence` (V) · `GET /api/evidence/:id/file` (V)
- `POST /api/evidence` (M) · `PATCH /api/evidence/:id` (M) : `controlId`, `requirementId` optionnels
- `DELETE /api/evidence/:id` (M)

## Documents : module `documents` *(multipart : champ fichier `file`, 20 Mo max)*
- `GET /api/documents` (V) · `GET /api/documents/:id/file` (V)
- `POST /api/documents` (M) · `PATCH /api/documents/:id` (M) · `DELETE /api/documents/:id` (M)
- `PUT /api/documents/:id/requirements` (M) : `{ requirementIds[] }`

## Sensibilisation : module `phishing`
- `GET /api/integrations/gophish/campaigns` (V)
- `GET|PUT /api/integrations/gophish/config` (A) · `POST /api/integrations/gophish/test` (A)

## Signalements : module `signalements`
- `POST /api/signalements/public` *(public, limité 10/10 min/IP)* : `{ anonymous, name?, email?, question }`
- `GET /api/signalements` (V) · `PATCH /api/signalements/:id` (M) : `{ status }`

## Tableau de bord
- `GET /api/dashboard` : agrégats limités aux modules accessibles à l'utilisateur

## Administration
- `GET|PUT /api/settings/mail` (Adm) · `POST /api/settings/mail/test` (Adm)
- `GET /api/audit?q=` (Adm) : 300 dernières entrées du journal d'audit

## Divers
- `GET /api/health` *(public)* · `GET /api/config` *(public)* : `{ orgName, ldapEnabled }`
