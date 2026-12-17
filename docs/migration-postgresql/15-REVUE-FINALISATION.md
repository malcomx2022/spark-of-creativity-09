# 15 — Revue de finalisation : tests et listing des modules — 22 octobre 2026

Base : `main` / `c780429`. Branche : `claude/great-cray-xdeaqp`.
Objet : faire l'état des tests unitaires et d'intégration, lister les modules
et identifier ce qui reste à faire pour terminer Domicares. Les sections 1 à 5
décrivent l'état initial de la revue ; la section 6 décrit la suite donnée
(correction du P1 et tests d'intégration ajoutés). Aucun schéma SQL ni secret modifié.

## 1. Résultats des contrôles exécutés

Environnement : Node 22.22.0, `npm ci` à la racine et dans `api/`, PostgreSQL 16
local avec une base jetable `domicares_test`. Le schéma a été chargé comme en CI
(`010_roles.sql`, `schema.native.sql`, `120_drop_rls_optional.sql`,
`130_fixes_heritage.sql`, `020_grants.sql`), sans erreur : 63 tables.

| Contrôle | Commande | Résultat |
|---|---|---|
| Typecheck front | `npx tsc --noEmit -p tsconfig.app.json` | OK |
| Tests front (Vitest) | `npm test` | **17 fichiers, 62 tests, tous réussis** |
| Lint (front + API) | `npm run lint` | 0 erreur, 45 avertissements hérités (36 `react-hooks/exhaustive-deps`, 9 `react-refresh/only-export-components`) |
| Build front | `npm run build` | OK ; avertissement de taille de chunk Vite (non bloquant) |
| Navigateur (Playwright) | `npx playwright test --project=chromium` | **38 tests réussis** (Chromium seulement) |
| Typecheck API | `cd api && npm run typecheck` | OK |
| Tests unitaires API | `npm test -- --runInBand` | **8 suites, 42 tests, tous réussis** |
| Lint API | `cd api && npm run lint` | OK |
| Build API | `npm run build` | OK |
| Intégration API (PostgreSQL réel) | `npm run test:e2e` | **9 suites, 102 tests réussis ; 4 ignorés (MinIO)** |
| Audit dépendances | `npm audit --audit-level=high` (racine et `api/`) | 0 vulnérabilité |

Variables e2e utilisées, comme en CI :
`DATABASE_URL=postgresql://domicares_app:ci@localhost:5432/domicares_test`,
`JWT_ACCESS_SECRET=<secret de test de 44 caractères>`.

Point nouveau par rapport au document 14 : le test PostgreSQL de
`GET /api/conversations/:appointmentId` (détail pour les deux participants,
refus d'un tiers et d'un anonyme, identifiant invalide), indiqué « reste à
exécuter en intégration/CI », **a été exécuté et réussit** (suite
`messaging-realtime`, 11/11).

Non validé dans cette campagne : `storage-s3` (4 tests, MinIO absent, Docker
indisponible), projets Playwright WebKit iPhone/iPad (navigateur WebKit non
installé), Safari physique, FedaPay sandbox réel et VPS.

### Détail par suite d'intégration

| Suite e2e | Tests | Statut |
|---|---|---|
| `auth` | 14 | réussis |
| `security-regressions` (concurrence, jetons, fichiers) | 14 | réussis |
| `appointments-payments` | 14 | réussis |
| `practitioners` | 13 | réussis |
| `group-sessions-finance` | 12 | réussis |
| `messaging-realtime` | 11 | réussis |
| `admin` | 9 | réussis |
| `medical` | 9 | réussis |
| `support-disputes` | 6 | réussis |
| `storage-s3` | 4 | ignorés (`S3_TEST_ENDPOINT` absent) |

## 2. Listing des modules

### 2.1 API NestJS (`api/src/`)

« Routes testées » : routes HTTP du module retrouvées dans un appel
`app.inject` des suites e2e (analyse statique des contrôleurs ; 187 routes sur
216, soit 87 %). Les appels unitaires Fastify de `contact.controller.spec.ts`
ne sont pas comptés dans cette colonne.

| Module | Rôle | Services principaux | Routes testées e2e | Tests unitaires | Suite e2e principale |
|---|---|---|---|---|---|
| `auth` | Inscription, connexion, refresh tokens, OTP, mots de passe, résolution des rôles | `auth`, `tokens`, `account-status`, `role-resolver` | 11/14 | — | `auth`, `security-regressions` |
| `profiles` | Profil utilisateur | `profiles` | 2/2 | — | `auth` |
| `practitioners` | Fiche praticien, disponibilités, exceptions, tarifs, recherche | `practitioners`, `schedule` | 13/18 | — | `practitioners` |
| `kyc` | Documents de vérification praticien | `kyc` | 2/2 | — | `practitioners` |
| `appointments` | Rendez-vous, cycle de consultation, projection selon l'appelant | `appointments` | 9/9 | — | `appointments-payments` |
| `payments` | FedaPay, webhooks signés, ledger, soldes | `payments`, `ledger`, `balances`, `fedapay.client` | 8/10 | `fees.spec` | `appointments-payments` |
| `payment-methods` | Moyens de paiement chiffrés | `payment-methods` | 5/5 | — | `medical` |
| `finance` | Versements, lots, remboursements, retenues, réconciliation | `finance` | 19/26 | — | `group-sessions-finance` |
| `group-sessions` | Séances de groupe des coachs | `group-sessions` | 12/13 | — | `group-sessions-finance` |
| `messaging` | Conversations liées aux rendez-vous | `messaging` | 6/6 | `message-link.spec` | `messaging-realtime` |
| `notifications` | In-app, e-mail, SMS, push, OTP | `dispatch`, `email`, `sms`, `push`, `in-app-notifications` | 10/10 | `push.service.spec`, `push-endpoint.spec` | `messaging-realtime` |
| `realtime` | Socket.IO et relais LISTEN/NOTIFY | `realtime.gateway`, `change-listener` | passerelle | `realtime.gateway.spec` | `messaging-realtime` |
| `medical` | Dossier médical, notes SOAP, comptes rendus, adresses, contacts d'urgence | `medical` | 25/31 | — | `medical` |
| `files` | Envoi et lecture de fichiers vérifiés | `files` | 5/5 | — | `security-regressions` |
| `storage` | Abstraction S3 / fake | `storage`, `storage.provider` | — | — | `storage-s3` (ignorée) |
| `reviews` | Avis patients | `reviews` | 4/4 | — | `practitioners` |
| `disputes` | Litiges | `disputes` | 7/7 | — | `support-disputes` |
| `support` | Tickets, FAQ, contact public | `support` | 11/13 | `contact.controller.spec` | `support-disputes` |
| `stats` | Statistiques publiques et tableaux de bord | `stats` | 3/3 | — | `admin` |
| `admin` | Back-office : utilisateurs, rôles, consentements, audit, configuration | `admin` | 31/34 | — | `admin` |
| `jobs` | Tâches planifiées et exécution manuelle | `jobs` | 2/2 | — | `admin` |
| `audit` | Journal d'audit | `audit` | interne | — | indirect |
| `health` | Sondes de vie et de disponibilité | — | 2/2 | — | `auth` |
| `database` | Kysely, `runAs`, contexte SQL | `database` | interne | — | toutes |
| `config` | Schéma Zod de configuration et gardes de production | — | — | `config.schema.spec` | — |
| `common` | Gardes, pipe Zod, filtre d'erreurs, utilitaires | — | — | `date-only.spec` | indirect |

Points d'entrée : `main.ts` (API) et `worker.ts` (jobs) ; `app.factory.ts`
construit l'application testée par les suites e2e.

### 2.2 Front React (`src/`)

| Zone | Contenu | Tests Vitest |
|---|---|---|
| `pages/` | 29 pages : accueil, connexions (patient, praticien, admin, OTP), inscriptions, tableaux de bord patient/praticien/coach/admin, recherche praticien/coach, triage, contact, paiement (callback), pages légales | `Contact`, `LoginWithOTP`, `PaymentCallback` |
| `components/dashboard/` | 36 composants, ~14 700 lignes | aucun |
| `components/admin/` | 25 composants, ~10 800 lignes | aucun |
| `components/coach/` | 7 composants, ~2 200 lignes | aucun |
| `components/messaging/` | 2 composants, ~650 lignes | via `useConversationSelection` |
| `components/` (racine) | 36 composants transverses : rendez-vous, paiement FedaPay, cartes, GPS, routes protégées, PWA | `DashboardRedirect`, `PwaStatus` |
| `components/ui/` | 50 composants de base (shadcn) | — |
| `hooks/` | 39 hooks TanStack Query et utilitaires | `useConversationSelection`, `useDashboardTab` |
| `lib/api/` | Client HTTP, session, cache, temps réel, mutations hors ligne, push | 8 fichiers de tests |
| `lib/` | Stockage et callback de paiement, service worker | `payment-storage`, `payment-callback`, `pwa-worker` |
| `tests/browser/` | Compatibilité responsive, espaces par rôle, formulaire mobile, PWA | 38 tests Chromium (+ WebKit en CI) |

## 3. Constats de revue

Classement : **P1** à traiter avant mise en production, **P2** à planifier,
**P3** amélioration. Aucun constat ne justifie de modifier ce lot sans décision.

### P1 — `POST /api/admin/users/cleanup-non-test` supprime tous les patients réels — **corrigé (§6)**

`AdminService.cleanupNonTestAccounts` (`api/src/admin/admin.service.ts:247`)
supprime chaque compte dont l'e-mail ne finit pas par le domaine de test **et**
qui n'a aucune ligne `user_roles`. Or le rôle patient est le rôle par défaut,
sans ligne `user_roles` (`role-resolver.service.ts:51`). En production, un
`super_admin` qui confirme `SUPPRIMER` efface donc définitivement tous les
patients réels (avec leurs données purgées). Aucune garde `NODE_ENV` n'existe,
contrairement à `FEDAPAY_PROVIDER=fake` ou `STORAGE_PROVIDER=fake`
(`config.schema.ts:95-114`). Route non couverte par les tests.

Recommandation : refuser la route lorsque `NODE_ENV=production` (403), sur le
modèle de `simulate-webhook`, et ajouter un test e2e. Évolution de comportement
d'une route existante : à décider explicitement.

### P2 — Le décompte des échecs de ce même nettoyage est inopérant — **corrigé (§7)**

La boucle capture les erreurs de `purgeUser` dans une seule transaction `runAs`,
sans point de sauvegarde. Dans PostgreSQL, une erreur SQL place la transaction
en état annulé : les suppressions suivantes et le journal d'audit échouent,
puis toute l'opération est annulée avec une erreur 500. Le résultat
« N échecs » ne peut donc jamais être renvoyé. Constat issu de la lecture du
code et de la sémantique PostgreSQL, non reproduit dans cette revue.

### P2 — Le changement de mot de passe ne révoque pas les autres sessions — **corrigé (§7)**

`AuthService.resetPassword` révoque les refresh tokens de l'utilisateur
(`auth.service.ts:288`) ; `changePassword` (`auth.service.ts:293`) ne le fait
pas. Un appareil compromis conserve sa session après un changement de mot de
passe. Recommandation : révoquer les autres familles de refresh tokens en
conservant la session courante, avec un test e2e.

### P2 — Routes sans test d'intégration (29 sur 216) — **couvertes (§6)**

À couvrir en priorité (sécurité ou argent) :

- `auth` : `POST /auth/password/change`, `DELETE /auth/sessions`,
  `POST /auth/verify-email/resend` ;
- `admin` : `POST /admin/users/cleanup-non-test`,
  `POST /admin/consent-versions/:id/deactivate`, `GET /admin/users/practitioners/:id` ;
- `finance` (lectures admin) : `GET /admin/finance/payments`, `balances`,
  `payouts`, `payout-batches`, `reconciliation`, `payment-events`, et
  `GET /finance/me/payment-info` ;
- `payments` : `GET /payments/config`, `POST /admin/payments/simulate-webhook`
  (vérifier le refus 403 hors fournisseur factice) ;
- `medical` : `GET /care-notes`, `PATCH /care-notes/:id`,
  `GET /consultation-reports/appointment/:appointmentId`, `PATCH /addresses/:id`,
  `GET` et `DELETE /medical/emergency-contacts` ;
- `practitioners` : suppression de disponibilité/exception, modification et
  suppression de tarif, `GET /practitioners/:id/exceptions` ;
- `group-sessions` : `POST /group-sessions/:id/complete` ;
- `support` : `GET /admin/support/faqs` (le contact public est couvert en unitaire).

La lecture du code de `care-notes` et `consultation-reports` par rendez-vous
confirme un filtrage sur le praticien connecté ; seul le test manque.

### P3 — Couverture front et qualité

- Les composants `dashboard/`, `admin/` et `coach/` (~27 700 lignes) n'ont pas
  de test unitaire. ~~Prioriser le paiement (`PaymentDialog`, `FedaPayWidget`),
  la prise de rendez-vous (`NewAppointmentDialog`) et le formulaire de fin de
  consultation (`CompleteConsultationForm`)~~ : couverts, trois défauts corrigés (§18).
- ~~45 avertissements de lint hérités~~ : corrigés, lint bloquant à 0 avertissement (« Avertissements lint »).
- Le build signale un chunk volumineux ; les plus gros sont `vendor-charts`
  (432 kB) et `jspdf` (386 kB). ~~Le chargement différé de jsPDF est une piste~~ : fait (§20).
- ~~Unités sans test unitaire dédié malgré une logique critique : `ledger`,
  `balances`, `tokens`, `account-status` (couvertes uniquement en e2e)~~ : couvertes (§19).

Vérifié et écarté : les routes sans `ParseUUIDPipe` (`appointments/:id`,
`conversations/:appointmentId/messages`, notes et comptes rendus par rendez-vous)
répondent 404 ou 403 à un identifiant invalide, pas 500 (sonde e2e temporaire,
supprimée après exécution).

## 4. Ce qui reste pour terminer

1. ~~Corriger les deux P2 restants~~ : faits (§7).
2. ~~Correction du P1 et tests d'intégration des 29 routes~~ : faits (§6).
3. **Prérequis non exécutés ici** : suite `storage-s3` contre MinIO **verte en CI** (`api-ci.yml`,
   `S3_TEST_REQUIRED=1`) ; projets Playwright WebKit **exécutés en CI** (`web-ci.yml`, `recette.yml`).
   Reste l'essai Safari sur appareil physique (document 12, point 7), que WebKit ne remplace pas.
4. **Campagne FedaPay sandbox** : exécutée le 23 octobre 2026, **rejouée le 27 octobre** avec les numéros
   `momo_test` du support (document 09 §4 bis) : S0 à S6, S8, S10 et S12 ok. Restent côté FedaPay
   l'ouverture des dépôts (S7 : 403) et `/v1/refunds` (S9, S11 : erreur d'authentification) ; S13 sur la recette.
5. **Exploitation (lot 6, document 10 §7)** : **partiel**. Sauvegarde et restauration vertes en CI
   (`backup-restore.yml`), RPO 24 h / RTO 4 h retenus (document 07 §13), stockage hors site choisi
   (Cloudflare R2, #139). Restent sur le VPS la copie hors site et l'alerte, et un exercice de restauration
   sur la vraie sauvegarde.
6. ~~**Recette post-livraison du document 14**~~ : automatisée (§16), un défaut corrigé.
   Restent manuelles : la réception réelle du contact et les essais Safari et push sur appareil.
7. **Environnement de recette** : déployé le 24 octobre 2026 (§17) ; `RECETTE_AUTO=true` depuis le 26/10
   (fusions en recette, production à la main). Restent la recette fonctionnelle du document 16 §4 et le
   webhook FedaPay de recette (S13).
8. ~~**CI « Recette post-livraison » rouge sur `main`**~~ : rétablie (§20 ; runs 72 et 74 `success`, 26 et 27/10).
9. **Numéros béninois à 10 chiffres** : acceptés dans les widgets de paiement (§21). Hors paiement
   (inscription, connexion OTP, contacts d'urgence, numéro de reversement), la saisie reste limitée à
   8 chiffres : décision à prendre (document 16 §7).

## 5. Reproduire

```bash
npm ci && npx tsc --noEmit -p tsconfig.app.json && npm test && npm run lint && npm run build
cd api && npm ci && npm run typecheck && npm test -- --runInBand && npm run build
# Base dédiée (jamais la production) chargée avec les cinq fichiers de db/native/
DATABASE_URL=postgresql://domicares_app:<mdp>@localhost:5432/domicares_test \
JWT_ACCESS_SECRET=<secret-de-test-32-caracteres-minimum> npm run test:e2e
```

## 6. Suite donnée — 22 octobre 2026

### 6.1 Correction du P1

`AdminService.cleanupNonTestAccounts` refuse désormais l'opération (HTTP 403,
« interdit en production ») lorsque `NODE_ENV=production`, avant tout accès à la
base. La garde est placée dans le service propriétaire : elle protège tout
appelant, pas seulement le contrôleur. Hors production, le comportement est
inchangé (super admin + confirmation `SUPPRIMER`).

Test e2e (`admin`) : refus patient et rôle `finance` (403), confirmation invalide
(400), puis refus en production avec vérification qu'un compte sans rôle existe
toujours et qu'aucune entrée `cleanup_non_test_accounts` n'est journalisée.
Le cas de succès n'est volontairement pas rejoué : il supprimerait les comptes
sans rôle des autres suites partageant la base.

Preuve de non-vacuité : la garde neutralisée, ce test échoue (`Expected 403,
Received 200`) ; la garde rétablie, il réussit.

### 6.2 Tests d’intégration ajoutés (11 nouveaux tests, 2 tests étendus, 29 routes)

| Suite | Test ajouté | Routes couvertes |
|---|---|---|
| `auth` | renvoi de vérification (réponse neutre, jeton seulement si non vérifié) | `POST /auth/verify-email/resend` |
| `auth` | changement de mot de passe (actuel exigé, nouveau appliqué) | `POST /auth/password/change` |
| `auth` | révocation de toutes les sessions et des cookies | `DELETE /auth/sessions` |
| `admin` | fiche praticien admin (détail, 404, 400, rôles) | `GET /admin/users/practitioners/:id` |
| `admin` | nettoyage hors test (P1) | `POST /admin/users/cleanup-non-test` |
| `admin` | désactivation d'une version de consentement (audit, version publique) | `POST /admin/consent-versions/:id/deactivate` |
| `group-sessions-finance` | lectures finance et filtres, rôles | `GET /finance/me/payment-info`, `GET /admin/finance/{payments,balances,payouts,payout-batches,reconciliation,payment-events}` |
| `group-sessions-finance` | clôture d'une séance passée | `POST /group-sessions/:id/complete` |
| `medical` | liste/modification des notes, compte rendu par rendez-vous | `GET /care-notes`, `PATCH /care-notes/:id`, `GET /consultation-reports/appointment/:id` |
| `medical` | contacts d'urgence et adresses | `GET` et `DELETE /medical/emergency-contacts`, `PATCH /addresses/:id` |
| `practitioners` | planning : exceptions publiques, tarifs, suppressions entre praticiens | `GET /practitioners/:id/exceptions`, `PATCH`/`DELETE /me/rates/:id`, `DELETE /me/availability/:id`, `DELETE /me/exceptions/:id` |
| `appointments-payments` | configuration publique et simulation de webhook | `GET /payments/config`, `POST /admin/payments/simulate-webhook` |
| `support-disputes` | liste FAQ admin (brouillons inclus, rôles) | `GET /admin/support/faqs` |

Chaque test vérifie l'appartenance ou le rôle (401/403/404 selon le cas) en plus
du chemin nominal. Le test du changement de mot de passe a été renforcé au §7.

Correction de tests existants : la table `users` est sous RLS, une lecture via
`db.db` sans contexte ne voit aucune ligne. L'assertion « compte supprimé » de
la suite `admin` était donc toujours vraie, et la remise à zéro du verrouillage
de la suite `auth` n'avait pas d'effet. Ces accès passent désormais par
`runAs({ role: 'service_role' })`.

### 6.3 Résultats après modification

| Contrôle | Résultat |
|---|---|
| `cd api && npm run typecheck`, `npm run lint`, `npm run build` | OK |
| Tests unitaires API | 42/42 réussis |
| Intégration API (PostgreSQL 16 local) | **9 suites, 113 tests réussis ; 4 ignorés (MinIO)** — auth 17, appointments-payments 15, security-regressions 14, practitioners 14, group-sessions-finance 14, admin 11, medical 11, messaging-realtime 11, support-disputes 6 |
| `npm run lint` (racine) | 0 erreur, 45 avertissements hérités |
| Couverture e2e des routes (analyse statique) | 212/216 ; les 4 restantes sont couvertes par une boucle `${kind}` (3 suppressions de planning) et par le test unitaire Fastify du contact |

Observation nouvelle (P3) : `GET /api/practitioners/:id/exceptions` est public et
renvoyait le champ `reason` saisi par le praticien. Corrigée au §11.

## 7. Correction des deux P2 — 22 octobre 2026

### 7.1 Nettoyage : un échec n'annule plus les autres suppressions

Reproduction sur PostgreSQL réel : un ancien administrateur (rôles retirés, donc
ciblé) reste référencé par `admin_audit_logs.admin_id`, clé sans cascade. Sa
purge échouait, la transaction passait en état annulé (`current transaction is
aborted`), la route répondait 500 et aucune suppression n'était conservée.

Correction (`AdminService.cleanupNonTestAccounts`) : chaque compte est traité
dans un point de sauvegarde (`savepoint` / `release` / `rollback to`). Un compte
en échec est annulé seul, compté et détaillé dans le journal d'audit ; les autres
suppressions et l'audit sont validés.

Test e2e (`admin`) : l'ancien administrateur est conservé et signalé
(`failed: 1`, erreur dans `details.errors`), un autre compte est supprimé, le
compte `@test.com` et le super admin sont préservés. Ce test exécute réellement
le nettoyage : un garde-fou le fait échouer, sans rien supprimer, si la base
contient un compte ciblé qui n'a pas été créé par les e2e (`@domicares.test`).
Avant correction : `Expected 200, Received 500` ; après : réussi.

### 7.2 Changement de mot de passe : autres sessions révoquées

`POST /api/auth/password/change` révoque désormais, comme la réinitialisation,
tous les refresh tokens actifs de l'utilisateur, **sauf la famille de la session
courante**. Celle-ci est identifiée par `refreshToken` dans le corps (clients
mobiles) ou par le cookie httpOnly `refresh_token` (chemin `/api/auth`). Sans
session identifiable, toutes les sessions sont révoquées. Le format de réponse
`{ changed: true }` est inchangé ; le champ `refreshToken` est optionnel.
Le client web (`src/lib/api/auth.ts`) transmet son refresh token.

Tests : e2e `auth` (refus sans effet, conservation par corps et par cookie,
révocation de l'autre appareil, révocation totale sans session identifiable).
Avant correction : `Expected 401, Received 200` sur la session de l'autre appareil.
Vitest : le client envoie le refresh token courant.

Limite constatée alors : une rotation de refresh token d'un autre appareil
concurrente au changement pouvait produire un jeton non révoqué. Corrigée au §9.

Observation : même famille de défaut dans `MedicalService.notifyCareNoteShared`, corrigée au §8.

### 7.3 Résultats

| Contrôle | Résultat |
|---|---|
| Front : typecheck, build | OK |
| Front : Vitest | 63/63 réussis |
| Lint (racine) | 0 erreur, 45 avertissements hérités |
| API : typecheck, build ; tests unitaires | OK ; 42/42 |
| Intégration API (PostgreSQL 16 local) | **114 réussis, 4 ignorés (MinIO)** ; rejouée une seconde fois sur la même base : identique |

## 8. Partage d'une note de soin — 22 octobre 2026

Défaut : `notifyCareNoteShared` insérait le message de conversation avec un
`.catch()` dans la transaction du partage. Reproduit sur PostgreSQL réel, il est
plus grave qu'annoncé au §7 : si l'insertion échoue, la transaction est annulée,
mais le `catch` laisse la requête continuer. PostgreSQL transforme alors le
`COMMIT` en `ROLLBACK` sans erreur. L'API répondait **200, note partagée**, alors
que ni le partage, ni son journal (`care_notes_sharing_log`), ni la notification
du patient n'étaient enregistrés.

Correction : le message, facultatif, est inséré dans un point de sauvegarde
(`care_note_message`). Son échec est journalisé et annulé seul ; le partage, son
journal et la notification sont validés.

Test e2e (`medical`) : seule l'insertion du message est redirigée vers un
rendez-vous inexistant, ce qui provoque une vraie violation de clé étrangère
PostgreSQL au milieu du partage. Le test vérifie ensuite en base que la note est
partagée, journalisée et notifiée, et qu'aucun message n'a été créé. Avant
correction : `shared_with_patient` restait `false` malgré la réponse 200 ;
après : réussi.

Recherche du même schéma dans l'API : les autres `catch` relancent l'erreur ou
sont situés hors transaction. Il ne reste aucune requête SQL dont l'échec serait
capturé dans une transaction sans point de sauvegarde.

Résultats : API typecheck et build OK, 42/42 unitaires, **e2e 115 réussis,
4 ignorés (MinIO)**, lint 0 erreur.

## 9. Fenêtre de concurrence des révocations globales — 22 octobre 2026

Note de livraison : la PR malcomx2022/spark-of-creativity-09#89 a été fusionnée
sans le commit du §8 (`08ce150`, partage de note de soin), poussé quelques instants
après la fusion. Il est repris dans la PR de ce lot.

Défaut : en READ COMMITTED, une rotation de refresh token d'un autre appareil
dont la transaction n'est pas encore validée échappe à la révocation. La révocation
attend le verrou de ligne de l'ancien jeton, puis l'ignore car il est déjà révoqué.
Le nouveau jeton, inséré hors de son instantané, reste actif. Trois chemins sont
touchés : changement de mot de passe, réinitialisation et déconnexion de toutes
les sessions.

Correction (`AuthService`) : verrou transactionnel par utilisateur
(`pg_advisory_xact_lock`, clé `refresh_tokens:user:<id>`), pris par `refresh`
après le verrou de famille, et par chaque révocation globale juste avant la
requête de révocation. La révocation attend donc le COMMIT de la rotation, et son
instruction de révocation, démarrée après le verrou, voit le jeton émis. Dans
l'autre ordre, la rotation attend et détecte le jeton révoqué (révocation de la
famille). Ordre des verrous : famille puis utilisateur dans `refresh`,
utilisateur seul ailleurs ; aucun cycle n'est possible, donc pas d'interblocage.
Un jeton courant déjà révoqué ne désigne pas de famille à conserver : il peut
appartenir à une famille dont un tiers détient le jeton actif (vol puis rotation).
Dans ce cas, toutes les sessions sont révoquées et le client doit se reconnecter.

Tests e2e (`auth`), avec un recouvrement réel des transactions : la rotation de
l'autre appareil est suspendue après l'émission de son jeton, avant COMMIT ; la
révocation démarre et le test attend, via `pg_stat_activity`, qu'elle soit
bloquée sur un verrou ; la rotation est ensuite libérée. Un test par chemin
(changement, déconnexion partout, réinitialisation). Avant correction : les trois
échouent (`Expected 401, Received 200`) ; après : réussis, et stables sur
5 exécutions complètes de la suite. Un quatrième test vérifie qu'un jeton déjà
tourné par un tiers ne protège pas la session de ce tiers (il échoue si le filtre
`revoked_at` est retiré).

Observation : la déconnexion simple présentait la même fenêtre ; corrigée au §10.

Résultats : API typecheck, build, lint OK ; 42/42 unitaires ; **e2e 119 réussis,
4 ignorés (MinIO)**, identique sur 3 exécutions complètes ; front 63/63 ; lint 0 erreur.

## 10. Déconnexion simple — 22 octobre 2026

Défaut : `POST /api/auth/logout` révoquait le seul jeton transmis. Si ce même
appareil tournait son jeton au même moment, la déconnexion attendait le verrou de
ligne puis ignorait le jeton, devenu révoqué. Le jeton enfant restait actif : la
session survivait à la déconnexion.

Correction (`AuthService.logout`) : la déconnexion d'un appareil révoque toute la
**famille** du jeton (la chaîne de sessions de cet appareil), sous le même verrou
de famille que `refresh`. Dans l'ordre inverse, la rotation attend puis détecte
le jeton révoqué. En usage normal, seul le dernier jeton d'une famille est actif :
le résultat est identique à l'ancien comportement, hors concurrence. Un jeton
inconnu ou appartenant à un autre compte ne révoque rien. La déconnexion sans jeton
identifiable (ni corps ni cookie) révoquait déjà toutes les sessions ; elle prend
désormais le verrou par utilisateur, comme les autres révocations globales.
Verrous : famille seule pour la déconnexion d'un appareil ; aucun cycle n'est
possible avec `refresh` (famille puis utilisateur).

Tests e2e (`auth`) : rotation de l'appareil suspendue avant COMMIT, déconnexion
bloquée sur le verrou (constatée via `pg_stat_activity`), puis libération ; le
jeton enfant est révoqué. Avant correction : `Expected 401, Received 200` ; après :
réussi, stable sur 5 exécutions complètes de la suite. Un test vérifie aussi
qu'une déconnexion, par corps ou par cookie, ne ferme que la session de cet appareil.

Résultats : API typecheck, build, lint OK ; 42/42 unitaires ; **e2e 121 réussis,
4 ignorés (MinIO)** ; front 63/63 ; lint 0 erreur.

## 11. Motif des exceptions publiques — 22 octobre 2026

Défaut : `GET /api/practitioners/:id/exceptions`, sans authentification, renvoyait
le motif saisi par le praticien (par exemple « Hospitalisation »), donnée
personnelle possible, à tout visiteur.

Correction : la route utilise `OptionalJwtAuthGuard` et `ScheduleService.listExceptions`
renvoie `reason: null` sauf au praticien propriétaire (compte lié à `practitioners.user_id`).
La forme de la réponse est inchangée ; la date et `is_available` restent publiques,
car elles servent à la prise de rendez-vous. Front : le tableau de bord du
praticien (`AvailabilitySection`), authentifié, voit toujours ses motifs ; la prise
de rendez-vous (`NewAppointmentDialog`) n'ajoute le motif que s'il est présent et
affiche désormais « n'est pas disponible ce jour », sans détail.
`POST /practitioners/me/exceptions` renvoie toujours le motif à son auteur.

Test e2e (`practitioners`) : motif `null` pour un visiteur anonyme, un patient, un
autre praticien, un administrateur et un jeton invalide ; motif visible pour le
propriétaire. Avant correction : motif renvoyé à tous ; après : réussi.

Résultats : API typecheck, build, lint OK ; 42/42 unitaires ; **e2e 122 réussis,
4 ignorés (MinIO)** ; front typecheck OK, 63/63 ; lint 0 erreur.

## 12. Tests MinIO (`storage-s3`) — 22 octobre 2026

Constat : les 4 tests S3 réels étaient ignorés partout (`S3_TEST_ENDPOINT` absent),
y compris en CI. Ils ne pouvaient pas être exécutés simplement : MinIO ne
distribue plus d'images ni de binaires accessibles anonymement. `dl.min.io`
répond 410 pour la release épinglée, et `quay.io/minio/minio` comme Docker Hub
refusent le pull anonyme (jeton sans droit `pull`, API 401).

Correction :

- La release de production (`RELEASE.2025-09-07T16-13-09Z`, commit
  `07c3a429bfed433e49018cb0f78a52145d4bedeb`) est compilée depuis ses sources avec
  Go (`go install github.com/minio/minio@<commit>`), sans dépendre d'un registre.
- `api-ci.yml` : binaire mis en cache (`actions/cache`), compilé seulement en
  l'absence de cache, démarré sur `127.0.0.1:9000` avec des identifiants jetables
  et un dossier temporaire, puis la suite e2e reçoit `S3_TEST_ENDPOINT`.
- `storage-s3.e2e-spec.ts` : avec `S3_TEST_REQUIRED=1` (activé en CI), l'absence
  de serveur S3 fait échouer la suite au lieu de l'ignorer silencieusement.

Exécution locale (reproductible) :

```bash
GOBIN=/tmp/minio-bin CGO_ENABLED=0 go install -trimpath github.com/minio/minio@07c3a429bfed433e49018cb0f78a52145d4bedeb
MINIO_ROOT_USER=review MINIO_ROOT_PASSWORD=review-local-password /tmp/minio-bin/minio server /tmp/minio-data --address 127.0.0.1:9000 &
cd api && S3_TEST_ENDPOINT=http://127.0.0.1:9000 S3_TEST_REQUIRED=1 npm run test:e2e
```

Résultats : **e2e complète 126/126 réussis, aucun test ignoré** (PostgreSQL 16 et
MinIO locaux), dont les 4 essais S3 (Content-Length signé, publication des octets
validés, MIME falsifié rejeté, nettoyage de la quarantaine). Le script de démarrage
de la CI a été rejoué à l'identique (santé en 2 s, 4/4 avec ses identifiants).
Sans serveur S3 et avec `S3_TEST_REQUIRED=1`, la suite échoue avec un message explicite.

### Risque d'exploitation (P1) — corrigé au §13

`deploy/vps/docker-compose.yml` utilise `quay.io/minio/minio:RELEASE.2025-09-07T16-13-09Z`.
Un VPS qui a déjà cette image en cache continue de démarrer (`docker compose up`
ne retélécharge pas une image présente). En revanche, **une installation neuve
(document 07) ou une reconstruction du serveur échouera au téléchargement de
MinIO**. Options à décider par l'exploitant :
1. construire l'image MinIO depuis ce même commit (Dockerfile versionné) ;
2. pousser l'image actuelle du VPS vers un registre privé, avant toute perte du serveur ;
3. passer à un S3 hébergé (Wasabi, prévu par le compose).

Avant toute intervention, vérifier sur le VPS que l'image est bien présente :
`docker image ls quay.io/minio/minio`.

## 13. Image MinIO de production — 22 octobre 2026

Défaut (§12) : `docker-compose.yml` et `bascule.sh` reposaient sur
`quay.io/minio/minio` et `quay.io/minio/mc`, dont le téléchargement anonyme est
désormais refusé. Une installation neuve ou une reconstruction du VPS échouait.

Correction (option 1 du §12) :

- `deploy/vps/minio.Dockerfile` compile le serveur (`RELEASE.2025-09-07T16-13-09Z`,
  commit `07c3a429…`) et le client `mc` (`RELEASE.2025-08-13T08-35-41Z`, commit
  `7394ce0d…`) depuis leurs commits, sur `golang:1.24.7-alpine3.22`, puis les place dans
  `alpine:3.22`. Les `-ldflags` reproduisent `buildscripts/gen-ldflags.go`. Sans eux, le
  binaire se déclare `DEVELOPMENT.GOGET` et MinIO le traite comme un build non officiel
  (`IsSourceBuild`, `globalVersionUnix` nul). Le build échoue si la version annoncée
  n'est pas la release attendue.
- Mêmes versions qu'auparavant : le volume `minio_data` est repris tel quel. Le conteneur
  tourne en root, comme l'image officielle, pour garder les droits du volume.
- `docker-compose.yml` : `image: domicares-minio:RELEASE.2025-09-07T16-13-09Z` et
  `build: minio.Dockerfile`, avec les mêmes commande, variables, volume et réseau.
- `deploy-vps.yml` : si l'image locale manque, l'image officielle de la même release
  déjà présente sur le VPS est réétiquetée, sans compilation en production ; sinon,
  `docker compose build minio`. Le conteneur `minio` est recréé une fois, ce qui
  interrompt le stockage quelques secondes.
- `bascule.sh` : le client `mc` est construit localement s'il manque.
- `preflight.sh` : indique si l'image locale est présente, réétiquetable, ou à compiler.
- Nouveau workflow `minio-image.yml` : construit les deux cibles, démarre le serveur
  comme dans le compose, vérifie les versions annoncées, puis exécute les essais S3 réels
  de l'API contre ce conteneur.
- `api-ci.yml` : mêmes `-ldflags` pour le binaire de test, et nouvelle clé de cache.
- Guide d'installation (document 07, §6 et dépannage) mis à jour.

Validation locale (sans Docker, indisponible ici) :
- les instructions `RUN` des deux étapes de compilation, rejouées à l'identique sous
  un `sh` POSIX (`dash`), produisent des binaires annoncés
  `RELEASE.2025-09-07T16-13-09Z (commit-id=07c3a429…)` et
  `RELEASE.2025-08-13T08-35-41Z (commit-id=7394ce0d…)` ;
- suite S3 réelle contre ce serveur : 4/4 ;
- compilation à froid du serveur (cache Go vide, 4 cœurs) : 97 s, pic d'environ 1,5 Go
  de mémoire cumulée (échantillonnage toutes les 0,5 s) ;
- `bash -n` sur `bascule.sh` et `preflight.sh`, YAML des workflows et
  `docker compose config` valides.
La construction de l'image Docker elle-même est validée par le workflow
`minio-image.yml` sur la PR.

## 14. Sauvegarde et restauration (lot 6) — 22 octobre 2026

Avant : `backup.sh` ne faisait qu'un `pg_dump` quotidien. Pas de fichiers S3, pas de manifeste,
pas de copie hors site, pas d'alerte ni de restauration testée. Le guide conseillait une copie
hors site non chiffrée et une restauration par `pg_restore` seul.

Livré :

- `backup.sh` (POSIX, image `domicares-backup` = cible `backup` de `minio.Dockerfile` :
  `postgres:16-alpine`, `mc` épinglé, `age`, `rclone`, `curl`) : objets des trois buckets copiés
  avant et après le `pg_dump`, quarantaine `_pending/` exclue, rôles sans mots de passe,
  `objects.sha256`, `manifest.json` (version applicative, empreintes du dump et du schéma,
  décomptes), `SHA256SUMS`. Copie hors site chiffrée avec `age` vers un remote `rclone`, avec
  contrôle de taille et rétention. Refus de toute copie hors site non chiffrée. Statut
  `last-status.json`, alerte HTTP en cas d'échec, aucun dossier partiel conservé.
- Service `backup` : intervalle configurable (RPO), healthcheck `unhealthy` après 26 h sans réussite.
- `restore-check.sh` : empreintes, puis gardes « base vide et buckets vides » **avant toute
  écriture**, rôles, `pg_restore --exit-on-error`, objets, puis contrôle de chaque chemin de
  stockage référencé en SQL (fichiers, documents KYC, avatars, pièces jointes, anciens chemins
  `practitioner-documents/`) et relecture de son empreinte dans le S3 restauré.
- `restore-drill.sh` : exercice isolé (PostgreSQL et MinIO jetables, réseau docker interne).
- `preflight.sh` (copie hors site, chiffrement, alerte, ancienneté), `.env.example`,
  `deploy-vps.yml` (version applicative du manifeste), document 07 §13 (RPO 24 h, RTO 4 h,
  configuration, exercice mensuel, restauration de sinistre), document 10 (lot 6).
- Workflow `backup-restore.yml` : cycle complet en conteneurs, avec exercices sur la sauvegarde
  locale et sur l'archive hors site déchiffrée, et un cas négatif.

Validation locale (PostgreSQL 16 et MinIO réels, `mc`/`rclone` aux versions de l'image,
scripts exécutés sous `dash`) :

| Cas | Résultat |
|---|---|
| Sauvegarde complète + copie hors site chiffrée | ✔ 5 objets (dont un nom avec espace), `_pending/` exclu, archive `.tar.age` déposée et taille vérifiée |
| Restauration depuis l'archive hors site déchiffrée | ✔ 7 références résolues, 0 manquante, 1 URL externe signalée, empreintes relues identiques |
| Base cible non vide | ✔ refus |
| Bucket cible non vide | ✔ refus **avant** écriture en base (défaut d'ordre trouvé puis corrigé) |
| Objet ou dump altéré dans la sauvegarde | ✔ refus (`objects.sha256`, `SHA256SUMS`) |
| Objet référencé disparu de la source | ✔ exercice en échec, références listées |
| Copie hors site sans clé `age` / S3 injoignable / base injoignable | ✔ échec, statut `failed` avec l'étape, alerte reçue, `last-success` inchangé |
| Commandes de restauration de production du document 07 | ✔ rejouées telles qu'écrites |

Non validé ici, faute de Docker : construction de l'image `backup`, `restore-drill.sh` et
healthcheck en conteneur. Ces points sont couverts par `backup-restore.yml` sur la PR.
Reste à l'exploitant : configurer `BACKUP_OFFSITE_REMOTE`, `BACKUP_AGE_RECIPIENT` (clé privée
hors du VPS) et `BACKUP_ALERT_URL`, confirmer RPO et RTO, et lancer puis consigner le premier
`./restore-drill.sh` sur une vraie sauvegarde.

## 15. Campagne FedaPay sandbox automatisée — 22 octobre 2026

La campagne du document 09 exigeait une bascule du VPS en sandbox et une demi-journée manuelle.
Le script `api/test/campaign/fedapay-sandbox.campaign.ts` (`npm run campaign:fedapay`, configuration
`jest.campaign.config.cjs`, hors `npm test` et `test:e2e`) joue désormais S1 à S12 depuis une API
locale contre le vrai FedaPay sandbox, puis écrit le tableau du §4 dans `api/campaign-reports/`.
Mode opératoire, variables et limites : document 09, §4 bis.

Validation du harnais (`FEDAPAY_CAMPAIGN=fake`, PostgreSQL 16 local, base `domicares_test`), deux
passages consécutifs sur la même base :

| # | Résultat | Domicares | FedaPay (factice) |
|---|---|---|---|
| S1 | ok | paiement `paid`/`held`, rendez-vous `confirmed`, 14 250 retenus | approved |
| S2 | ok | paiement `paid`/`held`, inscription `paid` | approved |
| S3 | ok | paiement `failed`, rendez-vous `pending_payment` | declined |
| S4 | ok | paiement `canceled` (job `payments.cleanup` 200) | canceled |
| S5 | ok | nouveau paiement `paid`, ancien `canceled` | approved |
| S9 | ok | HTTP 201, `completed`, paiement `partially_refunded` | — |
| S10 | ok | HTTP 201, paiement `refunded` | — |
| S11 | sans objet | S9 rendu `completed` | — |
| S6 | ok | job 200, payout `ready` (rendez-vous et séance) | — |
| S7 | ok | création 201, reversement `completed` | sent |
| S8 | ok | création 201, reversement `failed`, paiement relibéré `ready` | — |
| S12 | ok | HTTP 201, 5 rapprochées, 1 écart expliqué (S1 remboursé hors FedaPay en S10) | — |
| S13 | non couvert | exige une URL publique | — |

Défauts du harnais trouvés et corrigés pendant la validation (le code applicatif est inchangé) :
une seconde exécution échouait (numéros de test déjà portés par les comptes de la première, y
compris dans `profiles`, que `handle_new_user_safe` ne renseigne alors pas). La réconciliation
comptait aussi les paiements d'autres exécutions ; elle est désormais jugée sur ceux de la
campagne en cours.

**Non exécuté ici** : la campagne contre le vrai sandbox. Les clés `sk_sandbox_…` et
`pk_sandbox_…` ne sont pas disponibles dans cette session. Elles doivent être fournies comme
variables d'environnement (`FEDAPAY_SANDBOX_SECRET_KEY`, `FEDAPAY_SANDBOX_PUBLIC_KEY`), jamais
dans un fichier versionné. Le rapport produit remplacera le tableau vide du document 09, §4.

## 16. Recette post-livraison du document 14 — 22 octobre 2026

Les parcours du document 14 (§4) n'avaient jamais été joués de bout en bout dans un navigateur :
les tests front simulaient l'API, et les tests API n'exerçaient pas l'interface. La recette
`npm run test:recette` les joue désormais dans Chromium, sur l'API compilée et une base
PostgreSQL réelles, sans aucune interception (sauf l'échec 503 simulé du contact). Le workflow
`recette.yml` la relance sur chaque PR. Détail et périmètre : document 14, §4 bis.

Résultat local (PostgreSQL 16, base `domicares_test`, Chromium 1194) : **10/10 scénarios**,
en environ 1 min après les builds (12/12 après l'ajout des notes de soin).

| Parcours | Résultat |
|---|---|
| Logout/login entre deux comptes (2 scénarios) | ✔ |
| Notifications praticien, coach, patient hors première page, ancienne notification, accès tiers refusé (5) | ✔ après correction |
| Chat mobile 390 px sur un rendez-vous ancien (1) | ✔ après correction |
| Contact accepté par l'API / échec avec champs conservés (2) | ✔ |

**Défaut trouvé** : un clic sur une notification de la liste ne suivait jamais son lien, car le
champ `link` n'était lu par aucun composant. Les liens par destinataire et la redirection
`/dashboard` étaient donc inaccessibles depuis l'application. Correction : `NotificationsSection`
et `src/lib/notification-link.ts`, qui ne suit que les chemins internes connus. Tests : 16 cas
sur le filtre des liens et 3 sur le composant (souris, clavier, lien externe ou inconnu). Front :
82 tests, typecheck, build et lint (0 erreur, 45 avertissements hérités). Preuve
inverse : sans le correctif, 5 scénarios de la recette échouent.

Lien des notes de soin : corrigé dans la foulée (voir ci-dessous).

Non exécuté ici : la réception réelle d'un e-mail de contact (Resend et vraie boîte), WebKit et
Safari sur appareil, et la notification push sur appareil. Ces points restent à vérifier sur
l'environnement livré.

### Lien des notes de soin

Le partage d'une note de soin notifiait le patient vers `/patient/appointments/:id`, une route
inexistante. Le patient n'avait d'ailleurs aucun écran pour lire ses notes partagées :
`PatientCareNotesSection` n'était plus montée, alors que `GET /care-notes/mine` existait.

Correction :
- lien `/dashboard/patient?tab=reports` côté API ;
- section des notes montée dans l'onglet `reports`, sous les comptes rendus ;
- anciennes notifications redirigées vers cet onglet par `notificationPath`.

Contrôles :
- e2e `medical` 12/12 ;
- front : 85 tests, typecheck, build et lint (0 erreur) ;
- API : 42 tests unitaires et build ;
- recette 12/12 (2 scénarios ajoutés, en échec sans la correction).

### Page ouverte par une notification push

La notification push gardait un texte générique, mais ouvrait toujours `/login` : l'API et le
service worker imposaient tous deux cette page. Désormais, la charge porte le chemin interne de
la notification (`pushTargetPath`), revérifié par `public/sw.js` avant ouverture. Tout autre
lien donne `/login`, et le texte reste générique. Le clic ouvre une fenêtre si l'onglet existant
ne peut pas naviguer.

Contrôles :
- API : 51 tests unitaires, typecheck, build ;
- front : 94 tests, typecheck, lint (0 erreur) ;
- 38 scénarios navigateur Chromium ;
- sans la correction, 9 tests échouent.

Non validé : la réception sur un appareil réel (WebKit et Safari compris). Le retour à la page
ciblée après une connexion est traité ci-dessous.

### Retour à la page après connexion

Une session expirée, ou une notification ouverte hors session, menait toujours à l'accueil de
l'espace après la connexion : `state.from` n'était lu par aucune page de connexion.
`src/lib/return-path.ts` gère désormais ce retour, appliqué par `ProtectedRoute`,
`navigateToDashboard`, `LoginWithOTP` et `VerifyOTP`. Détail : document 14, §4 bis.

La page est réutilisée une seule fois, dans les 15 minutes, si elle relève de l'espace du rôle
connecté. Une déconnexion volontaire l'efface. La recette a trouvé et fait corriger une
mémorisation résiduelle après le logout.

Contrôles :
- front : 104 tests, typecheck, build, lint (0 erreur) ;
- 38 scénarios navigateur Chromium ;
- recette 15/15 ;
- sans la mémorisation, le scénario du lien profond échoue.

### Retour vers la page notifiée (administrateurs et e-mails)

- **Administrateurs** : les connexions admin ignoraient la page mémorisée, et l'espace admin ne
  lisait pas `?tab=`. Les deux sont corrigés.
- **Lien de paiement admin** : `/admin?tab=payments` vise désormais l'onglet `finance`.
- **E-mails de notification** : le lien relatif est remplacé par une URL absolue vers la page
  notifiée, et le message est échappé dans le HTML.

Contrôles :
- front : 104 tests, typecheck, build, lint (0 erreur) ;
- 38 scénarios navigateur Chromium ;
- recette 16/16 ;
- API : 56 tests unitaires, build, e2e 122/122 (4 essais MinIO sautés, faute de MinIO local).

### Réception réelle du contact

Le formulaire est désormais exploitable à réception, et vérifiable avant de compter dessus :
- **Réponse** : `reply_to` vise le visiteur ;
- **Objet** : il porte le sujet du message ;
- **Suivi** : l'identifiant Resend est journalisé ;
- **Preflight** : il contrôle le domaine expéditeur vérifié et refuse une boîte de contact égale
  à l'adresse d'envoi ;
- **Outil** : `deploy/vps/contact-check.sh` suit la livraison chez Resend, et `--via-site` teste
  la chaîne complète.

Contrôles :
- API : 60 tests unitaires, typecheck, build, lint, e2e 122/122 ;
- recette 16/16 ;
- scripts testés contre un faux Resend et l'API locale.

**Non exécuté ici** : l'envoi réel, faute de clé Resend et de boîte dans cette session. Ce
contrôle reste à lancer sur le VPS (document 07, §9).

### Essais Safari sur iPhone

Aucun iPhone ni service d'appareils n'est disponible dans cette session : la recette physique du
document 12 reste à faire. En attendant, la recette post-livraison, sur API et base réelles, tourne
aussi en WebKit iPhone en CI, et en Chromium au gabarit iPhone. Le harnais passe par le menu mobile
pour la déconnexion, et cible chaque notification par son texte. Localement : 32/32 en Chromium
bureau et iPhone.

Le document 12 contient désormais une grille de résultats à remplir sur appareil.

### Notification push sur un vrai téléphone

Aucun téléphone n'est joignable depuis cette session. J'ai donc corrigé les causes d'échec propres
aux appareils réels, et ajouté de quoi tester en un geste :
- **Service worker** : il affiche toujours une notification (iOS révoque les abonnements après des
  push silencieux) ;
- **Clés VAPID** : la paire est vérifiée au démarrage, et le push est coupé proprement si elle est
  incohérente ;
- **Urgence** : `urgency: high` ;
- **Envoi de test** : route `POST /api/push/test` et bouton dans l'onglet Notifications, avec le
  résultat réel de l'envoi ;
- **iPhone** : l'interface indique l'installation nécessaire dans Safari.

Contrôles :
- API : 63 tests unitaires, e2e 122/122 ;
- front : 116 tests, typecheck, build, lint (0 erreur) ;
- 38 scénarios navigateur ;
- recette 32/32.

Reste à faire sur un appareil réel : document 12, point 7.

### Campagne FedaPay sur le vrai sandbox

Les clés `FEDAPAY_SANDBOX_*` ne sont pas présentes dans cette session : la campagne réelle reste
non exécutée. Le réseau atteint cependant le sandbox. Des sondes sans clé ont révélé que la route de
paiement sans redirection utilisée par le harnais (`/v1/transactions/{mode}`) n'existe pas. C'est
`/v1/{mode}` : corrigé, sinon S1 à S5 échouaient dès le premier essai réel.

Les sondes confirment aussi que le remboursement par API (`/v1/transactions/{id}/refund`) n'existe
pas. Domicares bascule alors comme prévu sur le canal manuel (502). Une ressource `/v1/refunds`
existe : la campagne en lira la forme.

Le contrôle S0 vérifie ces routes au démarrage. Campagne factice toujours verte (12 scénarios).

### Remboursement par l'API FedaPay

FedaPay n'offre pas de remboursement par API : la spécification OpenAPI et les SDK officiels PHP et
Node n'en contiennent aucun, et seul le tableau de bord rembourse (MTN). `/v1/refunds`, non documenté,
n'est pas utilisé. Le canal manuel devient le choix par défaut de l'écran Remboursements, et le
canal API l'indique.

Défaut corrigé sur la voie réelle. Après un remboursement partiel au tableau de bord, le statut
FedaPay `approved_partially_refunded` était lu comme « en attente ». Le nettoyage annulait alors
un paiement pourtant encaissé. Ce statut est désormais lu comme payé, et la réconciliation signale
le remboursement à enregistrer.

Contrôles :
- API : 72 tests unitaires, e2e 123/123 (le nouveau test échoue sans la correction, paiement annulé) ;
- front : 116 tests, lint (0 erreur), build ;
- campagne factice verte.

### Remboursement via `/v1/refunds`

Le tableau de bord FedaPay rembourse lui-même par `POST /v1/refunds` : son code public
(`RefundService.create`) envoie `{ transaction_id, amount, phone_number, description }` ; le
remboursement se relit par `GET /v1/refunds/{id}`. Les deux routes répondent 401 sans clé sur le
sandbox (route présente). Le client FedaPay les utilise désormais (document 08, §6) :
- `refundTransaction` : `POST /v1/refunds` avec la transaction, le montant et le motif ; numéro payeur ;
- refus HTTP ou statut `failed` immédiat : 502 `FEDAPAY_REFUND` avec le motif FedaPay, rien d'enregistré ;
- `pending` : `payouts.sync` relit le remboursement lui-même. Il confirme aussi un partiel, que la
  transaction ne montre pas, et clôt un `failed` sans écriture, avec notification à la finance ;
- 404 : `FEDAPAY_REFUND_UNAVAILABLE` et canal manuel, inchangé.

L'écran Remboursements repasse par défaut au canal API (« MTN Mobile Money ») ; le canal manuel reste.
La campagne vérifie ces routes en S0, exige en S9 un remboursement `completed` ou `pending` relu chez
FedaPay, et le confirme en S11 par le job, ou à défaut par l'administrateur.

Contrat relevé dans le tableau de bord, non publié : **non validé sur le vrai sandbox** (aucune clé
`FEDAPAY_SANDBOX_*` dans cette session). La campagne `FEDAPAY_CAMPAIGN=sandbox` doit passer S9 et S11
avant le premier remboursement réel.

Contrôles :
- API : 76 tests unitaires (dont 4 nouveaux pour le client HTTP) ; e2e 123/123, 4 essais MinIO sautés.
  Le test des remboursements couvre le refus immédiat, l'attente suivie de `sent` (confirmée par le
  job) et l'attente suivie de `failed`. L'ancienne logique du job laissait le partiel en attente ;
- front : 116 tests, lint (0 erreur, 45 avertissements), build ;
- campagne factice verte (S9 `completed`, S11 sans objet).

### Avertissements lint

Les 45 avertissements hérités (document 12) sont corrigés et `npm run lint` passe à
`eslint . --max-warnings 0`, de sorte que la CI refuse tout nouvel avertissement. Aucune règle
n'a été assouplie et aucun commentaire de désactivation n'a été ajouté.

- **Fast Refresh (9)** : les variants (`button`, `badge`, `toggle`, `navigation-menu`), les
  contextes et hooks (`form`, `sidebar`, type d'utilisateur) et `useTermsDialogs` passent dans
  des fichiers `.ts` voisins. `toast` n'est plus réexporté par `ui/sonner`.
- **`?? []` instables (16)** : chaque liste est stabilisée par `useMemo`. Pour `DocumentsSection`,
  les descriptions passent au niveau du module et le chargement des URL est stabilisé par `useCallback`.
- **Dépendances d'effets (20)** : chaque effet garde ses déclencheurs.
  - Widgets FedaPay (rendez-vous, séance de groupe, nouvel essai, reprise dans `PaymentDialog`) :
    le rappel du widget, qui se déclenche après l'initialisation unique, lit les dernières props
    par `useLatest` (ref mis à jour en effet de layout, avec deux tests Vitest).
  - Correctif pendant ce travail : la reprise d'un paiement en cours attendait la configuration
    FedaPay sur une valeur figée (10 essais pour rien). Elle la relit maintenant à chaque tour.
  - Préremplissage du payeur : mises à jour fonctionnelles, sans écraser une saisie.
  - KYC : un ref des praticiens déjà demandés évite de recharger des URL en cours de chargement.
  - Messagerie : le marquage « lu » se relance aussi quand des non-lus arrivent pendant que la
    conversation est ouverte.
  - Carte : le centre initial est lu à la création ; la carte n'est recréée qu'au changement de jeton.
  - Recherche d'adresse : `performSearch` passe en `useCallback` sur le jeton.

Contrôles : lint (0 erreur, 0 avertissement), typecheck, 118 tests Vitest (23 fichiers), build,
38 scénarios navigateur Chromium en local (WebKit en CI).

### Tests WebKit en local

En local, les projets WebKit échouaient : `Executable doesn't exist at …/webkit-2359/pw_run.sh`.
WebKit n'y est pas installé, et `playwright install` est exclu. Il exigerait en plus les bibliothèques
système de WebKit sur l'hôte.

Deux commandes Docker les remplacent :
- `npm run test:webkit` lance la suite `tests/browser` sur `webkit-iphone` et `webkit-ipad` ;
- `npm run test:recette:webkit` lance la recette réelle sur `webkit-iphone`.

`scripts/webkit-docker.sh` démarre `playwright run-server` dans `mcr.microsoft.com/playwright:v<version>-noble`.
La version est lue dans `node_modules/playwright-core`, qui est monté en lecture seule : rien n'est
téléchargé hors de l'image. Le script attend le serveur, puis lance `playwright test` sur l'hôte avec
`PW_WEBKIT_WS_ENDPOINT` et arrête le conteneur à la fin.

Les deux configurations Playwright connectent alors leurs projets WebKit au serveur. Avec
`exposeNetwork: '<loopback>'`, le navigateur atteint `127.0.0.1` de l'hôte (preview, API de recette),
avec un port publié et sans `--network host`. Le script fonctionne donc aussi avec Docker Desktop.
Les tests, `vite preview` et l'API restent sous Node 22, comme l'exigent les consignes ; l'image
fournit Node 24. Si la variable est absente, comme en CI, rien ne change. Si Docker est absent ou
arrêté, le script s'arrête avec un message explicite (code 2).

Contrôles locaux : `npm run test:webkit` 76/76 (WebKit iPhone et iPad), `npm run test:recette:webkit`
16/16 (API et PostgreSQL 16 réels), lint et typecheck. Ce sont des résultats d'émulation WebKit, pas
une recette sur iPhone physique (document 12).

### Délai de l'installation des navigateurs en CI

Le 22 octobre 2026, l'étape `npx playwright install --with-deps` de Web CI a duré plus de 20 minutes
sans échouer. Le miroir apt `azure.archive.ubuntu.com` servait les dépendances système de WebKit à
quelques dizaines de ko/s (2 min 15 s pour 5,8 Mo). Aucun délai n'étant fixé, le job pouvait courir
jusqu'à la limite GitHub de 6 heures. Il a été annulé, puis relancé avec succès en 4 minutes.

Désormais, Web CI et la recette passent par `scripts/ci-playwright-install.sh` :
- chaque tentative est coupée après 8 minutes (`PW_INSTALL_TIMEOUT`), avec 3 tentatives
  (`PW_INSTALL_ATTEMPTS`). `timeout` arrête le groupe de processus de npx ; l'`apt-get` lancé sous
  `sudo` lui échappe (voir ci-dessous) ;
- avant une nouvelle tentative, `dpkg --configure -a` termine une installation interrompue ;
- apt réessaie de lui-même un téléchargement figé (`Acquire::Retries 3`, délai de 30 s) ;
- après le dernier échec, une annotation `::error::` explicite est émise.

L'étape est plafonnée à 30 minutes et chaque job à 45 minutes, contre 4 à 6 minutes d'habitude.

Contrôles locaux : le script, exécuté avec un faux `npx`, coupe une installation figée puis réussit
à la tentative suivante. Il échoue avec le code 1 après trois échecs, renvoie le code 2 sans argument
et ne laisse aucun processus orphelin. Le YAML des deux workflows a été validé. La vraie installation
n'est exercée que sur les runners GitHub (`playwright install` est exclu en local).

**Reprises inopérantes, corrigées le 24 octobre 2026.** Run 55 de la recette (fusion de #119) : la
tentative 1 est coupée après 480 s, puis les tentatives 2 et 3 échouent en une seconde, « Could not get
lock /var/lib/dpkg/lock-frontend. It is held by process 2958 (apt-get) ». Playwright installe les
dépendances par `sudo` ; sudo exécute `apt-get` dans sa propre session, hors du groupe que `timeout`
signale, et l'`apt-get` de la tentative coupée gardait le verrou. Correction dans le script :
- avant chaque reprise, `release_apt` arrête cet `apt-get` (`TERM`, puis `KILL` après 60 s) et attend
  la fin d'un `dpkg` en cours, sans jamais l'interrompre ;
- `DPkg::Lock::Timeout "120"` : apt-get attend le verrou au lieu d'échouer aussitôt.

Reproduction locale avec des substituts (`npx` qui lance un `apt-get` par `setsid`, comme sudo) : avant
la correction, tentatives 2 et 3 en échec « Could not get lock », code 1 ; après, succès à la tentative 2
et aucun `apt-get` restant, y compris quand `apt-get` ignore `SIGTERM` (arrêt par `KILL` après 60 s).
La vraie installation reste exercée seulement sur les runners GitHub.

### Avertissements de la recette navigateur

Le journal CI de la recette (job du 23 octobre, 1 693 lignes lues en entier) contenait les avertissements
suivants. Ceux qui relèvent du projet sont corrigés :

- **Build Vite du serveur de recette** (le même qu'avec `npm run build`) :
  - zod 4 place des commentaires `@__PURE__` que Rollup ne sait pas rattacher. Rollup les retire sans
    effet sur le code produit. `build.rollupOptions.onwarn` ignore ce seul cas (`INVALID_ANNOTATION`
    dans `node_modules/zod/`) ;
  - « chunk de plus de 500 kB » : c'était `mapbox-gl`, 1,9 Mo une fois minifié, indivisible et déjà
    chargé à la demande (`LazyPractitionerMap`). Il passe dans son chunk `vendor-map`, que `index.html`
    ne précharge pas, avec un budget de 2 100 ko. Le plugin `domicares-chunk-budget` garde la limite
    de 500 ko pour tous les autres chunks : contre-épreuve faite avec un budget abaissé.
- **`npm ci`, paquets dépréciés** :
  - eslint 9 passe en 10, avec `@eslint/js` 10 et `eslint-plugin-react-hooks` 7. Les règles de hooks
    restent les deux d'avant (`rules-of-hooks` en erreur, `exhaustive-deps` en avertissement), sans
    les règles React Compiler du « recommended » de la v7 ;
  - les deux nouvelles règles recommandées d'eslint 10 sont corrigées dans le code. Pour
    `preserve-caught-error` (7 cas), l'erreur d'origine est attachée en `cause`, et
    `tsconfig.app.json` reçoit `ES2022.Error` (géré depuis Safari 15). Pour `no-useless-assignment`
    (1 cas), voir `return-path.ts` ;
  - recharts 2 passe en 3 : seuls les types de `ui/chart.tsx` changent (payload du Tooltip via
    `TooltipContentProps`, `LegendPayload`, clé React indépendante de `dataKey`) ;
  - API : glob 10, apporté par `test-exclude` 7 via `babel-plugin-istanbul`, est remplacé par
    `test-exclude` 8 (glob 13), forcé par un override versionné. La couverture Jest fonctionne.
    glob passe ensuite en 14 pour des avis de sécurité (§108).
- **Service PostgreSQL de la recette** : `POSTGRES_INITDB_ARGS=--auth-local=trust --auth-host=trust`
  fixe les méthodes par défaut d'initdb, ce qui supprime son avertissement « trust ». Le `pg_hba.conf`
  est identique ligne pour ligne (vérifié dans le conteneur).

Ce qui reste, et pourquoi :
- « no usable system locales were found » venait de l'image `postgres:16-alpine`, celle de la
  production : corrigé ensuite en CI et en production (§ « Locales PostgreSQL » ci-dessous) ;
- les `DeprecationWarning` `punycode` et `url.parse()` étaient émis par l'action `setup-node@v5`, pas
  par le projet. La recette passe à `setup-node@v6`, et ils ont disparu de son journal (CI de la PR
  du 23 octobre : 48/48). Web CI, API CI et l'image MinIO sont passés à leur tour en v6, avec les
  mêmes paramètres (`cache: npm` explicite, aucun champ `packageManager`) ;
- l'astuce `git init` de `actions/checkout` (« hint: … suppress this warning ») n'est pas un
  avertissement du projet.

Contrôles :
- `npm ci` sans avertissement, audit à 0 vulnérabilité ;
- typecheck, lint (0 erreur, 0 avertissement), 118 tests Vitest, build sans avertissement ;
- navigateur : Chromium 38/38, WebKit en Docker 76/76 ;
- recette réelle : Chromium et Chromium iPhone 32/32, WebKit iPhone 16/16 ;
- API : typecheck, build, couverture Jest (76 tests), e2e 123/123 (4 essais MinIO sautés) ;
- rendu de contrôle recharts 3 dans Vitest (aires, barres, lignes, secteurs, `ChartContainer`),
  non commité.

### Locales PostgreSQL

initdb, dans `postgres:16-alpine`, journalisait « no usable system locales were found » : l'image ne
contient pas `locale -a` (paquet `musl-locales`). Aucune option d'initdb ne l'évite ; c'est l'import
des collations système qui échoue, que l'on passe `--no-locale` ou le fournisseur ICU (vérifié).

Décision : même correction en CI et en production.
- `deploy/vps/postgres.Dockerfile` reprend `postgres:16-alpine` et ajoute `musl-locales`. initdb
  importe alors 307 collations système, dont `fr_FR`, sans avertissement ; l'image garde sa taille
  (420 Mo).
- Production : `docker-compose.yml` construit `domicares-postgres:16-alpine-locales`, et le
  déploiement exécute `docker compose build postgres` sans `--pull`. Guide, `preflight.sh`, consignes
  de `deploy/vps` et retour arrière : document 07, §6.
- CI : dans API CI et la recette, le service PostgreSQL devient une étape qui construit l'image. Un
  service GitHub ne se construit pas. La disponibilité est attendue en TCP et une étape finale
  affiche les avertissements PostgreSQL. `backup-restore.yml` et `restore-drill.sh` (`PG_IMAGE`)
  restaurent dans la même image.

Contrôles locaux (Docker) :
- l'avertissement apparaît avec l'image officielle et disparaît avec la nouvelle ;
- tri par défaut identique (ordre des octets) dans les deux images : les index texte existants
  restent valides ;
- un volume créé par l'ancienne image redémarre sur la nouvelle sans erreur, données intactes, et
  `pg_import_system_collations` ajoute 304 collations ;
- étape CI rejouée : base prête en 2 s, schéma natif chargé, aucun avertissement.

L'image n'a pas été construite telle quelle ici : le proxy HTTPS de l'environnement n'est pas reconnu
par apk. Le certificat du proxy a été fourni au seul build de test, non versionné. La CI, sans proxy,
construit le Dockerfile versionné. Aucun déploiement n'a été exécuté.

### Avertissement initdb « trust » en production

initdb journalisait aussi `enabling "trust" authentication for local connections` à la création de la
base de production. La recette ne l'émettait déjà plus (PR #104). `POSTGRES_INITDB_ARGS=--auth-local=trust
--auth-host=trust` est maintenant fixé dans `docker-compose.yml`, dans `restore-drill.sh` et dans
`backup-restore.yml`. Ce sont les méthodes par défaut d'initdb, rendues explicites.

Contrôle dans `domicares-postgres:16-alpine-locales`, avec et sans le paramètre : le `pg_hba.conf`
est identique ligne pour ligne (7 règles, dont `host all all all scram-sha-256` ajoutée par
l'entrypoint). Avec le paramètre, le démarrage ne produit plus aucun avertissement.

Le paramètre n'agit qu'à la création d'une base neuve. Au prochain déploiement, le conteneur
`postgres` est recréé de toute façon, pour l'image avec locales, et la base existante est inchangée.

## 17. Point du 24 octobre 2026 — recette activée

### Environnement de recette

| Contrôle | Résultat | Preuve |
|---|---|---|
| Déploiement en recette | **réussi** | `deploy-vps.yml` run 47 (`workflow_dispatch`, cible `recette`, SHA `52e03ec`) : `domicares-recette-api`, `-worker`, `-web` recréés ; `-postgres` (sain), `-minio`, `-backup` (sain) en service |
| Santé de l'API de recette | **200** depuis le runner GitHub | étape « Vérifier l'API » : 502 à la 1re tentative (démarrage), 200 à la 2e |
| DNS | `staging.domicares.life` → même IP que `domicares.life` | résolution DNS publique du 24/10 |
| Accès depuis l'environnement de développement | **non vérifiable** | le proxy sortant de cette session refuse le sous-domaine (502 du proxy, « injection failed ») : `/api/health`, `/api/payments/config` et le `basic_auth` du site restent à contrôler depuis un poste autorisé |
| Contrôle « SHA validé en recette » | **inactif** | `RECETTE_AUTO` absente (« Contrôle non applicable (cible recette, RECETTE_AUTO=absent) ») : le run 46 (`push`) a déployé la production directement |
| Version dans la sauvegarde de recette | **défaut** | `backups/.app-version: Permission denied` (non bloquant, voir document 10 §7) |
| Production | saine | `GET /api/health` → `ok` ; `GET /api/payments/config` → `sandbox` |

Rien n'est déclaré validé côté recette fonctionnelle : le document 16 §4 reste à dérouler.

### CI « Recette post-livraison » sur `main`

Deux échecs de natures différentes, non corrigés à ce jour :

- **#118 (run 53)** : 47/48. Seul WebKit iPhone échoue : `page.goto: WebKit encountered an internal error`
  sur `/dashboard/patient?tab=messages` (scénario 1, changement de compte). Le blocage de `page.goto` par
  `checkout.js`, corrigé par #118, n'est plus en cause : l'erreur vient du navigateur. La PR elle-même
  était verte (run 52). Cause à établir avec la trace (artefact du run).
- **#119 (run 55)** : aucun test lancé. L'installation des navigateurs dépasse 480 s (miroir apt lent),
  puis les tentatives 2 et 3 échouent immédiatement : `dpkg frontend lock` tenu par l'`apt-get` de la
  tentative 1 (pid 2958). `timeout` ne tue pas ce processus, lancé sous `sudo` par Playwright, si bien que
  les reprises de `scripts/ci-playwright-install.sh` sont inopérantes après un dépassement. Correction à
  prévoir dans ce script : attendre la libération du verrou dpkg, ou terminer l'`apt-get` restant, avant
  chaque reprise.

Aucune exécution sur `main` depuis (filtre de chemins). Les PR #120 à #124 ne touchent pas les chemins
du workflow.

## 18. Tests front prioritaires — 25 octobre 2026

27 tests Vitest dans `src/components/__tests__/`, API et widget FedaPay simulés :

| Composant | Tests | Parcours couverts |
|---|---|---|
| `CompleteConsultationForm` | 4 | champs requis, corps envoyé à `/consultation-reports` (clôture, sans `practitionerId`), erreur API (saisie conservée), envoi unique |
| `FedaPayWidget` | 6 | numéro normalisé et widget ouvert sur la transaction, numéro invalide, 409, erreur API vers `onError`, succès (méthode enregistrée, `/payments/:id/sync`), fenêtre fermée |
| `NewAppointmentDialog` | 7 | formulaire incomplet, praticien choisi (disponible, indisponible, non validé), adresse manuelle avec et sans GPS, géolocalisation absente |
| `PaymentDialog` | 8 | propriété du rendez-vous, création et widget, succès, fermeture sans payer, paiement expiré, séance de groupe (sans montant), 409, refus de l'API |
| `TriageForm` | 2 | questionnaire incomplet, envoi complet |

Défauts mis au jour et corrigés (chaque test concerné échoue sans la correction) :
- **Validation des formulaires `react-hook-form`** (`NewAppointmentDialog`, `TriageForm`) : depuis le passage à
  zod 4 (#64), `@hookform/resolvers` 3.10 cherchait `error.errors`, absent de zod 4, et relançait la `ZodError`.
  Un formulaire incomplet n'affichait aucun message et la soumission partait en rejet non géré.
  `@hookform/resolvers` passe à 5.9.1 (prise en charge de zod 4) ; `TriageForm` type ses valeurs d'entrée et de sortie.
- **Message « Formulaire incomplet »** de la demande de rendez-vous : `handleFormError` lisait
  `form.formState.errors`, pas encore à jour dans ce rappel, et n'affichait qu'un texte générique ; il lit
  désormais les erreurs reçues de `handleSubmit`.
- **Paiement précédent expiré** (`PaymentDialog`) : après son annulation à l'ouverture, l'indicateur
  « Vérification en cours... » restait affiché et masquait le bouton Payer jusqu'à la réouverture du dialogue.

Contrôles : typecheck, 162 tests Vitest (31 fichiers), lint (0 avertissement), build, audit 0 vulnérabilité élevée.

## 19. Tests unitaires API (ledger, soldes, jetons, état des comptes) — 25 octobre 2026

41 tests Jest dans `api/src/**/*.spec.ts`. Les requêtes passent par `test/unit/fake-trx.ts` : une transaction
Kysely sans base, qui compile chaque requête avec le vrai compilateur PostgreSQL, l'enregistre et renvoie
des lignes simulées. Les e2e restent la preuve d'exécution sur PostgreSQL 16.

| Unité | Tests | Ce qui est vérifié |
|---|---|---|
| `LedgerService` | 13 | écritures équilibrées en configuration de production et frais au patient, pour des montants de 100 à 1 000 000 XOF (entiers, net au praticien) ; écart de commission porté et signalé ; aucune ligne à zéro ; idempotence ; un compte créé une seule fois, `payable` au nom du praticien, comptes plateforme cherchés par `owner_id IS NULL` |
| `BalancesService` | 10 | `parseGroupSessionRef` ; périmètre rendez-vous et séances de groupe, réservations et remboursements partiels ; aucune écriture si le solde est inchangé ; upsert sinon ; `repairAll` ne rapporte que les soldes corrigés |
| `TokensService` | 11 | seule l'empreinte du refresh token est stockée, avec l'expiration configurée ; famille conservée à la rotation ; JWT (secret, sujet, durée) ; aucune session pour un compte supprimé, suspendu ou introuvable ; jeton à usage unique : invalidation des précédents, empreinte seule, consommation en une requête conditionnelle |
| `assertActiveAccount` / `AccountStatusService` | 7 | actif, suspension terminée ou en cours (403), supprimé ou introuvable (401) ; lecture dans le contexte service |

Aucun défaut trouvé. Contrôles : typecheck, 173 tests unitaires (20 suites), lint, build ; le dossier `test/`
reste hors du build.

## 20. jsPDF à la demande, `useMessages`, erreur WebKit du run 53 — 25 octobre 2026

**jsPDF chargé à la demande.** Six composants importaient `jspdf` et `jspdf-autotable` statiquement : les
tableaux de bord patient, praticien et coach téléchargeaient à l'ouverture le chunk `jspdf` (386 ko, 126 ko
compressés) et `jspdf.plugin.autotable` (31 ko), avant tout export. `src/lib/pdf.ts` (`loadPdf`) les importe
au clic sur « Télécharger » ; seul ce module y fait encore référence dans le build. Le compte rendu de
consultation praticien, sans gestion d'erreur jusque-là, affiche désormais « Erreur d'export » si le
chargement échoue (hors ligne). Test : `src/lib/__tests__/pdf.test.ts` (document et tableau produits).

**TODO de `useMessages`.** `useMessages` (agrégation de toutes les conversations, une requête par conversation)
et `useMarkMessageAsRead` n'avaient plus aucun appelant : la messagerie passe par `useConversations`. Le
fichier est supprimé ; `ContactDialog` utilise le `useSendMessage` de `useConversations`, qui faisait le même
appel. Test : `ContactDialog.test.tsx` (envoi dans la conversation du rendez-vous, échec affiché, saisie
conservée).

**Erreur WebKit du run 53.** La trace du test en échec montre, juste après la connexion du second patient, un
`page.goto` lancé pendant que le tableau de bord chargeait encore une soixantaine de modules : ces requêtes sont
annulées (« Load request cancelled »), puis WebKit reste 21 s sur la requête du document avant
« WebKit encountered an internal error ». Ce n'est pas un défaut de l'application ; le test attend désormais que
le réseau se calme après la connexion (`networkidle`, 10 s au plus) avant de naviguer. L'avertissement
« Service worker unavailable … R.waiting » de la même trace vient de `serviceWorkers: 'block'` dans la
configuration Playwright, pas d'une erreur de `PwaStatus`.

Contrôles : typecheck, 165 tests Vitest, lint (0 avertissement), build, 40 scénarios navigateur Chromium en local ;
la recette WebKit tourne en CI.

## 21. Numéros à 10 chiffres dans les widgets de paiement — 11 novembre 2026

Point de départ : revue du 11/11 (`main` / `992c397`). Le support FedaPay a fourni le 27/10 des numéros
`momo_test` au format béninois à 10 chiffres (`0166000001`, `0164000001`), seuls approuvés par le sandbox
(document 09 §4 bis).

**Défauts constatés.**

- `PhoneInput` coupait toute saisie à 8 chiffres (`localNumberLength={8}`) dans les quatre écrans de
  paiement (`FedaPayWidget`, `PaymentDialog`, `GroupSessionPaymentWidget`, `RetryGroupSessionPaymentWidget`),
  alors que l'aide affichée annonçait « Les deux formats sont acceptés : avec ou sans le préfixe 01 » et que
  l'API accepte `^\+229(01)?\d{8}$` (`payments.dto.ts`, `group-sessions.dto.ts`). Le format à 10 chiffres,
  en vigueur au Bénin depuis le 30 novembre 2024, ne pouvait pas être saisi : ni les numéros de test
  approuvés en sandbox, ni les numéros réels au nouveau format une fois en live.
- L'encadré « Mode Test » et la console (`console.log` au chargement) indiquaient les anciens numéros à
  8 chiffres, que le sandbox n'approuve pas.
- Le message d'erreur proposait `+2290101XXXXXXXX` (préfixe doublé) au lieu de `+22901XXXXXXXX`.

**Correction.**

- `src/lib/fedapay-phone.ts` : motif partagé `BENIN_MOBILE_MONEY_PATTERN` (identique à l'API), longueurs
  locales `[8, 10]` et numéros de test sandbox (approuvés `+229 01 66 00 00 01` / `+229 01 64 00 00 01`,
  refus constaté `+229 66 00 00 00`).
- `PhoneInput` : props optionnelles `localNumberLengths` et `validationPattern`. Sans elles, comportement
  inchangé (inscription, connexion OTP, contacts d'urgence, numéro de reversement restent à 8 chiffres).
- Les quatre écrans de paiement utilisent ces props et le motif partagé ; l'encadré sandbox passe par
  `FedaPaySandboxNumbers` ; les `console.log` de numéros de test sont retirés ; message d'erreur corrigé.
- Aucun changement d'API, de route, de règle FedaPay ni de schéma : `formatPhoneForFedaPay` envoie déjà
  le numéro sans `+229` (`0166000001`).

**Tests.** `FedaPayWidget.test.tsx` : saisie de `0166000001` → `POST /payments` avec `+2290166000001`,
widget FedaPay ouvert avec `phone_number.number = 0166000001`, numéros sandbox affichés ; un numéro à
10 chiffres sans `01` est refusé sans appel. `ui/__tests__/phone-input.test.tsx` : limite à 8 chiffres
inchangée sans les nouvelles props, saisie à 10 chiffres et coupure au-delà, indicateur invalide sans `01`.

**Contrôles** (11/11/2026, Node 22) : `npx tsc --noEmit -p tsconfig.app.json` ok ; `npm run lint`
0 erreur, 0 avertissement ; `npm test` **170 tests**, 34 fichiers ; `npm run build` ok. Les scénarios
Playwright ne saisissent pas de numéro de paiement ; ils tournent en CI.

**Reste.** Paiement sandbox de bout en bout depuis l'interface de la recette avec `+229 01 66 00 00 01`
(document 16 §4). Hors paiement, accepter aussi les 10 chiffres touche l'identité des comptes (numéros
enregistrés au format à 8 chiffres, connexion OTP, Twilio) : à décider avant toute modification.

## 22. Numéros béninois à 10 chiffres hors paiement — 8 décembre 2026

**Décision** (équipe, 08/12) : la numérotation béninoise compte 10 chiffres. Plan ARCEP Bénin en vigueur
depuis le 30 novembre 2024 : l'ancien numéro à 8 chiffres est précédé de `01`
(`+229 97 00 00 00` → `+229 01 97 00 00 00`). Option retenue parmi celles du document 16 §7 :
**accepter les deux formats avec correspondance**, sans migration des numéros enregistrés.

**Défaut constaté.** Inscription patient et praticien, connexion OTP, contacts d'urgence et numéro de
reversement limitaient la saisie à 8 chiffres ; le bouton « Envoyer le code » de la connexion OTP
exigeait en dur 12 caractères (`+229` + 8 chiffres). Un nouveau numéro ne pouvait donc pas être saisi.

**Correction.**

- Front : `src/lib/benin-phone.ts` (motif `^\+22901\d{8}$`, 10 chiffres, indication `01 XX XX XX XX`,
  `toBeninTenDigits` pour afficher au nouveau format un numéro enregistré à 8 chiffres). Utilisé par
  `PatientSignup` (téléphone et contact d'urgence), `PractitionerSignup` et `practitioner-validation`,
  `LoginWithOTP`, `Add/EditEmergencyContactDialog` (envoi bloqué tant que le numéro est incomplet) et
  `PaymentInfoSection` (numéro de reversement ; l'API accepte déjà les deux formats). Les quatre widgets de
  paiement FedaPay sont inchangés (`lib/fedapay-phone.ts`, 8 ou 10 chiffres, numéros sandbox).
- API : `normalizeAccountPhone` (`auth/phone.util.ts`) convertit un numéro béninois à 8 chiffres au
  format à 10 chiffres pour l'inscription, l'OTP (envoi Twilio vers le numéro joignable), les profils, les
  praticiens et les SMS de notification. `normalizePhoneNumber` reste inchangé pour les paiements.
  `phoneLookupVariants` retrouve un compte enregistré à 8 chiffres : connexion OTP (profil, praticien,
  utilisateur) et contrôles d'unicité (inscription, praticien, profil). Aucun changement de route, de
  schéma SQL ni de règle FedaPay.

**Tests.** API : `phone.util.spec.ts` (conversion, autres pays inchangés, variantes) ;
`auth.e2e-spec.ts` : compte enregistré à 8 chiffres retrouvé par OTP avec le numéro à 10 chiffres, et
inscription refusée (409) pour la même ligne sous l'autre format ; numéro à 8 chiffres converti à l'envoi
OTP et à la création du compte. Numéros de test des suites `practitioners` et `appointments-payments` au
format à 10 chiffres. Front : `benin-phone.test.ts`, cas « compte béninois » de `phone-input.test.tsx`,
`LoginWithOTP.test.tsx` saisi au format `01…`.

**Preuve de non-vacuité.** Correspondance neutralisée (`phoneLookupVariants` limité au numéro saisi) :
le test e2e OTP échoue (un nouveau compte est créé, identifiant différent) ; rétablie : 24/24.

**Contrôles** (08/12/2026, Node 22) : front `npx tsc --noEmit -p tsconfig.app.json` ok, `npm run lint`
0 avertissement, `npm test` **174 tests** (35 fichiers), `npm run build` ok. API `npm run typecheck` ok,
`npm test -- --runInBand` **186 tests**, `npm run build` ok, `npm run test:e2e` sur PostgreSQL 16 local
jetable chargé avec les six fichiers de `db/native/` : **173 réussis**, 5 sautés (suite S3, sans MinIO local).

**Reste.** Les numéros déjà enregistrés gardent leur format à 8 chiffres en base (le compte utilisateur
passe au format à 10 chiffres à sa prochaine connexion OTP). Une migration des données serait une
évolution SQL séparée (source reproductible et procédure pour la base existante). Recette sur appareil :
inscription et connexion OTP avec un numéro réel au format `+229 01…`.


**Même écran (inscription patient), 08/12.** Libellé « Adresse complète * * » : `PatientSignup` écrivait
l'astérisque dans le libellé alors que `AddressSearchInput` l'ajoute déjà pour un champ `required`.
Astérisque retiré du libellé ; test `components/__tests__/AddressSearchInput.test.tsx` (un seul
astérisque). Couleur harmonisée dans toute l'application (demande de l'équipe) : l'astérisque des
champs obligatoires prend la couleur du libellé, convention déjà majoritaire (65 occurrences). Les
25 astérisques rouges sont alignés : `AddressSearchInput`, `FileUploadInput`, `PractitionerSignup`,
`NewAppointmentDialog`, `CompleteConsultationForm`, `admin/KYCQueue`. Front : `npm test` 175 tests,
typecheck, lint et build ok ; rendu de `/signup/patient` vérifié par capture Chromium.

**Même écran : champ « Adresse complète », 08/12.** Défauts reproduits dans Chromium (preview, API
simulée) et par test : (1) au clic, la liste de suggestions s'ouvrait et prenait le focus, les caractères
tapés étaient perdus (présent avant cette série, tous les écrans utilisant `AddressSearchInput`) ;
(2) une adresse tapée sans choisir de suggestion n'était pas transmise au formulaire : inscription refusée
(« au moins 10 caractères »), et impossible si la recherche d'adresse est indisponible ; (3) bordure
d'erreur appliquée au conteneur, champ sans identifiant (libellé non relié, pas de défilement vers l'erreur).
Correction : `onOpenAutoFocus` neutralisé (le focus reste dans le champ) ; props `id` (libellé relié,
`aria-invalid`) et `allowFreeText` (adresse tapée transmise sans coordonnées), activée par l'inscription
patient seulement : l'inscription praticien et les écrans qui exigent des coordonnées GPS sont inchangés.
L'inscription patient passe l'erreur au composant. Tests : `AddressSearchInput.test.tsx` (saisie libre,
focus conservé, `aria-invalid`, texte seul ignoré sans l'option). Chromium : adresse trop courte →
bordure rouge, focus sur le champ ; adresse libre → `POST /auth/register` avec
`pendingOnboarding.address = { label: "Domicile", address: "Cotonou carré 1027 Djidjè" }`.
Front : `npm test` 177 tests, typecheck, lint et build ok.

**Même écran : antécédent « Autre », 08/12.** Cocher « Autre » enregistrait le mot « Autre » dans
`chronicDiseases`, sans indication exploitable pour le praticien. Correction : la case fait apparaître
« Précisez l'antécédent * » (200 caractères au plus), exigé tant qu'elle est cochée ; `lib/medical-history.ts`
remplace « Autre » par « Autre : <précision> » dans la liste envoyée (format et route API inchangés).
Tests : `lib/__tests__/medical-history.test.ts`. Chromium (preview, API simulée) : sans précision, message
et focus sur le champ, aucun envoi ; avec « Drépanocytose », `pendingOnboarding.medicalHistory =
["Asthme", "Autre : Drépanocytose"]`. Front : `npm test` 180 tests, typecheck, lint et build ok.

**Même écran : afficher le mot de passe, 08/12.** Les deux champs mot de passe de l'inscription patient
n'avaient pas de bouton afficher/masquer (seule la réinitialisation en avait un, codé dans la page).
Nouveau composant `components/ui/password-input.tsx` (même rendu ; libellé accessible, `aria-pressed`,
bouton 44×44 px qui ne soumet pas le formulaire ; `autoComplete="new-password"` à l'inscription).
Test : `ui/__tests__/password-input.test.tsx`. Chromium bureau et 390 px : bascule indépendante des deux
champs, pas de débordement horizontal. Front : `npm test` 178 tests (181 après fusion de la précision « Autre »), typecheck, lint et build ok.

## 23. Revue complète des écrans : boutons en double et débordements mobiles — 8 décembre 2026

**Méthode.** Parcours Chromium automatisé (preview du build, API NestJS `NODE_ENV=test` à fournisseurs
factices, PostgreSQL 16 local, comptes de recette patient, praticien, coach et admin) en 1280 px et 390 px :
133 écrans et onglets. Pour chaque écran, relevé des boutons et liens visibles portant le même nom accessible,
et du défilement horizontal du document. Doublons propres à chaque élément conservés : « Demander un
rendez-vous » par carte, « Historique » par ligne KYC, « Gérer » par clé d'API, menus d'en-tête et pied de page.

**Doublons corrigés.**
- Connexion (`/login-email`, `/patient-login`, `/practitioner-login`), mot de passe oublié, réinitialisation :
  `<Link>` entourant un `<Button>` (deux éléments interactifs, deux arrêts de tabulation) → `Button asChild`.
- Reçu de paiement : second ✕ de l'en-tête retiré (`DialogContent` fournit le sien).
- Profil praticien et coach : « Statut d'agrément » doublait « Documents KYC » (mêmes trois fichiers, deux
  boutons « Voir », et `insurance_document_url` libellé « Assurance RCP » ici, « Diplôme/Certificat » là). La
  carte garde statut, commentaire et alerte ; les fichiers se gèrent dans « Documents KYC », où le remplacement
  reste possible tant que le dossier n'est pas `approved` (règle de l'ancienne carte) et où le libellé suit le
  métier, comme `KYCQueue`. Coach : « Documents KYC » passe de Disponibilité à Profil.
- « Zone d'intervention » : bouton « Actualiser » retiré (même requête que « Profil professionnel »). Les
  « Actualiser » restants rechargent des données distinctes et ont un nom accessible propre.
- Coach : un seul « Créer une séance de groupe » (en-tête). Admin : sous-onglet Finance › Webhooks retiré
  (même liste que l'onglet « Webhooks », cible des notifications `/admin?tab=webhooks`).

**Mobile (390 px).** Cases à cocher, interrupteurs et radios Radix sont des `<button>` : la règle
`button { min-height: 44px }` les étirait (16×44 px) ; ils en sont exclus (16×16 px mesurés). Débordements
corrigés par retour à la ligne : en-tête « Notifications récentes », filtres Webhooks et Audit, schéma de
reversement (Finance), en-têtes API et Recherches ; sous-onglets Revenus du coach défilants.

**Contrôles** (08/12/2026, Node 22). `NoNestedButtons.test.tsx` : 6 tests ; les 5 tests de pages échouent sur
le code antérieur. Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 186 tests ok (187 après fusion de l'affichage du mot de passe), `npm run lint`
ok, `npm run build` ok. Chromium après correction : aucun élément imbriqué sur les trois écrans de connexion,
un seul « Créer une séance de groupe », aucun défilement horizontal sur les onglets signalés (notifications
patient, revenus et notifications coach, Finance, API, Audit, Webhooks, Recherches).

## 24. Afficher le mot de passe sur tous les champs — 8 décembre 2026

**Défaut.** Après l'inscription patient (§22), six champs mot de passe restaient sans bouton afficher/masquer :
connexion patient, praticien et administrateur, et les deux champs de l'inscription praticien. La
réinitialisation avait le sien, codé dans la page, sans nom accessible (bouton annoncé sans libellé).

**Correction.** Ces champs et les deux de `ResetPassword` utilisent `components/ui/password-input.tsx`
(libellé « Afficher/Masquer le mot de passe », `aria-pressed`, bouton 44×44 px qui ne soumet pas le formulaire).
`autoComplete="current-password"` aux connexions, `"new-password"` à l'inscription et à la réinitialisation.
Aucun changement de route, de validation ni d'API.

**Contrôles** (08/12/2026, Node 22). `pages/__tests__/PasswordToggle.test.tsx` : 3 tests (connexions patient,
praticien, admin), en échec sur le code antérieur. Front : `npx tsc --noEmit -p tsconfig.app.json` ok,
`npm test` 190 tests ok, `npm run lint` ok, `npm run build` ok. Chromium (preview) en 390 et 1280 px : bouton
présent et fonctionnel sur les trois connexions et les deux champs de l'inscription praticien, 44 px,
aucun débordement horizontal. Réinitialisation non rejouée en navigateur (exige un jeton valide de l'API) :
couverte par le typecheck et le rendu commun du composant.

## 25. Inscription praticien : libellés et phrase d'acceptation — 8 décembre 2026

**Défauts reproduits** (Chromium 390 px, preview). Inscription praticien : les libellés « Sexe », « Profession »
et « Adresse complète » ne nommaient pas leur champ (listes Radix et champ d'adresse sans `id`) : clic sur le
libellé sans effet, champ annoncé sans nom. Même défaut pour « Sexe » à l'inscription patient, dont la
validation cherchait `#gender` pour y placer le focus. Phrase « J'accepte la Charte… et les CGU » (et son
équivalent patient) découpée en blocs centrés : la règle mobile `button { min-height: 44px }` s'appliquait
aux liens de la phrase.

**Correction.** `id` et `aria-invalid` sur les listes Sexe, Profession et Spécialité sportive ; `id="address"`
sur `AddressSearchInput` (le praticien garde la sélection obligatoire d'une adresse géolocalisée). Liens de la
phrase en `inline min-h-0 text-left` (liens en ligne : exception WCAG 2.5.8). Aucune règle de validation ni
d'API modifiée.

**Contrôles** (08/12/2026, Node 22). `pages/__tests__/SignupLabels.test.tsx` : 2 tests, en échec sur le code
antérieur. Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 189 tests ok (192 après fusion du §24), `npm run lint` ok,
`npm run build` ok. Chromium 390 px : aucun libellé orphelin sur les deux inscriptions ; listes et adresse
nommées (« Sexe * », « Profession * », « Adresse complète * ») ; phrase d'acceptation alignée à gauche
(91 px praticien, 68 px patient) ; le lien de la Charte ouvre son dialogue sans cocher la case.

## 26. Formulaires et boutons : noms accessibles et action en double — 8 décembre 2026

**Défaut.** Audit Chromium (preview + API et PostgreSQL locaux) des pages publiques et de chaque onglet
des espaces patient, praticien, coach et administrateur : contrôles sans nom pour un lecteur d'écran.
- Une soixantaine de boutons réduits à une icône (copier, actualiser, supprimer, modifier, pagination,
  pièce jointe, envoi de message, itinéraire…) et la croix des notifications (`ui/toast.tsx`).
- Champs de recherche sans libellé (recherche de praticien, comptes rendus, messages, avis, utilisateurs,
  audit, recherches) et zone de saisie du chat.
- Interrupteurs « En ligne » (disponibilités) et canaux de notification sans libellé associé ; listes
  « Sexe » (profil), filtres d'administration, champs de dates (Audit, Webhooks) et formulaires admin
  (bac à sable, reversements, remboursements, support, conformité) dont le libellé visible ne pointait pas
  sur le contrôle.
- `ConfirmEmail` : le lien « Connectez-vous ici » doublait le bouton « Retour à la connexion », et la règle
  mobile des 44 px l'étirait.

**Correction.** `aria-label` sur les boutons-icônes, champs de recherche, filtres sans libellé visible et
dates ; `id`/`htmlFor` lorsque le libellé existe déjà ; icône de recherche `aria-hidden` ; lien en double
retiré. Aucun changement de route, de règle métier, d'API ni de mise en page.

**Contrôles** (08/12/2026, Node 22). `components/__tests__/AccessibleNames.test.tsx` : 3 tests (balayage des
sources : tout bouton sans texte porte `aria-label` ou `title` ; croix de notification nommée ; une seule action
vers la connexion sur `ConfirmEmail`), tous en échec sur le code antérieur. Front : `npx tsc --noEmit -p
tsconfig.app.json` ok, `npm test` 195 tests ok (après fusion de §25), `npm run lint` ok, `npm run build` ok. Audit Chromium relancé
après correction (1280 px, tous les onglets des quatre rôles) : aucun contrôle sans nom, aucun libellé orphelin.
Les boutons radio du triage signalés au premier passage sont les champs natifs masqués de Radix (faux positif).
Lecteur d'écran réel (VoiceOver, TalkBack) non testé.

## 27. Audit axe-core : contrastes, listes déroulantes et barres de progression — 8 décembre 2026

**Méthode.** axe-core 4 (règles WCAG 2 A/AA et bonnes pratiques) injecté par Playwright dans le preview
(API et PostgreSQL locaux) : 12 pages publiques en 390 px, puis chaque onglet des espaces patient, praticien,
coach et administrateur en 1280 px. Script hors dépôt ; axe-core n'est pas ajouté aux dépendances.

**Défauts relevés avant correction.**
- *Critiques* : 15 onglets avec une liste déroulante sans nom (Radix `SelectTrigger`, rôle `combobox` : le texte
  affiché ne le nomme pas) ; le champ d'adresse des deux inscriptions plaçait sur un `<div>` les attributs
  `type="button"`, `aria-haspopup` et `aria-expanded` du déclencheur de Popover.
- *Sérieux* : contraste insuffisant sur 44 écrans. En cause : le bleu principal (4,11:1 sous le texte blanc), le gris
  secondaire sur fond gris clair (onglets, 4,34:1), le rouge des alertes et d'« Urgence 112 » (3,6 à 3,8:1), et
  quelques nuances vertes et jaunes. S'y ajoutaient les barres de progression sans nom, que `ui/progress.tsx`
  annonçait aussi « indéterminées », faute de transmettre `value` à Radix.

**Correction.**
- *Thème clair* (`index.css`), même teinte, luminosité réduite :
  - `--primary` 39 → 34 % (5,2:1) ;
  - `--muted-foreground` 46,9 → 43 % (5,0:1 sur `--muted`) ;
  - `--destructive` et `--urgent` portés à `0 72,2 % 50,6 %` (4,8:1).
- *Listes et barres* :
  - 24 listes reliées à leur libellé (`id`/`htmlFor`) ou nommées par `aria-label` ;
  - `Progress` transmet `value`, et ses 4 usages sont nommés.
- *Champ d'adresse* : `PopoverAnchor` au lieu de `PopoverTrigger`. Il s'ouvre toujours au focus et au clic, et
  cliquer dans le champ ne referme plus la liste.
- *Ponctuel* :
  - pastilles de statut (rendez-vous, chat, OTP) et chiffres verts et jaunes en nuance 700 ;
  - heure des messages envoyés à 90 % d'opacité, initiales des conversations sur fond bleu plein ;
  - jours du mois voisin sans demi-opacité (calendrier) ;
  - description des notifications d'erreur à pleine opacité ;
  - page 404 en français, aux couleurs du thème, dans un `<main>`.
- Aucun changement de route, d'API ni de règle métier. L'application n'active pas de thème sombre.

**Contrôles** (08/12/2026, Node 22).
- `AccessibleNames.test.tsx` : +3 tests (listes nommées par balayage des sources, valeur de la barre de
  progression, contrastes des jetons du thème clair). `AddressSearchInput.test.tsx` : +1 test (aucun attribut
  de bouton sur le conteneur, ouverture au clic). Les 4 échouent sur le code antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 199 tests ok, `npm run lint` ok,
  `npm run build` ok.
- axe-core relancé après correction : 0 défaut critique et 0 défaut sérieux sur l'ensemble des écrans audités.
- Captures en 390 px (accueil) et 1280 px (rendez-vous patient) : teintes conservées, aucun débordement.

**Restent ouverts** (modérés, lot suivant) :
- ordre des titres (23 écrans) et absence de `h1` (19) ;
- points de repère (`main` unique, régions).
- Le dégradé du bouton « Je suis patient » (accueil) n'est pas mesuré par axe ; non vérifié.

## 28. Plan des titres et zones de page — 8 décembre 2026

**Défaut.** Défauts modérés laissés ouverts au §27 (axe-core), plus ceux relevés sur 11 pages publiques
ajoutées à l'audit :
- *Pas de titre principal* : 19 écrans, dont connexion, inscriptions, confirmation d'e-mail et espace admin.
  Le titre visible y était le `CardTitle` de shadcn, toujours rendu en `<h3>`.
- *Ordre des titres sauté* : 23 écrans, en `h1 → h3`. Les indicateurs chiffrés des tableaux de bord
  (« Rendez-vous à venir », « À traiter », « Revenus totaux »…) étaient des `<h3>`, et les titres d'alerte
  des `<h5>`.
- *Zone principale* : l'accueil, la confirmation d'e-mail et le retour de paiement n'avaient pas de `<main>`.
- *Navigations* : deux `<nav>` portaient le même nom « Navigation principale » (en-tête et tuiles de l'espace
  patient).

**Correction.**
- `CardTitle` accepte `as` (`h1`, `h2`, `h3`, `h4` ou `p` ; `h3` par défaut, donc sans effet ailleurs).
  Style inchangé.
- Titres de page en `h1` : 13 pages d'authentification, d'inscription, de paiement et d'administration.
- Sections et cartes placées directement sous le `h1` passées en `h2` : inscriptions, contact, triage, CGU,
  confidentialité, choix du profil, résultats et carte de recherche, pied de page.
- Les 79 libellés d'indicateurs chiffrés deviennent des paragraphes (`as="p"`), les deux titres de graphiques
  restent des titres.
- `AlertTitle` est rendu en `<div>` ; le nom affiché sur la photo de profil est un paragraphe.
- Espace admin : un `h2` réservé aux lecteurs d'écran porte le nom de l'onglet ouvert, entre le `h1` et les
  cartes.
- `<main>` ajouté sur l'accueil, la confirmation d'e-mail et le retour de paiement ; la navigation par tuiles
  de l'espace patient s'appelle « Sections de mon espace ».
- Ponctuel : adresses e-mail soulignées dans le texte (CGU, confidentialité) ; « Disponible / Indisponible » de
  la recherche en nuance 700.
- Aucun changement visuel : aucune règle CSS ne cible les balises de titre.

**Contrôles** (08/12/2026, Node 22).
- `pages/__tests__/HeadingOutline.test.tsx` : 7 tests. Six pages vérifient un seul `h1`, aucun saut de niveau et
  un `<main>` ; le septième vérifie le rendu de `CardTitle` et `AlertTitle`. Tous échouent sur le code antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 206 tests ok, `npm run lint` ok,
  `npm run build` ok.
- `npx playwright test --project chromium` : 40 scénarios ok (projet WebKit non lancé localement, couvert par la
  CI).
- axe-core relancé après correction sur 23 pages publiques en 390 px et tous les onglets des quatre rôles en
  1280 px : 0 défaut, toutes gravités confondues.
- Non vérifié : `/verify-otp` sans état de navigation (la page redirige et ne rend rien) et la navigation par
  titres avec un lecteur d'écran réel.

## 29. Affichage mobile à 320 px et zones tactiles — 8 décembre 2026

**Défaut.** Mesure Playwright (preview, API et PostgreSQL locaux, mobile tactile 320×640) de 19 pages publiques
et de chaque onglet des quatre espaces.
- *Débordement horizontal* sur 15 onglets, jusqu'à 71 px :
  - en-têtes « titre + bouton » en ligne insécable : « Actualiser » (notifications, profil professionnel,
    disponibilités, coordonnées bancaires, OTP, API), « Ajouter un créneau », « Gérer » (API), badge « Validé » ;
  - titre « Revenus et Reversements » avec son compteur ;
  - sous-onglets Opérations et Conformité (admin) ;
  - filtres du support admin.
- *Zones tactiles trop petites* : cases à cocher et boutons radio de 16×16 px (inscriptions, triage, dossier médical,
  API), sous le minimum WCAG 2.5.8 de 24 px. Ils sont exclus de la règle des 44 px depuis le §23, qui les étirait.

**Correction.**
- 22 en-têtes de section ou de carte passent en `flex-wrap` avec un écart, et leur bloc de titre en `min-w-0`.
  Le bouton passe sous le titre lorsque la place manque ; la mise en page large est inchangée.
- Rangées « Gérer » (API) et filtres du support : retour à la ligne autorisé.
- Les 11 titres de section `h2` avec icône et badge peuvent passer à la ligne.
- Sous-onglets Opérations et Conformité : défilement horizontal, comme les revenus du coach (§23).
- Indicateurs des disponibilités : icônes non compressibles ; « Heures / semaine » peut passer à la ligne
  (l'icône disparaissait à 320 px).
- `Checkbox` et `RadioGroupItem` : pseudo-élément transparent qui porte la zone tactile à 26×26 px. Le dessin
  reste à 16 px, et les zones de deux options espacées de 8 px ne se chevauchent pas.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/MobileLayout.test.tsx` : 2 tests, tous deux en échec sur le code antérieur.
  - Le balayage des sources n'accepte plus d'en-tête « titre + action » insécable ; il en listait 22 avant
    correction.
  - Le second vérifie la zone tactile des cases et des radios.
- Mesure Playwright après correction, à 320 et 390 px : aucun débordement horizontal sur l'ensemble des écrans.
- Zone tactile vérifiée dans Chromium à 320 px (`elementFromPoint` à 4 px de chaque côté du dessin, inscription
  patient et triage), et un toucher à 4 px du bord coche bien la case. Capture des disponibilités à 320 px.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 201 tests ok (208 après fusion du §28), `npm run lint` ok,
  `npm run build` ok, `npx playwright test --project chromium` ok. WebKit n'a pas été lancé localement ; il est
  couvert par la CI.

## 30. Navigation au clavier : retour du focus, menu mobile et annulation — 8 décembre 2026

**Défaut.** Parcours au clavier (Tab, Entrée, Échap) dans Chromium à 1280 et 390 px, sur preview, API et PostgreSQL
locaux : 15 pages publiques et les quatre espaces. Chaque arrêt de tabulation affiche un anneau de focus. En revanche :
- *Focus perdu à la fermeture* des fenêtres « Payer maintenant » et « Contacter » : Échap les ferme, mais le focus
  tombe sur `<body>` et l'utilisateur repart du haut de la page. Radix rend le focus au `DialogTrigger` ; ces fenêtres
  sont ouvertes par un état et n'en ont pas. Même cause pour toute `Dialog`, `AlertDialog` ou `Sheet` pilotée par état.
- *Menu mobile* : le panneau se déclarait `role="dialog"` `aria-modal="true"` sans piéger le focus. Échap ne le
  fermait pas, et les lecteurs d'écran annonçaient une fenêtre modale inexistante.
- *Annulation immédiate* : « Annuler » sur une carte de rendez-vous, ou dans « Paiement requis », annulait le rendez-vous
  sans confirmation. Entrée sur un bouton focalisé suffisait. L'annulation est définitive et l'autre partie est
  notifiée, alors qu'« Accepter » et « Refuser » demandaient déjà confirmation.
- Bouton de fermeture des fenêtres et panneaux nommé « Close » (anglais).

**Écarté après vérification.**
- La fenêtre coach « Créer une séance » demandait deux Échap. À l'ouverture, le champ adresse émet en local le toast
  « Configuration manquante » (clé de géocodage absente), et ce toast, dernière couche Radix, consomme le premier
  Échap. Ce n'est pas un défaut de la fenêtre.
- Le « bouton sans nom » de la fenêtre de paiement est le radio MTN, nommé par son `<Label htmlFor>`.
- La croix des toasts n'était « masquée » que pendant sa transition d'opacité (`focus:opacity-100`).

**Correction.**
- `hooks/useReturnFocus.ts`, branché dans `DialogContent`, `AlertDialogContent` et `SheetContent`.
  - Il mémorise l'élément actif à l'ouverture et le refocalise à la fermeture s'il est encore dans la page.
  - Sinon, le comportement Radix d'origine s'applique, et un `onCloseAutoFocus` fourni par l'appelant reste prioritaire.
  - Avec un déclencheur Radix, l'élément refocalisé est le même qu'avant.
- `Header` : le menu mobile redevient un panneau déroulant (bouton `aria-expanded`, navigation nommée). Échap le
  referme et rend le focus au bouton. Un Échap déjà consommé par une couche Radix (`defaultPrevented`) est ignoré.
- Annulation de rendez-vous : confirmation `AlertDialog`, sur le modèle d'« Accepter » et « Refuser ».
  - Elle nomme l'autre partie, la date et l'heure.
  - Ses boutons sont « Garder le rendez-vous », qui reçoit le focus, et « Annuler le rendez-vous ».
  - Elle s'applique dans `AppointmentCard` (patient et praticien) et dans la liste « Paiement requis » d'`AppointmentsTab`.
  - L'appel API `POST /appointments/:id/cancel` est inchangé.
- Boutons de fermeture de `Dialog` et `Sheet` : « Fermer ».

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/KeyboardFocus.test.tsx` : 5 tests, tous en échec sur le code antérieur.
  - Retour du focus pour `Dialog` et `AlertDialog` ouvertes par état.
  - Nom « Fermer ».
  - Confirmation avant annulation : Entrée n'annule plus, et « Garder » rend le focus à « Annuler ».
  - Menu mobile : pas de rôle `dialog`, Échap le ferme et rend le focus.
- `NoNestedButtons.test.tsx` est mis à jour pour le nom « Fermer ».
- Sonde Playwright sur la recette locale après correction :
  - « Payer maintenant » et « Contacter » rendent le focus à leur bouton.
  - « Annuler » ouvre la confirmation, focus sur « Garder le rendez-vous », puis le rend à « Annuler ».
  - À 390 px, le menu mobile se ferme par Échap et le focus revient sur « Ouvrir le menu ».
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 213 tests ok (218 après fusion de #167), `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Aucune recette Safari sur appareil physique pour ce lot.

## 31. Titre d'onglet propre à chaque page — 8 décembre 2026

**Défaut.** Seules l'accueil et la page 404 fixaient leur titre (`<Helmet>`). Les 30 autres routes, dont les quatre
espaces, gardaient le titre générique d'`index.html`, ou celui de la dernière page qui en avait fixé un. Conséquences
(WCAG 2.4.2) :
- les onglets ouverts et l'historique se ressemblaient tous ;
- un lecteur d'écran n'annonçait pas de nouvelle page après une navigation.

**Correction.**
- `lib/page-titles.ts` : table unique chemin → libellé, suffixé « | DomiCares ».
  - Les libellés reprennent le titre principal de chaque page.
  - La barre finale est ignorée, et `/payment/callback/:paymentId` reçoit le titre du retour de paiement.
- `components/RouteTitle.tsx`, monté une fois dans `BrowserRouter` (`App.tsx`), applique ce titre.
  - L'accueil et la 404 gardent leur propre `<Helmet>`, plus profond et donc prioritaire.
  - Les redirections (`/terms`, `/privacy`, `/dashboard`, anciennes adresses) prennent le titre de leur destination.
- Aucune page ni route modifiée.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/RouteTitle.test.tsx` : 3 tests.
  - Chaque `<Route path>` d'`App.tsx` a un titre, hors accueil, 404 et redirections : une route ajoutée sans titre
    fait échouer le test.
  - Normalisation des chemins.
  - `document.title` est mis à jour.
- Preview Chromium :
  - accueil → « Services » → retour : le titre suit, et l'accueil retrouve le sien ;
  - `/patient-login`, `/signup/practitioner`, `/search-coaches`, `/payment/callback/pay_1` : titres attendus ;
  - adresse inconnue : « Page introuvable | DomiCares » ;
  - `/dashboard/patient` sans session redirige vers `/login` : « Connexion par SMS | DomiCares ».
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 216 tests ok (221 après fusion du §30), `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 32. Messages d'erreur reliés à leur champ — 8 décembre 2026

**Défaut.** Dans les formulaires à validation applicative, les messages d'erreur n'étaient pas reliés à leur champ.
Formulaires concernés : inscriptions patient et praticien, création de séance coach, coordonnées bancaires, pièce
jointe, adresse. Le message s'affichait sous le champ (`<p class="text-destructive">`) sans `aria-describedby`.
- Sur le champ, un lecteur d'écran annonçait le libellé sans l'erreur ; la bordure rouge restait la seule indication
  (WCAG 1.3.1, 3.3.1).
- `aria-invalid` manquait sur la plupart des champs.
- Le numéro de téléphone affichait son aide de format, ou son erreur, dans un `<span>` non relié.
- Le champ d'adresse sans identifiant fourni (séance coach) n'était pas relié à son libellé.
- Ce même libellé affichait « Lieu * * » : l'astérisque était écrit dans le libellé et ajouté par `required`.

**Correction.**
- `lib/field-error.ts` :
  - `fieldErrorProps(id, erreur)` pose `aria-invalid` et `aria-describedby` sur le champ, seulement en cas d'erreur ;
  - `fieldErrorId(id)` donne l'identifiant du message.
- Champs reliés à leur message :
  - inscription patient : 12 champs, dont sexe, téléphones et case des conditions ;
  - inscription praticien : 16 champs ; le groupe « Types de séances » devient `role="group"` nommé et décrit ;
  - séance coach : 10 champs ; le lieu passe son erreur à `AddressSearchInput` au lieu d'un message à part ;
  - coordonnées bancaires : 3 champs.
- Composants partagés :
  - `AddressSearchInput` : identifiant généré par `useId` s'il n'est pas fourni (libellé enfin relié) ; erreur reliée.
  - `FileUploadInput` : erreur reliée au champ fichier.
  - `PhoneInput` : l'aide de format, ou l'erreur qui la remplace, décrit le champ et s'ajoute à un `aria-describedby`
    fourni par l'appelant sans l'écraser. `aria-invalid` est posé en cas d'erreur.
- Séance coach : libellé « Lieu » ; l'astérisque vient de `required`.
- Règles de validation, textes et mise en page inchangés, en dehors de cet astérisque.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/FieldErrors.test.tsx` : 5 tests, tous en échec sur le code antérieur.
  - Balayage des sources : aucun message `{…Errors.champ}` sans identifiant relié.
  - Description accessible calculée (`toHaveAccessibleDescription`) : formulaire de séance, adresse, téléphone avec
    description externe conservée, pièce jointe.
  - Libellé « Lieu * » à un seul astérisque.
- Preview Chromium à 390 px, inscription patient envoyée vide (validation native désactivée pour atteindre la validation
  applicative) : les 11 champs en erreur sont `aria-invalid` et décrits par leur message, et le focus va au prénom.
- Front, après fusion de `main` (#171) : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 243 tests ok,
  `npm run lint` ok, `npm run build` ok, `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé
  localement ; il est couvert par la CI.

## 33. Finalité des champs (autocomplete) et numéros internationaux collés — 8 décembre 2026

**Défaut.**
- *Finalité des champs absente* (WCAG 1.3.5) sur les champs de données personnelles : seuls les mots de passe la
  déclaraient. Champs concernés : nom, prénom, date de naissance, téléphone et email des inscriptions ; identifiant
  des trois pages de connexion ; formulaire de contact ; profil ; téléphones de paiement.
  - Le navigateur et les gestionnaires de mots de passe ne proposaient pas le remplissage automatique, ou le
    proposaient au mauvais champ.
  - Sur mobile, chaque inscription devait être tapée entièrement.
- *Numéro international mal lu* par `PhoneInput` : un numéro collé ou rempli automatiquement
  (« +229 01 97 00 00 00 ») gardait l'indicatif comme partie du numéro, puis était tronqué à « 2290197000 ».
  Le numéro enregistré était faux. Le défaut existait déjà pour un simple collage.
- Le code de `VerifyOTP` n'avait pas de nom accessible. Celui de `LoginWithOTP` en avait un.
- L'aperçu d'une pièce jointe dans la messagerie portait l'alternative anglaise « Preview ».

**Vérifié sans changement.** `input-otp` pose déjà `autocomplete="one-time-code"` : iOS et Android proposent le code
reçu par SMS.

**Correction.**
- `autoComplete` sur 23 champs :
  - `given-name`, `family-name`, `bday`, `tel` et `email` dans les inscriptions patient et praticien ;
  - `username` pour l'identifiant des connexions patient, praticien et administration ;
  - `email` sur « Mot de passe oublié » ;
  - `tel` sur la connexion par SMS ;
  - `name`, `email` et `tel` sur le formulaire de contact ;
  - `name` et `tel` sur le profil ;
  - `tel` sur les trois téléphones de paiement.
  - Les contacts d'urgence et les comptes créés par un administrateur concernent un tiers : ils n'en reçoivent pas.
  - L'adresse reste une recherche, sans remplissage automatique qui court-circuiterait les suggestions.
- `lib/phone-utils.ts` : `localDigitsFromInput`, utilisé par `PhoneInput`, retire l'indicatif s'il est explicite
  (`+229`, `00229`), ou si le numéro dépasse la longueur locale maximale et commence par l'indicatif.
  - Une saisie chiffre par chiffre n'est pas touchée.
  - Les numéros à 8 et 10 chiffres des paiements restent acceptés.
  - Aucune logique de paiement ou de validation n'est modifiée.
- `VerifyOTP` : `aria-label="Code de vérification"`. Messagerie : alternative « Aperçu : nom du fichier ».

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/Autocomplete.test.tsx` : 9 tests.
  - Valeur `autoComplete` attendue pour chaque champ concerné, mots de passe compris.
  - Nom accessible des champs de code.
  - Six cas de numéros (+229, 00229, sans +, 8 chiffres, local, saisie partielle).
  - Collage dans `PhoneInput`.
  - Les tests qui touchent les sources et le composant échouent sur le code antérieur.
- Preview Chromium à 390 px :
  - attributs présents sur l'inscription patient et la connexion ;
  - « +229 01 97 00 00 00 » collé dans le téléphone de l'inscription donne `0197000000`, contre `2290197000` avant.
- Fusion de `main` (§32) : les lignes `id="…"` des inscriptions combinent `autoComplete` et `fieldErrorProps`.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 252 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Le remplissage automatique réel de Safari sur iPhone n'a pas été vérifié sur appareil.

## 34. Préférence « réduire les animations » — 8 décembre 2026

**Défaut.** Seule la page 404 respectait le réglage système « réduire les animations » (`prefers-reduced-motion`).
Partout ailleurs, les animations continuaient :
- l'image de l'accueil flottait en boucle sans fin (`animate-float`, 6 s) ; un mouvement automatique de plus de 5 s
  doit pouvoir être arrêté (WCAG 2.2.2) ;
- les rebonds et pulsations (« En train d'écrire », nouvelles notifications, attente d'inscription), les entrées et
  sorties de fenêtres et les transitions ;
- les 8 défilements programmés (`scrollIntoView({ behavior: 'smooth' })` vers le premier champ en erreur des
  inscriptions, et le fil de messagerie), qui ignorent le réglage CSS. Les personnes sensibles au mouvement
  (troubles vestibulaires) n'avaient aucun moyen de les éviter.

**Correction.**
- `index.css` : sous `prefers-reduced-motion: reduce`, animations et transitions deviennent instantanées (0,01 ms,
  une seule itération) et le défilement CSS n'est plus fluide.
  - Les indicateurs de chargement (`animate-spin`) continuent de tourner : ils signalent une opération en cours.
  - La durée quasi nulle, plutôt que `none`, garde les événements de fin d'animation dont dépendent les fenêtres Radix.
- `lib/motion.ts` : `scrollBehavior()` renvoie `auto` si les animations sont réduites, sinon `smooth`. Il est utilisé
  par les 8 défilements programmés.
- Sans le réglage, aucun changement visuel.

**Contrôles** (08/12/2026, Node 22).
- `lib/motion.test.ts` : 4 tests.
  - Comportement de défilement selon le réglage, et en l'absence de `matchMedia`.
  - Balayage des sources : aucun `behavior: 'smooth'` en dur.
  - Règle CSS, avec l'exception des indicateurs de chargement.
  - Les deux tests sur les sources et la feuille de style échouent sur le code antérieur.
- Preview Chromium, réglage émulé (`reducedMotion`) :
  - avec `reduce` : image de l'accueil à une itération de 0,01 ms, indicateur de chargement en rotation continue,
    menu Radix qui s'ouvre et se ferme par Échap ;
  - avec `no-preference` : image flottante inchangée (6 s en boucle).

## 35. Zones de chargement annoncées — 8 décembre 2026

**Défaut.** L'application ne comptait que 4 zones `role="status"` / `aria-live`. Les chargements n'étaient donc pas
signalés aux lecteurs d'écran (WCAG 4.1.3, messages d'état) :
- les 42 écrans de chargement des onglets des quatre espaces et de la carte de suivi (`<Suspense fallback>`) ;
  30 d'entre eux n'affichaient qu'une icône tournante, sans texte ;
- le squelette de page affiché entre deux routes : des barres grises, sans texte ni rôle.
Une personne aveugle n'entendait rien entre l'activation d'un onglet et l'arrivée de son contenu.

**Correction.**
- `components/LoadingState.tsx` : zone `role="status"` avec icône décorative (`aria-hidden`) et texte.
  - Le texte est visible quand l'écran en affichait un (espace patient : « Chargement des rendez-vous... », etc.).
  - Sinon il est réservé aux lecteurs d'écran (« Chargement de la section… », « Chargement de la carte »).
- Les 42 écrans de chargement l'utilisent avec leurs classes d'origine : taille et couleur de l'icône et marges sont
  conservées, et `text-current` garde la couleur héritée quand l'icône n'en précisait pas.
- `PageLoadingSkeleton` (`App.tsx`) : `role="status"`, texte « Chargement de la page… » réservé aux lecteurs d'écran,
  barres `aria-hidden`.
- Aucun changement visuel.

**Hors lot.** Environ 58 indicateurs placés dans les listes, fenêtres et écrans de paiement sont inchangés et feront
l'objet d'un lot distinct. Les 55 indicateurs placés dans des boutons n'ont pas besoin de changer : le libellé du
bouton change déjà (« Création... »).

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/LoadingState.test.tsx` : 4 tests, tous en échec sur le code antérieur.
  - Rôle, texte et icône masquée.
  - Texte réservé aux lecteurs d'écran.
  - Balayage : aucun `Suspense` avec icône tournante sans zone `status`.
  - Squelette de page.
- Preview Chromium, chargement du module « Services » retardé de 2,5 s : l'arbre d'accessibilité expose
  `status: Chargement de la page…`, remplacé ensuite par la page. Avant la correction, il n'exposait rien.
- L'annonce effective d'une zone insérée avec son texte varie selon les lecteurs d'écran. Aucun essai n'a été fait
  avec NVDA, VoiceOver ou TalkBack.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 247 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 36. Actions accessibles au clavier — 8 décembre 2026

**Défaut.** Plusieurs actions ne se déclenchaient qu'à la souris (WCAG 2.1.1, 4.1.2) : un `onClick` posé sur un
`<div>`, une ligne de tableau ou une image, sans rôle, sans `tabIndex` ni touche associée.
- **Rapport de consultation** (praticien) : la fenêtre « Sélectionner une consultation » listait les consultations
  terminées dans des `<div>` cliquables. Au clavier, aucune n'était atteignable : impossible de créer un rapport.
- **Utilisateurs** (administration, onglet Tableau de bord) : la fiche d'un patient ou d'un praticien ne s'ouvrait
  qu'en cliquant sur sa ligne.
- **Messagerie** : une image jointe s'ouvrait par `window.open` au clic, sans lien ni focus possible.
- **Testeur de paiements sandbox** (administration) : les paiements en attente se choisissaient au clic seulement.
  La saisie manuelle de l'identifiant restait possible.
- **Espace patient** : les 11 cartes de navigation (≥ 1024 px) portaient `role="button"` mais ne réagissaient qu'à
  Entrée, pas à Espace.
- **Dépôt de fichier** (inscription praticien, documents) : le champ fichier, masqué (`sr-only`), recevait le focus
  sans aucun indicateur visible (WCAG 2.4.7).
- **Coordonnées de paiement** (praticien) : les boutons de copie du numéro et du compte n'avaient pas de nom. Le
  contrôle du §26 les laissait passer, car l'icône était conditionnelle (`{copié ? <Check /> : <Copy />}`).

**Correction.**
- `lib/pressable.ts` reprend le modèle des notifications cliquables (`NotificationsSection`) :
  - `pressableProps(action, { disabled, pressed })` donne `role="button"`, `tabIndex=0` et l'activation par Entrée
    et Espace. Une touche saisie dans un élément intérieur n'active pas la zone ;
  - `disabled` ajoute `aria-disabled` et neutralise l'action ;
  - `pressed` indique l'élément sélectionné ;
  - `PRESSABLE_FOCUS` reprend l'anneau de focus des boutons.
- Appliqué à la sélection de consultation, au testeur sandbox, aux cartes de l'espace patient et à la liste des
  consultations de `CareNotesSection`. Ce dernier composant n'est actuellement monté dans aucune page.
  - La consultation qui a déjà un rapport reste focalisable et est annoncée comme indisponible.
  - `AppointmentItem` est sorti du rendu du dialogue : recréé à chaque rendu, il aurait perdu le focus clavier.
- Tableaux d'administration : le nom devient un bouton dont le clic remonte à la ligne. Le rôle du tableau est
  conservé, et le focus revient au nom à la fermeture de la fiche (§30).
- Messagerie : l'image jointe est un lien `target="_blank" rel="noopener noreferrer"`, nommé par le texte
  alternatif. Il remplace le `window.open`, qui laissait à la page ouverte l'accès à `window.opener`.
- Dépôt de fichier : la zone affiche l'anneau de focus quand son champ est focalisé au clavier
  (`has-[:focus-visible]`). Safari prend en charge `:has` depuis la version 15.4.
- Boutons de copie : nommés « Copier le numéro (MTN Mobile Money) », puis « Copié ». Icônes en `aria-hidden`.
- Non modifiés :
  - les lignes qui contiennent déjà un bouton nommé dont le clic remonte (notes de soin, rapports de
    consultation) ;
  - les cartes de l'accueil, qui contiennent leur bouton ;
  - les cartes de moyen de paiement du praticien : elles contiennent les boutons de copie, et la liste
    « Moyen de paiement » propose le même choix au clavier.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/KeyboardActions.test.tsx` : 7 tests.
  - `pressableProps` : focus, Entrée, Espace, saisie intérieure sans effet, état désactivé.
  - Fenêtre de sélection : la consultation est choisie par Entrée ; celle qui a déjà un rapport est
    `aria-disabled` et sans effet.
  - Analyse syntaxique (TypeScript) de tous les sources : aucun clic sur un élément non interactif sans rôle ou sans
    commande intérieure.
  - Cartes patient et zone de dépôt.
- `AccessibleNames.test.tsx` : le contrôle des boutons réduits à une icône reconnaît les icônes conditionnelles.
- Sur le code antérieur, 5 tests échouent et relèvent les 8 emplacements corrigés.
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux :
  - praticien : Tab atteint la consultation (anneau visible), et Entrée ouvre « Créer un Rapport de
    Consultation » ;
  - administrateur : Entrée sur le nom ouvre « Détails du patient », et Échap rend le focus au nom ;
  - patient : Espace sur « Accéder aux séances de groupe » ouvre `?tab=group-sessions`, sans défilement de la page.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 253 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  L'image jointe de la messagerie n'a pas été vérifiée en navigateur, faute de message avec image dans les données
  locales.

## 37. Indicateurs de chargement des listes, fenêtres, champs et paiements — 8 décembre 2026

**Défaut.** Le §35 a traité les écrans de chargement des onglets. Il restait 45 indicateurs tournants, hors boutons,
qui n'étaient pas annoncés aux lecteurs d'écran (WCAG 4.1.3) :
- 34 blocs « icône + texte », ou icône seule, dans des listes et des fenêtres : consultations à rapporter,
  documents, conversations, historique des tentatives de paiement, recherche d'adresse, disponibilités, attente de
  redirection FedaPay ;
- les écrans de chargement complets de l'administration, de l'espace coach, de la recherche de coachs et du lien de
  réinitialisation du mot de passe ;
- 8 indicateurs dont l'icône était le seul signal, sans texte. Les plus marquants : l'enregistrement d'une préférence
  de notification (4 interrupteurs), la vérification du numéro à l'inscription praticien, la carte de recherche et
  l'espace administrateur ;
- 4 icônes isolées dans l'Académie. Deux d'entre elles portaient un `aria-label` sur le SVG, sans rôle : il n'est
  pas annoncé de façon fiable.

**Correction.** Aucun changement visuel :
- le conteneur reçoit `role="status"`, l'icône `aria-hidden="true"` ;
- quand le bloc n'affichait pas de texte, un texte réservé aux lecteurs d'écran est ajouté (par exemple
  « Enregistrement de la préférence… », « Chargement de la carte… ») ;
- les icônes isolées de l'Académie utilisent `LoadingState` (§35), avec un texte réservé aux lecteurs d'écran ;
- attente FedaPay (`PaymentDialog`) : seul le titre « Redirection vers FedaPay » est annoncé. Le compteur
  « Vérification n / N », mis à jour à chaque interrogation, reste hors de la zone, ce qui évite une annonce toutes
  les quelques secondes ;
- retour de paiement (`PaymentCallback`) : la description sous le titre est la zone annoncée ;
- la localisation en cours du formulaire de rendez-vous est déjà dans une `Alert` (`role="alert"`) : seule l'icône
  est masquée.

Les icônes d'état accompagnées de leur libellé restent décoratives, sans zone annoncée : tentative « en attente »
dans l'historique, icône du champ d'adresse. Les indicateurs placés dans des boutons ne changent pas : le libellé
du bouton change déjà. La logique de paiement n'est pas modifiée.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/LoadingState.test.tsx` : 2 tests de plus.
  - Analyse syntaxique (TypeScript) de tous les sources : chaque indicateur hors bouton est `aria-hidden` et placé
    dans une zone annoncée (`role="status"`, `Alert`, `LoadingState`).
  - Rendu de la fenêtre de sélection de consultation et de l'historique des tentatives en cours de chargement : la
    zone `status` porte le texte attendu.
  - Sur le code antérieur, les 2 tests échouent et relèvent les 45 emplacements.
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux, réponses retardées :
  - tableau de bord praticien : l'arbre d'accessibilité expose `status: Chargement...` ;
  - préférence de notification patient : « Enregistrement de la préférence… » est annoncé, icône masquée.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 262 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Aucun essai avec un vrai lecteur d'écran (NVDA, VoiceOver, TalkBack).

## 38. Lien d'évitement et focus masqué par l'en-tête fixe — 8 décembre 2026

**Défaut.**
- **Pas de lien d'évitement** (WCAG 2.4.1). Le premier arrêt de tabulation était le logo. Sur chaque page, il
  fallait traverser toute la navigation (logo, liens, recherche, urgence, connexion) avant d'atteindre le
  contenu.
- **Focus caché sous l'en-tête** (WCAG 2.4.11, WCAG 2.2 AA). L'en-tête est fixe (69 px) et aucune réserve
  n'était prévue au défilement. En tabulant, surtout en arrière, le navigateur amenait l'élément focalisé en
  haut de la fenêtre, sous l'en-tête.
  - Mesure dans Chromium (Tab puis Maj+Tab, 6 pages publiques, 390 et 1280 px) : **39 arrêts réellement
    recouverts**, l'en-tête étant l'élément présent au point focalisé.
  - Exemples : champs de l'inscription praticien, « Catégorie » et la recherche de praticiens, téléphone et
    e-mail du contact, « Ma position ».
  - Le défilement vers le premier champ en erreur des inscriptions (§34) visait lui aussi le haut de la fenêtre.

**Correction.**
- `Header` : lien « Aller au contenu principal », premier arrêt de tabulation, visible seulement au focus.
  - `lib/skip-link.ts` cherche le `<main>` unique de la page (§28), le rend focalisable par script
    (`tabindex="-1"`, hors de l'ordre de tabulation) et y place le focus.
  - La tabulation suivante part du contenu.
- `hooks/useElementHeightVar.ts` publie la hauteur réelle de l'en-tête dans `--app-header-height`, mise à jour
  au redimensionnement (retour à la ligne, menu déplié, zone sûre iOS). Le bandeau PWA suivait déjà ce modèle
  (`--pwa-banner-height`).
- `index.css` : `scroll-padding-top` et `scroll-padding-bottom` réservent ces hauteurs, plus 8 px de marge, à
  tout défilement provoqué par le focus, une ancre ou `scrollIntoView`. Valeur de repli : 4,5 rem.
- La cible focalisée par script n'affiche pas de contour autour de toute la page.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/SkipLink.test.tsx` : 3 tests.
  - Tab, puis Entrée sur le lien : focus sur `main` (`tabindex="-1"`), puis Tab vers la première action du
    contenu.
  - Variable de hauteur publiée, puis retirée au démontage.
  - Règles `scroll-padding` présentes.
  - Sur le code antérieur, 2 tests échouent ; le troisième porte sur le nouveau hook.
- Preview Chromium, même mesure qu'avant correction : **0 arrêt recouvert** (39 avant). Premier arrêt « Aller
  au contenu principal » sur toutes les pages munies de l'en-tête. Entrée met le focus sur `MAIN`, et Tab
  atteint « Commencer maintenant ». `--app-header-height` vaut 69 px.
- Capture à 320 px : le lien focalisé est lisible et passe au-dessus du logo, seulement pendant le focus.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 269 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  `scroll-padding` est pris en charge par Safari depuis la version 14.1. Le comportement de la tabulation dans
  Safari sur iPhone, avec clavier physique, n'a pas été vérifié sur appareil.

## 39. Déconnexion pour inactivité commune aux onglets — 8 décembre 2026

**Constat.** `useIdleTimeout` (monté par `ProtectedRoute`) déconnectait après 15 minutes sans activité **dans
l'onglet**. Or la session est partagée par tous les onglets (`localStorage`, `lib/api/session.ts`) :
- un onglet DomiCares laissé ouvert appelait `auth.signOut()` au bout de 15 minutes et déconnectait aussi l'onglet
  où l'utilisateur travaillait, avec perte de la saisie en cours (formulaire de rendez-vous, rapport, message) ;
- l'avertissement s'affichait seulement dans l'onglet oublié, 10 secondes, sans moyen de prolonger la session
  (WCAG 2.2.1, réglage du délai).

**Correction.**
- `lib/idle-activity.ts` : chaque onglet publie l'heure de sa dernière activité dans `domicares.last-activity`
  (au plus une écriture toutes les 5 s pour `mousemove` et `scroll`) ; `lastActivity()` retient la plus récente,
  tous onglets confondus.
- `hooks/useIdleTimeout.tsx` : un seul minuteur, recalculé depuis cette valeur. L'événement `storage` le
  recalcule dans les autres onglets ; un avertissement affiché disparaît dès qu'un onglet redevient actif.
- L'avertissement reste affiché jusqu'à l'échéance (60 s) et propose « Rester connecté », qui prolonge la session
  de tous les onglets.
- Inchangés : délais (15 min, avertissement 1 min avant), nettoyage à la déconnexion (cache, `user_type`,
  `practitioner_id`), message « Session expirée », retour à l'accueil, valeur renvoyée `{ showWarning, resetTimer }`.
- Stockage indisponible : l'onglet ne compte que sa propre activité, comme avant.

À l'échéance, chaque onglet ouvert appelle `/auth/logout` ; le second appel porte sur une session déjà fermée,
comme auparavant lorsque plusieurs onglets expiraient.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/IdleTimeout.test.tsx` : 5 tests (horloge simulée).
  - Activité dans un autre onglet : pas de déconnexion à 15 min, déconnexion 15 min après la dernière activité.
  - Sans activité : avertissement d'une minute avec « Rester connecté » à 14 min, déconnexion à 15 min.
  - « Rester connecté » publie l'activité et retire l'avertissement.
  - L'avertissement disparaît quand un autre onglet redevient actif.
  - Écriture partagée limitée à une toutes les 5 s, sans perdre l'activité locale.
  - Sur le code antérieur, les 5 tests échouent.
- `KeyboardActions.test.tsx` : `ToastAction` (bouton Radix) ajouté aux commandes clavier reconnues.
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux, deux onglets du même patient, horloge simulée :
  - ancien code : l'onglet inactif déconnecte les deux onglets alors que l'utilisateur travaille dans l'autre ;
  - nouveau code : aucune déconnexion après 20 min d'activité dans le second onglet ; avertissement dans les deux
    onglets après 14 min sans activité ; « Rester connecté » dans l'un retire l'avertissement des deux ;
    déconnexion des deux onglets 15 min après la dernière activité.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 273 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Non vérifié : Safari iOS sur appareil (onglets suspendus en arrière-plan, minuteurs ralentis).

## 40. Boutons d'icône des listes nommés d'après leur ligne — 8 décembre 2026

**Constat.** Dans les listes, les boutons réduits à une icône portaient le même nom sur chaque ligne :
« Supprimer le contact », « Modifier l'adresse », « Supprimer ce créneau », « Voir la note de soin », « Voir les
détails »… Un lecteur d'écran qui liste les boutons ou parcourt la page au clavier annonce la même phrase sans dire
de quel élément il s'agit (WCAG 2.4.6 et 2.4.9). Le risque est concret pour les suppressions : contact d'urgence,
adresse, créneau, exception, tarif, notification, évaluation de triage, tentative OTP, question de FAQ.

**Correction.** Pour 31 boutons de 18 écrans, le nom accessible (`aria-label`) commence par le libellé existant
et précise l'élément visible sur la ligne. Exemples :
- « Supprimer le contact Awa Mère » ; « Modifier l'adresse Maison » ;
- « Supprimer le créneau du Lundi de 08:00 à 12:00 » ; « Supprimer l'exception du mardi 5 janvier 2027 » ;
- « Voir la note de soin de <praticien> du <date> » ; « Voir le rapport de <patient> du <date> » ;
- « Voir Pièce d'identité », « Télécharger Pièce d'identité », « Remplacer Pièce d'identité » ;
- administration : version de consentement, lot de virements, rapport de rapprochement, recherche, question de FAQ,
  événement webhook, paiement FedaPay, tentative OTP.

Le `title` affiché au survol ne change pas. Les boutons à texte (« Approuver », « Payer maintenant ») restent
inchangés : ils sont placés dans une carte ou une ligne titrée.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/AccessibleNames.test.tsx` : 1 test de plus.
  - Analyse syntaxique (TypeScript) de tous les sources : dans un `.map`, un bouton ou lien sans texte ne peut pas
    avoir un `aria-label` ou un `title` constant. Avec `asChild`, c'est le lien enfant qui est contrôlé.
  - Sur le code antérieur, le test relève 28 boutons (dont 2 trouvés par la règle : copie de l'identifiant de
    transaction, remplacement d'un document).
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux. Contacts, adresses, créneaux et exceptions ont été ajoutés
  à la base de recette locale pour l'essai. Un nom distinct par ligne :
  - patient : profil, 12 boutons sur 2 contacts et 2 adresses ; notifications, 4 boutons ;
  - praticien : disponibilités, 5 boutons (créneaux, exceptions) ; documents, 4 boutons.
  - Les rapports de consultation et les écrans d'administration n'avaient pas de données dans cette base : ils sont
    couverts seulement par la règle statique et la vérification de types.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 269 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Aucun essai avec un vrai lecteur d'écran.

## 41. Contraste du texte blanc sur les fonds en dégradé — 8 décembre 2026

**Constat.** Le §27 avait relevé `--primary` à 4,5:1, mais pas les fonds en dégradé qui portent du texte blanc. Mesure
dans Chromium (pire arrêt du dégradé, pages publiques et espaces connectés) : 7 textes sous le seuil WCAG 1.4.3.
- `.gradient-primary` (bleu → `--primary-light`, 45 %) : 3,23:1. Concerne les boutons « Je suis patient » et
  « Rechercher un praticien » de l'accueil (variante `medical`) et le bandeau d'appel des Services.
- `.gradient-hero` (bleu → vert menthe `--secondary`, 74 %) : 1,4:1. Concerne le bloc « Prêt à commencer ? » de
  l'accueil : titre, texte et bouton « En savoir plus ».
- Survol du bouton `patient` (`hover:bg-primary-light`, texte blanc) : 3,2:1.

**Correction.** La méthode est celle du §27 : mêmes teintes, luminosité réduite.
- `--primary-light` : 45 % → 36 % (4,79:1).
- Nouveaux jetons `--primary-deep` (205 92 % 24 %) et `--secondary-deep` (156 73 % 26 %, 5,9:1).
- `.gradient-primary` va du bleu primaire vers le bleu profond ; `.gradient-hero` va du bleu primaire vers le vert
  profond. Le texte blanc à 90 % reste au-dessus de 4,5:1 sur chaque arrêt.
- Services, bouton « Je suis praticien » : voile `bg-black/10` au lieu de `bg-white/10`. Avec le voile blanc, le texte
  blanc tombait à 4,4:1, et à 3,7:1 au survol.

Les pastilles d'icônes en dégradé (connexion, contact) sont décoratives et non concernées. Le thème sombre n'est pas
activé dans l'application ; ses jetons ne changent pas.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/AccessibleNames.test.tsx` : 1 test de plus. Les arrêts de `.gradient-primary` et
  `.gradient-hero` sont lus dans `index.css` ; le blanc et le blanc à 90 % doivent atteindre 4,5:1 sur chacun, et le
  blanc sur `--primary-light` aussi. Sur l'ancien CSS, le test échoue : « blanc sur primary-light : 3,22 ».
- Preview Chromium à 1280 px : mesure de tous les textes sur fond en dégradé de 9 pages publiques et des espaces
  patient, praticien et administrateur. Avant : 7 textes sous le seuil. Après : aucun. Le seul signalement restant
  est un faux positif : le titre « à domicile » est lui-même dessiné avec le dégradé (`bg-clip-text`), sur fond blanc.
- Captures à 390 et 1280 px du bloc « Prêt à commencer ? » et du bandeau des Services : rendu cohérent, texte lisible.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 269 tests ok, `npm run lint` ok, `npm run build` ok,

## 42. Boutons à texte répétés dans les listes nommés d'après leur ligne — 8 décembre 2026

**Constat.** Suite du §40, pour les boutons à texte. Dans les listes, un même libellé revenait à chaque ligne :
« Voir », « Gérer », « Approuver », « Refuser », « Payer maintenant », « Annuler », « Reçu », « Demander un
rendez-vous »… Un lecteur d'écran qui parcourt les boutons, ou une liste de commandes vocales, ne dit pas quel
rendez-vous, quel praticien ou quel ticket est visé (WCAG 2.4.6 et 2.4.9). C'est risqué pour les actions qui engagent :
payer, annuler, rembourser, approuver ou refuser un dossier KYC.

**Correction.** 36 boutons ou liens de 17 écrans reçoivent un `aria-label` qui **commence par le texte visible**
(WCAG 2.5.3, commande vocale) puis nomme l'élément. Exemples :
- patient : « Payer maintenant le rendez-vous avec Docteur Gamma du 06/12/2026 », « Annuler le rendez-vous avec… »,
  « Reçu du paiement du … », « Fermer le ticket « … » » ;
- recherche : « Demander un rendez-vous à Docteur Gamma », « Connectez-vous pour contacter Docteur Gamma » ;
- praticien : « S'inscrire à Hygiène », « Confirmer l'inscription à Hygiène », « Télécharger le rapport en PDF du … » ;
- administration : KYC (« Approuver… », « Refuser… », « Historique de… »), litiges, remboursements, lots de
  virements, rapprochement, tickets, numéros bloqués, administrateurs.

Le texte affiché ne change pas. Le bouton « Voir » des documents praticien reçoit la même ligne que dans le §40 : les
deux branches se fusionnent sans conflit.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/RepeatedActionNames.test.tsx` (nouveau), analyse syntaxique (TypeScript) de tous les sources.
  - Dans un `.map`, un bouton ou lien à texte constant doit porter un `aria-label` calculé, et ce nom doit commencer
    par le texte visible.
  - Sur le code antérieur, la règle relève 36 boutons. Trois d'entre eux avaient échappé au premier recensement.
- `AcademySection.test.tsx` : le bouton est cherché sous son nouveau nom, « Confirmer l'inscription à Hygiène ».
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux. Un nom distinct par ligne :
  - patient, rendez-vous à payer : 16 boutons ;
  - recherche de praticiens (visiteur) : 4 boutons ;
  - administrateur : KYC, 2 boutons ; gestion des administrateurs, 2 boutons.
  - Les paiements, tickets, litiges et remboursements n'avaient pas de données dans cette base : ils sont couverts
    seulement par la règle statique et la vérification de types.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 273 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Aucun essai avec un vrai lecteur d'écran ni une commande vocale.

## 43. Finalité des champs de données personnelles (autocomplete) — 8 décembre 2026

**Constat.** La plupart des formulaires (inscription, connexion, profil, téléphone de paiement) déclaraient déjà leur
jeton `autocomplete`. 23 champs ne le faisaient pas :
- **nom et e-mail du payeur** dans les écrans FedaPay (`FedaPayWidget`, `PaymentDialog`, paiement de séance de groupe)
  et téléphone des deux écrans de séance de groupe. Le téléphone du paiement simple avait `tel`, pas le nom ni
  l'e-mail : le navigateur ne pouvait pas les proposer, et WCAG 1.3.5 n'était pas respecté ;
- téléphone de versement du praticien ; ville et code postal des adresses de l'utilisateur ;
- champs qui concernent **une autre personne** (contact d'urgence, médecin traitant, nouvel administrateur). Leurs
  identifiants (`name`, `phone`, `email`) incitaient le navigateur à y insérer le nom ou le numéro de l'utilisateur.

**Correction.** Seuls des attributs sont ajoutés ; le comportement des formulaires et des paiements ne change pas.
- Données de l'utilisateur : `name`, `email`, `tel`, `address-level2` (ville), `postal-code`.
- Données d'un tiers : `autoComplete="off"`.
- Le champ d'adresse avec suggestions (`AddressSearchInput`) garde son fonctionnement de liste de suggestions.
- `PhoneInput` transmettait déjà l'attribut au champ : vérifié par un test.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/AutocompleteFields.test.tsx` (nouveau), 3 tests.
  - Analyse syntaxique (TypeScript) : tout champ e-mail, téléphone ou mot de passe, ou dont l'identifiant évoque un nom,
    une adresse ou un numéro, déclare `autocomplete`. 37 champs sont contrôlés.
  - Jetons attendus pour le payeur, l'adresse et le contact d'urgence.
  - `PhoneInput` rend `autocomplete="tel"`.
  - Sur le code antérieur, 2 tests échouent et la règle relève les 23 champs.
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux :
  - fenêtre « Payer maintenant » d'un rendez-vous : `payerName=name`, `payerEmail=email`, `phone=tel` ;
  - nouveau contact d'urgence : `name=off`, `phone=off` ;
  - nouvelle adresse : `city=address-level2`, `postal_code=postal-code`.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 274 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
  Le remplissage automatique de Safari iOS n'a pas été essayé sur appareil.

## 44. File KYC : une seule fenêtre de décision par clic — 8 décembre 2026

**Constat.** Dans la file KYC de l'administration (`KYCQueue`), les trois fenêtres de décision (« Approuver »,
« Incomplet », « Refuser ») sont déclarées dans chaque ligne. Leur ouverture dépendait d'un état partagé
(`approveDialogOpen`…). Un clic sur la décision d'un dossier ouvrait donc la fenêtre **de toutes les lignes** :
- avec N dossiers en attente, N fenêtres modales identiques empilées, N voiles ;
- N champs de commentaire avec le même `id` (`#approve-comment`…), donc des étiquettes ambiguës ;
- N pièges de focus : un lecteur d'écran annonçait plusieurs boîtes de dialogue.

Le dossier visé restait le bon (`selectedPractitioner`), mais l'écran ne correspondait pas à l'action.

**Correction.** Dans le module propriétaire, chaque fenêtre ne s'ouvre que pour la ligne du dossier sélectionné
(`open={approveDialogOpen && selectedPractitioner?.id === practitioner.id}`, de même pour « Incomplet » et
« Refuser »). Ne changent pas : l'état, le contenu des fenêtres, l'appel `POST /admin/kyc/:id/decision` et le
contrôle `expectedCurrentStatus`.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/KYCQueueDialogs.test.tsx` (nouveau), 4 tests, file de 3 dossiers et API simulée :
  - « Approuver », « Incomplet » et « Refuser » sur le 2ᵉ dossier : une seule fenêtre, au nom de ce dossier, un seul
    champ de commentaire ; Échap la ferme ;
  - la validation du 3ᵉ dossier envoie une seule décision, pour ce dossier, avec `expectedCurrentStatus`.
  - Sur le code antérieur, les 3 tests d'ouverture échouent.
- Preview Chromium à 1280 px, API et PostgreSQL 16 locaux. Deux praticiens ont été passés temporairement en
  `pending` dans la base de recette locale, puis remis à leur état d'origine.
  - Avant : « Approuver » ouvre 2 fenêtres, 2 voiles, 2 `#approve-comment`.
  - Après : 1 fenêtre, 1 voile, 1 champ ; Échap ferme.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 280 tests ok, `npm run lint` ok, `npm run build` ok,

## 45. Remboursements et tickets de support : une saisie propre à chaque ligne — 8 décembre 2026

**Constat.** Le §44 a conduit à vérifier les autres fenêtres déclarées dans des listes d'administration. Le motif du
§44 (une ouverture partagée entre les lignes) ne se retrouve nulle part ailleurs. Deux fenêtres gardent toutefois un
état partagé entre les lignes.
- *Remboursements* (`RefundsSection`, parcours financier) :
  - la fenêtre ne réinitialisait que le montant ; le motif, le canal et la référence d'un paiement abandonné
    restaient préremplis à l'ouverture d'un autre paiement. Un remboursement « Déjà effectué » pouvait ainsi être
    enregistré sur un paiement avec la référence FedaPay d'un autre ;
  - après un remboursement partiel réussi, la fenêtre restait ouverte et vide (le paiement reste dans la liste) ;
  - les libellés « Montant Maximum », « Raison » et « Référence FedaPay » n'étaient pas reliés à leur champ (nom
    accessible tiré du texte indicatif), et la fenêtre ne disait pas quel paiement elle traitait.
- *Support* (`SupportSection`) : après « Mettre à jour », la fenêtre restait ouverte avec la réponse effacée.

**Correction.**
- Les deux fenêtres sont contrôlées par la ligne choisie (`open={selected?.id === ligne.id}`).
  - Une ouverture remplit le formulaire depuis cette ligne : montant du paiement, motif vide, canal FedaPay, référence
    vide ; pour un ticket, son statut et sa réponse.
  - Une mise à jour réussie ferme la fenêtre ; une fermeture est ignorée pendant l'envoi.
  - En cas d'erreur, la fenêtre reste ouverte avec la saisie.
- Remboursement :
  - libellés reliés (`refund-amount`, `refund-reason`, `refund-provider-reference`) ;
  - description « patient, montant » dans la fenêtre.
- Ne changent pas : l'appel `POST /admin/finance/refunds` et son contenu, `PATCH /admin/support/tickets/:id`, les
  contrôles de montant et de référence. Les montants et droits restent décidés par l'API.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/AdminRowDialogs.test.tsx` (nouveau), 3 tests, API simulée :
  - remboursement : un motif saisi pour un paiement puis abandonné n'apparaît pas dans la fenêtre d'un autre paiement,
    dont le montant est repris ;
  - remboursement : une seule requête, pour le paiement choisi, puis la fenêtre se ferme ;
  - support : la mise à jour porte sur le ticket choisi, puis la fenêtre se ferme.
  - Sur le code antérieur, les 3 tests échouent. Pour isoler l'état partagé des libellés manquants, ils ont aussi été
    rejoués sur le code antérieur avec les seuls libellés ajoutés : le motif d'Awa réapparaît pour Ines, et la fenêtre
    reste ouverte.
- Preview Chromium à 1280 px, API (`FEDAPAY_PROVIDER=fake`) et PostgreSQL 16 locaux. Deux paiements et deux tickets
  de test ont été créés temporairement dans la base de recette locale, puis supprimés. Aucun remboursement n'a été
  soumis dans le navigateur, pour ne pas créer d'écritures comptables ; l'envoi est couvert par le test ci-dessus.
  - Avant : le 2ᵉ paiement s'ouvre avec le motif « Motif saisi pour le premier paiement » ; la fenêtre du ticket reste
    ouverte, réponse vide.
  - Après : motif vide, montant 8000 ; plus aucune fenêtre ouverte après « Mettre à jour ».
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 294 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 46. Coach : « Modifier la séance » repart des valeurs enregistrées — 8 décembre 2026

**Constat.** Suite de la revue des fenêtres d'édition (§45). Dans l'espace coach, `EditGroupSessionDialog` remplissait
son formulaire dans un effet qui ne dépendait que de l'objet `session`. Deux conséquences :
- *Saisie abandonnée reprise.* Le coach modifie une séance, clique sur « Annuler », puis rouvre la même séance : l'objet
  n'a pas changé, le formulaire n'est pas rechargé et affiche les modifications abandonnées comme si elles étaient
  enregistrées. Un « Modifier la séance » les enregistrait alors sans que le coach les ait voulues.
- *Saisie en cours effacée.* Tout rechargement de la liste des séances pendant la saisie (reconnexion réseau sur des
  données de plus de 5 minutes, invalidation `['group-sessions']`) fournit un nouvel objet pour la même séance et
  remplace la saisie par les valeurs enregistrées.

Le formulaire de tarifs du praticien (`PractitionerRatesSection`) et la FAQ du support se réinitialisent déjà à chaque
ouverture ; non modifiés.

**Correction.** Le formulaire est rempli une fois par ouverture, depuis la séance enregistrée. La séance chargée est
mémorisée tant que la fenêtre est ouverte, et oubliée à sa fermeture. Ne changent pas : la validation, l'appel
`PATCH /group-sessions/:id` et l'invalidation après succès.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/EditGroupSessionDialog.test.tsx` (nouveau), 2 tests :
  - une modification annulée n'est pas reprise à la réouverture de la même séance (avant : « Nom abandonné ») ;
  - un rechargement de la liste pendant la saisie la conserve (avant : saisie remplacée par « Yoga matinal »).
  - Sur le code antérieur, les 2 tests échouent.
- Preview Chromium à 1280 px, compte coach de recette, API et PostgreSQL 16 locaux. Une séance de test a été créée
  temporairement dans la base de recette locale, puis supprimée.
  - Avant : la réouverture après « Annuler » affiche « Nom abandonné ».
  - Après : elle affiche le nom enregistré.
  - Le rechargement pendant la saisie n'a pas été reproduit dans le navigateur : il faut une reconnexion réseau sur
    des données de plus de 5 minutes. Il est couvert par le test unitaire.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 296 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 47. Profil du praticien : saisie conservée, « Annuler » effectif, données rechargées — 8 décembre 2026

**Constat.** Suite de la revue des formulaires remplis depuis le serveur (§46). Les formulaires du patient
(profil, adresse, contact d'urgence) sont déjà protégés : remplissage unique, ou fenêtre montée sur une copie figée.
Dans l'onglet profil du praticien, `ProfessionalProfileSection`, `LocationSection` et `DocumentsSection` partagent la
requête `["practitioner", …]`.
- *Saisie effacée.* `ProfessionalProfileSection` (bio, diplômes, langues, communes, n° d'ordre) et `LocationSection`
  réécrivaient leur formulaire à chaque nouvel objet praticien. Un dépôt de document KYC ou de photo pendant l'édition
  invalide cette requête ; les données changées effaçaient la saisie non sauvegardée, et un « Sauvegarder »
  renvoyait ensuite les anciennes valeurs.
- *« Annuler » sans effet* (profil professionnel). L'édition se fermait, mais le texte abandonné restait affiché, puis
  était envoyé au prochain « Modifier » suivi de « Sauvegarder ».
- *Affichage périmé après l'enregistrement.* Ni le profil ni la localisation ne rechargeaient la requête du praticien.
  Le taux de complétion restait ancien ; à la première configuration, la carte affichait encore « non configurée »
  après le message « Localisation mise à jour ».

**Correction.**
- Hors édition, le formulaire suit les données enregistrées. Pendant l'édition, un rechargement ne remplace pas la
  saisie, et « Annuler » rétablit les valeurs enregistrées.
- Après un enregistrement réussi, la requête du praticien est rechargée avant la sortie du mode édition.
- Ne changent pas : les appels `PATCH /practitioners/me` et leur contenu, les contrôles de saisie et le blocage de
  l'édition après validation KYC.

**Contrôles** (08/12/2026, Node 22).
- `components/__tests__/PractitionerProfileForms.test.tsx` (nouveau), 4 tests :
  - profil : un rechargement avec des données changées pendant l'édition conserve la saisie ;
  - profil : « Annuler » rétablit la bio enregistrée ;
  - profil et localisation : l'enregistrement recharge `["practitioner", user_id]`.
  - Sur le code antérieur, les 4 tests échouent.
- Preview Chromium à 1280 px, compte praticien de recette, API et PostgreSQL 16 locaux. Le compte a été passé
  temporairement en KYC `pending` (l'édition est bloquée une fois le dossier validé), puis remis en `approved` ; sa bio
  est restée vide.
  - Scénario : bio saisie, `updated_at` du praticien modifié en base (effet d'un dépôt de document), « Actualiser ».
  - Avant : saisie effacée. Après : saisie conservée, et « Annuler » revient à la bio enregistrée.
  - Avec des données inchangées, le rechargement n'effaçait rien même avant la correction : TanStack Query renvoie
    alors le même objet. Seul un changement réel des données, comme un dépôt de document, déclenchait le défaut.
  - La localisation n'a pas été modifiée dans le navigateur (recherche d'adresse et GPS externes) ; son
    enregistrement est couvert par le test unitaire.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 303 tests ok, `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 48. Notes de soin SOAP : section corrigée et branchée dans le tableau de bord praticien — 9 décembre 2026

**Constat.** `CareNotesSection` (notes SOAP rapides, distinctes des comptes rendus de l'onglet « Rapports ») n'était
importée nulle part : le tableau de bord la déclarait « removed ». L'API `/care-notes` (création, modification, partage
avec notification et message au patient, lecture côté patient) était donc inaccessible au praticien. Relue avant de la
brancher, la section présentait aussi ces défauts :
- *Badge faux.* Chaque consultation affichait « Note complétée » ou « Sans note » selon la note de la consultation
  *sélectionnée* : toutes les lignes changeaient ensemble, et toutes indiquaient « Sans note » à l'ouverture.
- *Partage sans confirmation.* Interrupteur « Partager avec le patient » actif, « Sauvegarder » envoyait
  `sharedWithPatient: true` : l'API notifiait le patient sans passer par la fenêtre « Confirmer le partage ».
- *Saisie effacée.* Le formulaire était réécrit à chaque nouvel objet note (même classe que §46 et §47).
- *Double création possible.* Une seconde sauvegarde avant le rechargement de la note tentait une nouvelle création (409).
- *Requête en conflit.* La section lisait `GET /practitioners/me` sous la clé `['practitioner', user.id]`, déjà utilisée
  par le tableau de bord avec une autre forme de données ; un `console.log` de débogage restait actif.
- *Accessibilité.* Ligne de note cliquable contenant un bouton (rôles imbriqués) ; aide « Quand utiliser les notes
  SOAP ? » non focalisable ; en-tête sans retour à la ligne.

**Correction.**
- Onglet « Notes de soin » (« Notes » sous 640 px), chargé à la demande, après « Rapports » ; `?tab=care-notes` suit
  `useDashboardTab`. La section reçoit `practitionerId` du tableau de bord ; l'API déduit toujours le praticien du jeton.
- Badge calculé pour chaque consultation à partir de la liste `GET /care-notes`, indexée par rendez-vous.
- Consultations proposées : `completed` et `awaiting_confirmation`, les deux statuts terminés acceptés par `createCareNote`.
- Formulaire rempli une fois par consultation choisie ; un rechargement de la note ne remplace plus la saisie.
- Après création ou modification, la note renvoyée remplace le cache de la consultation : la sauvegarde suivante est
  un `PATCH` de la même note.
- Partage : « Sauvegarder » avec l'interrupteur actif ouvre la confirmation ; seul « Oui, partager » appelle
  `POST /care-notes/:id/share`. Une note déjà partagée l'indique et ne propose plus « Partager ». Désactiver
  l'interrupteur puis sauvegarder retire le partage, comme avant.
- Lignes de notes : bouton unique (`pressableProps`), icône décorative ; aide focalisable ; en-têtes et boutons
  renvoyés à la ligne ; `console.log`/`console.error` retirés.
- Ne changent pas : les routes `/care-notes`, leurs contrôles d'appartenance et de statut, la notification au patient,
  le journal de partage, la lecture côté patient.

**Contrôles** (09/12/2026, Node 22).
- `components/__tests__/CareNotesSection.test.tsx` (nouveau), 4 tests :
  - chaque consultation affiche l'état de sa propre note ;
  - un rechargement de la note avec des données changées conserve la saisie ;
  - « Sauvegarder » avec l'interrupteur actif affiche la confirmation, sans `POST` ni `PATCH` ;
  - une note enregistrée est un bouton unique, ouvert par Entrée.
  - Sur le code antérieur, les 3 premiers échouent. Le quatrième passait déjà : l'ancien bouton imbriqué
    recevait le focus ; le test protège la nouvelle structure.
- Preview Chromium à 1280 et 390 px, compte praticien de recette, API et PostgreSQL 16 locaux.
  - Préparation : un rendez-vous `confirmed` passé temporairement en `completed`, pour avoir une consultation sans note
    à côté de celle qui en a une.
  - Avant (build antérieur) : `?tab=care-notes` retombe sur « RDV » ; la section est absente du bundle.
  - Après : l'onglet s'ouvre. Les badges indiquent « Note complétée » pour l'une et « Sans note » pour l'autre.
  - Création puis seconde sauvegarde immédiate : `POST /care-notes` puis `PATCH /care-notes/:id`, et le badge passe
    à « Note complétée ».
  - Interrupteur actif puis « Sauvegarder » : la confirmation s'affiche, aucune écriture, et « Annuler » ne partage rien.
  - Note enregistrée ouverte par Tab et Entrée ; pas de débordement horizontal à 390 px.
  - Rechargement pendant la saisie : non reproductible dans le navigateur sans mutation, car l'application désactive
    le rechargement au retour sur la fenêtre (`refetchOnWindowFocus: false`). Le test unitaire couvre ce cas.
  - Remise en état : note de test supprimée, sans partage, notification ni message créés ; rendez-vous remis en
    `confirmed` ; `updated_at` de la note existante restauré, déclencheur suspendu le temps de cette mise à jour.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 307 tests ok, `npm run lint` ok, `npm run build` ok,

## 49. Erreurs d'enregistrement : le message de l'API reste celui qu'on lit — 9 décembre 2026

**Constat.** Un seul toast est visible à la fois (`TOAST_LIMIT = 1` dans `hooks/use-toast.ts`). Trois défauts
masquaient le motif d'un refus de l'API, alors qu'il est rédigé pour l'utilisateur, en français, y compris pour une
erreur 500 et une coupure réseau.
- *Message remplacé.* Les hooks de mutation affichent déjà le message de l'API. Plusieurs composants affichaient
  ensuite leur propre toast générique, qui remplaçait le premier :
  - ajout d'un créneau : « Ce créneau chevauche une disponibilité existante » devenait « Impossible d'ajouter le
    créneau. Veuillez réessayer. » La détection locale d'un doublon cherchait `23505` ou `duplicate` dans le texte et
    ne voyait jamais le 409 de l'API ;
  - profil du patient : « Ce numéro de téléphone est déjà utilisé » devenait « Impossible de mettre à jour le profil. » ;
  - dossier médical : même remplacement.
- *Message ignoré.* D'autres écrans appellent l'API sans hook qui affiche l'erreur, et montraient un texte fixe :
  - patient : ajout d'un contact d'urgence ou d'une adresse ;
  - messagerie : fenêtre de contact et conversation ;
  - nouvelle demande de rendez-vous ;
  - praticien : profil professionnel, compte rendu de consultation, suppression d'un créneau ou d'une exception,
    passage en ligne ou hors ligne, photo de profil.
- *Rejets non gérés.* Plusieurs appels `await mutateAsync` n'avaient pas de `catch`. Le hook affichait l'erreur,
  mais la promesse rejetée restait sans gestionnaire :
  - modification d'une adresse ou d'un contact d'urgence ;
  - suppression d'une adresse ou d'un contact ;
  - remise à zéro et suppression des tentatives OTP (administration).

**Correction.**
- Une seule source de message par écran. Là où le hook affiche l'erreur, le composant n'ajoute plus de toast : il
  arrête simplement le parcours. Le message de succès n'est pas affiché, et la fenêtre reste ouverte avec la saisie.
- Ailleurs, la description devient `errorMessage(error, <texte précédent>)`. L'ancien texte ne sert plus que si
  l'erreur n'a pas de message.
- Les appels sans `catch` gèrent le rejet. Les fenêtres de confirmation de suppression se ferment comme avant.
- Ne changent pas : les appels à l'API, les messages de succès, les validations locales et les parcours de paiement.
  Les écrans FedaPay ne sont pas modifiés : leurs messages relèvent des documents 08 et 09.

**Contrôles** (09/12/2026, Node 22).
- `components/__tests__/MutationErrorMessages.test.tsx` (nouveau), 4 tests avec le vrai `Toaster` :
  - un créneau qui chevauche (409) affiche le message de l'API, sans le texte générique, et la fenêtre reste ouverte ;
  - le profil avec un numéro déjà utilisé (409) affiche « Ce numéro de téléphone est déjà utilisé » ;
  - l'ajout d'un contact d'urgence refusé (400) affiche le message de l'API ;
  - l'échec de modification d'un contact garde la fenêtre ouverte, sans rejet non géré.
  - Sur le code antérieur, les 4 tests échouent.
- `ContactDialog.test.tsx` : le mock de `@/lib/api` fournit le vrai `errorMessage`, et l'échec d'envoi vérifie
  désormais que le motif est affiché.
- Preview Chromium à 1280 px, comptes praticien et patiente de recette, API et PostgreSQL 16 locaux. Les deux refus
  n'écrivent rien en base :
  - Créneau du lundi de 09:00 à 17:00, qui chevauche celui de 08:00 à 12:00 : l'API répond 409. Avant, le toast
    affichait « Impossible d'ajouter le créneau. Veuillez réessayer. » ; après, il affiche « Ce créneau chevauche une
    disponibilité existante ».
  - Numéro de la patiente remplacé par celui d'un autre compte de recette : l'API répond 409. Avant, le toast
    affichait « Impossible de mettre à jour le profil. » ; après, « Ce numéro de téléphone est déjà utilisé ».
- Constat hors lot, à traiter ensuite. Un premier essai a saisi le numéro au format local `0198722762` dans le
  profil du patient. L'API l'a accepté (200) et l'a enregistré sous la forme invalide `+0198722762`. Le champ n'a pas
  de contrôle de format, et `PATCH /profile` n'exige que 8 caractères. Le numéro a été remis à sa valeur, mais
  `updated_at` est resté à la date de l'essai, car sa valeur d'origine n'est pas connue.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 307 tests ok (avec les tests du §48, après retrait des 4 tests du §50), `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 50. Composants non branchés supprimés — 9 décembre 2026

**Constat.** Cinq composants front n'étaient importés par aucun écran : ni page, ni composant, ni import à la demande.
Avant de choisir entre les brancher et les supprimer, on a vérifié pour chacun son utilité, les conflits possibles
avec les parcours existants et l'existence d'un écran qui fait déjà le travail :
- `CompleteConsultationForm` (compte rendu et clôture de la consultation en une fois). Fait doublon avec le bouton
  « Terminer » du praticien, suivi de `ConsultationReportFormDialog` dans l'onglet « Rapports ». Ce dernier a les
  mêmes champs, plus le partage au médecin traitant. Le brancher aurait ajouté une seconde façon de clôturer une
  consultation.
- `admin/PaymentsMonitoring`, avec `PaymentMetrics` et `RecentPaymentsTable`, qu'il était seul à utiliser. Fait
  doublon avec l'onglet Finance de l'administration (Paiements, Réconciliation sur la même route
  `/admin/finance/reconciliation`, Flux temps réel). `PaymentMetrics` recalculait aussi les indicateurs dans le
  navigateur à partir de la liste des paiements.
- `AppointmentSummary` (récapitulatif avant paiement). Aucun parcours ne l'utilise : le paiement s'ouvre directement
  dans `FedaPayWidget`. Il calculait la part du praticien dans le navigateur, alors que les montants sont décidés par
  l'API. Il annonçait aussi un blocage du créneau de « 15 minutes » codé en dur, alors que l'API fixe une date
  d'expiration (`payment_expires_at`).
- Les deux derniers composants ne sont pas supprimés dans ce lot :
  - `PaymentDialog` fait doublon avec `FedaPayWidget` et `GroupSessionPaymentWidget`. Il est cité dans le document
    08 (revue FedaPay) et sa suppression fera l'objet d'un lot distinct.
  - `ConsultationConfirmation` est le seul utile : la confirmation de la consultation par le patient n'a aucun écran.
    Il est corrigé puis branché au §51.

**Correction.**
- Suppression de six fichiers :
  - composants : `CompleteConsultationForm.tsx`, `AppointmentSummary.tsx`, `admin/PaymentsMonitoring.tsx`,
    `admin/PaymentMetrics.tsx`, `admin/RecentPaymentsTable.tsx` ;
  - test propre au formulaire : `__tests__/CompleteConsultationForm.test.tsx` (4 tests, voir §18).
- Ne changent pas : l'API, dont la route de compte rendu avec clôture (`completeAppointment`) et la réconciliation,
  ainsi que les parcours de paiement et de clôture en service. Les mentions « ex CompleteConsultationForm » de l'API
  et des hooks sont historiques.

**Contrôles** (09/12/2026, Node 22).
- Recherche dans `src/`, `tests/` et `api/src/` : aucune autre référence que les commentaires historiques.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 303 tests ok (4 tests retirés avec le formulaire),
  `npm run lint` ok, `npm run build` ok, `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé
  localement ; il est couvert par la CI.

## 51. Confirmation de la consultation par le patient — 9 décembre 2026

**Constat.** Quand le praticien termine une consultation (« Terminer »), l'API passe le rendez-vous en
`awaiting_confirmation` et notifie le patient : « Merci de confirmer la consultation… Sans réponse sous 24 h, elle
sera confirmée automatiquement. » Le patient peut alors confirmer (`POST /appointments/:id/confirm`) ou signaler un
problème (`POST /disputes`) ; sinon `auto_confirm_consultations()` confirme après 24 h. Côté front, ce parcours n'avait
aucun écran :
- *Patient.* Le composant prévu, `ConsultationConfirmation`, n'était branché nulle part (§50). La carte affichait le
  statut brut `awaiting_confirmation`, et aucun filtre ne le retenait. Elle proposait aussi « Annuler » sur une
  consultation déjà réalisée, que l'API accepte d'annuler. Résultat : la confirmation était toujours automatique, et
  le patient ne pouvait rien signaler sur sa consultation.
- *Praticien.* La consultation terminée disparaissait de tous les onglets du tableau de bord jusqu'à la confirmation.
  L'onglet « Rapports » ne la proposait pas non plus pour un compte rendu, alors que l'API l'accepte.
- *Textes erronés du composant.* « En confirmant, vous permettez le versement des fonds au praticien. » Or les fonds
  passent de « retenus » à « prêts » après le délai de retenue du paiement (`hold_until`), que le patient confirme ou
  non. Un litige ouvert ne suspend ni la confirmation automatique ni cette libération : c'est une règle de l'API,
  hors de ce lot, à arbitrer selon les documents 08 et 09.

**Correction.**
- *Carte du rendez-vous* (`AppointmentCard`) :
  - libellés « À confirmer » (patient) et « En attente du patient » (praticien), plus « Annulé (non payé) » pour
    `cancelled_unpaid` ;
  - encadré qui rappelle le délai de 24 h ;
  - côté patient, bouton « Confirmer la consultation » et plus de bouton « Annuler » sur ce statut.
- *`ConsultationConfirmation` branché* depuis la carte du patient :
  - la confirmation passe par `useMutateAppointment` (`action: 'confirm'`), qui rafraîchit les listes du patient et
    du praticien ;
  - le signalement crée un litige sur ce rendez-vous ;
  - les textes décrivent les règles réelles : plus de promesse sur le versement, confirmation automatique après 24 h ;
  - la fenêtre ne se ferme pas pendant un envoi, et les boutons longs passent à la ligne.
- *Patient* : filtre « À confirmer » dans l'onglet des rendez-vous.
- *Praticien* :
  - l'onglet « Terminés » inclut les consultations en attente de confirmation ;
  - la sélection d'une consultation pour un compte rendu aussi.
- Ne changent pas : l'API (routes, confirmation automatique, litiges, libération des fonds) et les autres parcours.

**Contrôles** (09/12/2026, Node 22).
- `components/__tests__/ConsultationConfirmation.test.tsx` (nouveau), 4 tests :
  - patient : la carte affiche « À confirmer » et « Confirmer la consultation », sans « Annuler » ;
  - patient : la confirmation appelle `/appointments/rdv-1/confirm` et aucun texte ne parle de versement ;
  - patient : un signalement sans description n'envoie rien, puis le litige est créé avec le bon corps ;
  - praticien : « En attente du patient », sans action de confirmation.
  - Sur le code antérieur, les 4 tests échouent.
- Preview Chromium, comptes praticien (1280 px) et patiente (390 px) de recette, API et PostgreSQL 16 locaux, sur un
  rendez-vous `confirmed` du 6 décembre :
  - Après :
    - le praticien clique « Terminer » (200) et la consultation apparaît dans « Terminés » avec « En attente du
      patient » ;
    - la patiente voit « À confirmer », « Confirmer la consultation » et pas « Annuler », sans débordement à 390 px ;
    - signalement : 201, litige créé sur le rendez-vous ; confirmation : 200, statut `completed`.
  - Avant (build antérieur), même statut : la patiente voit le libellé brut `awaiting_confirmation` et « Annuler »,
    sans bouton de confirmation ; chez le praticien, la consultation n'apparaît dans aucun onglet.
  - Remise en état :
    - rendez-vous restauré à partir de sa copie JSON, ligne identique champ par champ ;
    - suppression du litige, des deux notifications (patiente et administrateur) et des sessions ouvertes par le
      test ;
    - les compteurs de litiges, de notifications et de messages sont revenus à leurs valeurs initiales.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 311 tests ok (avec les tests du §49, après retrait des 4 tests du §50), `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.

## 52. `PaymentDialog` supprimé — 9 décembre 2026

**Constat.** `PaymentDialog` (1 631 lignes) n'est monté par aucun écran (§50). Le paiement d'un rendez-vous passe par
`FedaPayWidget` (tableau de bord patient), celui d'une séance de groupe par `GroupSessionPaymentWidget` et
`RetryGroupSessionPaymentWidget`. Le composant n'était plus importé que par son test et par deux tests de formulaires.
Il était aussi le seul à utiliser `PaymentAttemptsHistory` et le hook `usePaymentAttempts`, et le seul à écrire l'état
de paiement conservé dans le navigateur (`setPersistedPaymentState`).

**Correction.**
- Suppression de quatre fichiers :
  - composants : `PaymentDialog.tsx`, `PaymentAttemptsHistory.tsx` ;
  - hook : `usePaymentAttempts.ts` ;
  - test propre au dialogue : `__tests__/PaymentDialog.test.tsx` (8 tests, voir §18).
- Tests de formulaires (`Autocomplete`, `AutocompleteFields`) et des zones de chargement (`LoadingState`) : les
  attentes propres aux fichiers supprimés sont retirées, les autres sont inchangées.
- Document 08 : une note en tête de revue signale la suppression ; ses références de ligne restent celles du
  18 septembre.
- Ne changent pas :
  - l'API, dont `GET /payments/attempts` et la création de paiement ;
  - les widgets de paiement en service ;
  - `lib/payment-storage.ts`. La lecture de l'état conservé par `PatientDashboard` et `AppointmentsTab` ne trouve
    plus rien à reprendre, puisque plus aucun écran ne l'écrit, comme avant ce lot. Son retrait éventuel relève d'un
    lot distinct. Rebranché au §56.

**Contrôles** (09/12/2026, Node 22).
- Aucun import restant des fichiers supprimés (`grep`).
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 303 tests ok sur la branche (8 tests retirés avec le dialogue) ; 307 sur main après fusion, avec les 4 tests du correctif du prix minimum des séances de groupe fusionné avant,
  `npm run lint` ok, `npm run build` ok, `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé
  localement ; il est couvert par la CI.

## 53. Téléphone saisi au format local : converti ou refusé, plus enregistré invalide — 9 décembre 2026

**Constat.** Le champ « Téléphone » du profil patient (`ProfileSection`) était un champ libre. Un numéro saisi au
format local, comme `0198722761`, partait tel quel. L'API (`normalizeAccountPhone`) ajoutait seulement un `+` :
elle enregistrait `+0198722761`, qui n'est pas un numéro international valide, et répondait 200. Le compte devenait
injoignable par SMS et par la connexion OTP. `0298722761` était enregistré de la même façon (`+0298722761`). Défaut
constaté pendant la vérification du §49.

**Décision.** Le numéro d'un compte suit le format béninois à 10 chiffres (+229 01…), comme à l'inscription et à la
connexion OTP. Une saisie locale non ambiguë reçoit l'indicatif ; toute autre saisie qui ne donne pas un numéro
international valide est refusée, au lieu d'être enregistrée.

**Correction.**
- API :
  - `normalizeAccountPhone` (`auth/phone.util.ts`) ajoute `+229` à une saisie locale béninoise sans indicatif :
    `01` suivi de 8 chiffres, ou l'ancien numéro à 8 chiffres, qui reçoit aussi `01`. Les autres formats sont
    inchangés.
  - `PATCH /profile`, l'inscription praticien et l'envoi d'un code OTP refusent (400) un numéro qui n'est pas au
    format international après normalisation. L'inscription patient et la vérification OTP le faisaient déjà.
- Front (`ProfileSection`) :
  - le champ utilise `PhoneInput` (+229, 10 chiffres), comme les contacts d'urgence ;
  - un numéro qui ne commence pas par 01 est signalé à l'envoi, avec le message de l'inscription, et rien n'est
    envoyé ;
  - un champ vide laisse le numéro enregistré inchangé : `phone` n'est plus envoyé vide, ce que l'API refusait.
- `toBeninTenDigits` (`lib/benin-phone.ts`) reprend aussi un numéro enregistré au format local, avec ou sans `+`.
  Les profils déjà enregistrés ainsi s'affichent avec l'indicatif et sont corrigés au prochain enregistrement.
- Ne changent pas :
  - les numéros de paiement Mobile Money (`normalizePhoneNumber`, 8 ou 10 chiffres) ;
  - les comptes enregistrés à 8 chiffres et leur recherche (`phoneLookupVariants`).
  - Aucune donnée n'est migrée.

**Contrôles** (09/12/2026, Node 22).
- API :
  - `auth/phone.util.spec.ts` : saisie locale avec ou sans espaces, ancien format à 8 chiffres, saisie `02…` laissée
    invalide ;
  - `test/auth.e2e-spec.ts` : `PATCH /profile` avec `019…` enregistre `+229019…`, et `029…` reçoit 400 ; sur le code
    antérieur, ce test échoue (`+0193407527` enregistré).
- Front :
  - `lib/__tests__/benin-phone.test.ts` : un numéro enregistré au format local est repris avec l'indicatif ;
  - `components/__tests__/ProfilePhone.test.tsx` (nouveau), 3 tests : un numéro enregistré `+0198722762` est
    pré-rempli puis envoyé en `+2290198722762` ; `0298722761` est signalé et rien n'est envoyé ; sans numéro, le
    profil part sans champ téléphone.
  - Sur le code antérieur, les 4 tests front ajoutés échouent.
- Preview Chromium, compte patiente de recette (390 px), API et PostgreSQL 16 locaux :
  - Après :
    - champ pré-rempli `0198722761` sous l'indicatif +229 ;
    - `0298722761` : aucun `PATCH`, message « … commencer par 01 », champ marqué invalide ;
    - `0198722761` : `PATCH /profile` 200, numéro enregistré `+2290198722761` ;
    - même résultat quand le numéro enregistré était `+0198722761` ;
    - pas de débordement à 390 px.
  - Avant (front et API antérieurs) :
    - `0298722761` est envoyé et l'API répond 200 ;
    - `0198722761` est enregistré `+0198722761`.
  - Remise en état : numéro et date de mise à jour du profil restaurés à leur copie initiale, sessions ouvertes par
    le test supprimées.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 311 tests ok après fusion de main (307 + 4), `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
- API (`api/`) : `npm run typecheck` ok, `npm test` 196 tests ok, `npm run lint` ok, `npm run build` ok ;
  `npm run test:e2e` sur `auth`, `practitioners` et `security-regressions` (54 tests) ok, sur une base locale dédiée
  aux tests (`domicares_e2e`, chargée comme en CI). La suite e2e complète est jouée par la CI.

## 54. Consultation terminée : plus d'annulation par le patient ou le praticien — 9 décembre 2026

**Constat.** `POST /appointments/:id/cancel` acceptait un rendez-vous en `awaiting_confirmation`, c'est-à-dire une
consultation que le praticien a déclarée terminée. Le rendez-vous passait en `cancelled`. L'autre partie recevait
« Un remboursement sera traité par le support » dès qu'un paiement était encaissé, et la réponse portait
`refundRequired: true`. Un patient pouvait ainsi faire annoncer le remboursement d'une prestation réalisée, au lieu
de la confirmer ou de signaler un problème. Depuis le §51, l'écran ne proposait plus « Annuler » à ce stade, mais
l'API le permettait toujours.

**Décision.** Une consultation terminée n'est plus annulable par le patient ni par le praticien. Le patient la
confirme, ou signale un problème : un litige est alors ouvert et traité par l'administration (§55). Un compte
d'administration (rôle dans `user_roles`) garde la possibilité d'annuler, pour le support.

**Correction.**
- `AppointmentsService.cancel` répond 409 sur `awaiting_confirmation` hors administration : « La consultation est
  terminée : elle ne peut plus être annulée. En cas de problème, signalez-le depuis la confirmation de la
  consultation. »
- Ne changent pas :
  - l'annulation aux autres statuts et ses notifications ;
  - la confirmation, le litige et la confirmation automatique ;
  - le front : depuis le §51, le bouton « Annuler » est déjà masqué sur ce statut.

**Contrôles** (09/12/2026, Node 22).
- `test/appointments-payments.e2e-spec.ts`, cycle de consultation : après « Terminer », l'annulation par le patient
  puis par le praticien reçoit 409 et le statut reste `awaiting_confirmation`. La confirmation par le patient passe
  ensuite. Sur le code antérieur, ce test échoue (200).
- Pas de vérification navigateur : l'écran n'a pas changé, le bouton étant masqué depuis le §51.
- API (`api/`) : `npm run typecheck` ok, `npm test` 196 tests ok après fusion de main (avec le test du §53), `npm run lint` ok, `npm run build` ok ;
  `npm run test:e2e` sur `appointments-payments`, `security-regressions`, `support-disputes` et `admin` (50 tests)
  ok, sur une base locale dédiée aux tests (`domicares_e2e`). La suite e2e complète est jouée par la CI.

## 55. Litige actif : confirmation automatique et libération des fonds suspendues — 9 décembre 2026

**Constat.** Quand un patient signale un problème sur une consultation terminée (§51), un litige est créé
(`POST /disputes`) et l'administration est prévenue. Mais :
- `auto_confirm_consultations()` confirmait quand même la consultation 24 h après la demande de confirmation ;
- le job `funds.release` faisait passer les fonds de « retenus » à « disponibles » dès `hold_until` dépassé ;
- les fonds déjà disponibles restaient dans le solde du praticien et pouvaient partir au prochain reversement.

Le signalement n'avait donc aucun effet sur le parcours ni sur l'argent, alors que l'écran laissait entendre le
contraire.

**Décision.** Tant qu'un litige est ouvert ou en cours d'examen (`open`, `investigating`) sur un rendez-vous :
- la consultation n'est pas confirmée automatiquement ;
- les fonds de ce rendez-vous restent ou redeviennent retenus.

À la résolution ou à la fermeture, le parcours reprend :
- la confirmation automatique s'applique au tick suivant ;
- `funds.release` libère les fonds au passage suivant (horaire), `hold_until` étant dépassé.

L'argent déjà engagé dans un reversement n'est pas repris : il relève d'un remboursement (document 08).

**Correction.**
- SQL (`db/native/130_fixes_heritage.sql`, point 6, idempotent) :
  - `auto_confirm_consultations()` exclut les rendez-vous qui ont un litige actif ;
  - index `idx_disputes_appointment`.
  - Base déjà installée : rejouer le fichier puis `020_grants.sql`, comme au point 5. `schema.native.sql`
    n'est pas modifié : le fichier 130 est rejoué après lui, en CI comme au déploiement.
- API :
  - `payments/dispute-hold.ts` (nouveau) porte la règle commune : statuts actifs, condition SQL, remise en retenue.
  - `DisputesService` :
    - à la création d'un litige, les paiements du rendez-vous en `ready` passent en `held`, sauf ceux réservés par
      un reversement en cours ;
    - chaque remise en retenue est tracée (événement `funds_held_dispute`) et le solde est recalculé ;
    - même chose quand un litige résolu ou fermé est rouvert.
  - `FinanceService` :
    - `releaseHeldFunds` (job `funds.release` et bouton d'administration) ignore les paiements en litige actif ;
    - un reversement échoué rend ces paiements à la retenue, pas au solde disponible.
- Front : les textes annoncent la règle.
  - Carte du rendez-vous : « Sans réponse sous 24 h et sans signalement, elle est confirmée automatiquement ».
  - Dialogue : « … sauf si vous signalez un problème ».
  - Message après signalement : « La consultation ne sera pas confirmée automatiquement pendant cet examen. »
- Ne changent pas :
  - les statuts et routes des litiges, le SLA ;
  - le délai de retenue (`hold_until`) ;
  - le ledger : la libération ne passe pas d'écriture ;
  - les remboursements et les reversements terminés.

**Contrôles** (09/12/2026, Node 22).
- `test/support-disputes.e2e-spec.ts`, 2 tests nouveaux :
  - litige ouvert sur une consultation à confirmer depuis 48 h, avec des fonds disponibles :
    - les fonds passent en retenue, l'événement est tracé, le solde montre 0 disponible et 8 500 retenus ;
    - `funds.release` et `auto_confirm_consultations()` ne changent rien, en `open` comme en `investigating` ;
    - après résolution, les fonds sont libérés et la consultation est confirmée.
  - reversement planifié dont le transfert n'a jamais démarré, sur un rendez-vous en litige : `payouts.sync` le
    clôt en échec et le paiement revient en `held`.
  - Sur le code antérieur, les deux tests échouent : fonds `ready` côté API, consultation `completed` avec la
    fonction SQL d'origine, testées séparément.
- `components/__tests__/ConsultationConfirmation.test.tsx` : textes de la carte, du dialogue et du message après
  signalement. Sur le code antérieur, 2 tests échouent.
- SQL :
  - `130_fixes_heritage.sql` rejoué deux fois sur une base existante : idempotent ;
  - chaîne complète sur une base neuve (`010` → `schema.native` → `120` → `130` → `140` → `020`) : la fonction
    chargée contient la nouvelle condition.
- Preview Chromium, compte patiente de recette (390 px), API et PostgreSQL 16 locaux. Données préparées : un
  rendez-vous confirmé de la patiente avec Docteur Gamma passe en attente de confirmation depuis 48 h, avec un
  paiement factice encaissé et disponible (8 500 XOF nets).
  - Après :
    - la carte et le dialogue annoncent l'exception, le signalement répond 201 et le message annonce la suspension ;
    - jobs `consultations.tick` et `funds.release` (API d'administration) : rendez-vous toujours
      `awaiting_confirmation`, paiement `held`, solde 0 disponible et 8 500 retenus ;
    - après résolution (200) et nouveau passage des jobs : rendez-vous `completed`, paiement `ready`, solde
      8 500 disponibles ;
    - pas de débordement à 390 px.
  - Avant (front, API et fonction SQL antérieurs) : avec le litige ouvert, les mêmes jobs confirment la
    consultation (`completed`) et laissent le paiement `ready`.
  - Remise en état :
    - rendez-vous restauré depuis sa copie JSON, ligne identique ;
    - paiement factice, événements, litige, notifications, journal d'audit et sessions du test supprimés ;
    - solde du praticien remis à sa valeur et à sa date initiales ;
    - fonction d'origine et absence d'index rétablies sur la base de recette.
    - Les compteurs sont revenus à leurs valeurs initiales.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 312 tests ok après fusion de main (311 + 1), `npm run lint` ok, `npm run build` ok,
  `npx playwright test --project chromium` 40 ok. WebKit n'a pas été lancé localement ; il est couvert par la CI.
- API (`api/`) :
  - `npm run typecheck` ok, `npm test` 196 tests ok après fusion de main (avec le test du §53), `npm run lint` ok, `npm run build` ok ;
  - `npm run test:e2e` complet sur une base locale dédiée (`domicares_e2e`, chargée comme en CI) : 175 ok,
    5 sautés (essais S3, sans MinIO local ; joués par la CI).

## 56. Paiement interrompu : l'état conservé est de nouveau écrit, et signalé une seule fois — 9 décembre 2026

**Constat.** `lib/payment-storage.ts` conserve dans le navigateur l'état d'un paiement en cours, dans une enveloppe
versionnée avec son propriétaire. Elle est purgée à la déconnexion, au changement de compte et sur l'événement
`storage`. Deux écrans la lisent :
- `AppointmentsTab` affiche le bandeau « Paiement interrompu détecté ». Il vérifie le paiement auprès de l'API
  (`GET /payments/:id`, puis `POST /payments/:id/sync`) et permet de l'annuler (`POST /payments/:id/cancel`) ;
- `PatientDashboard` rouvrait la fenêtre de paiement pendant 5 minutes.

Seul `PaymentDialog` écrivait cet état. Il n'était plus monté avant le §52, qui l'a supprimé. `FedaPayWidget`, le
parcours de paiement des rendez-vous, ne faisait que purger l'état. Les deux lecteurs ne recevaient donc plus rien.
Après un rechargement ou une fermeture de l'onglet pendant un paiement Mobile Money, le patient perdait le suivi du
paiement en attente. Un nouvel essai recevait 409 tant que le premier n'était pas annulé.

**Décision.** Rebrancher l'écriture plutôt que retirer les lecteurs :
- l'enveloppe, ses purges et leurs tests (`payment-storage.test.ts`, recette `post-livraison`) sont des protections
  prévues par `src/CLAUDE.md` ;
- le bandeau répond au cas réel du paiement confirmé sur le téléphone après le rechargement de la page.

La réouverture automatique par `PatientDashboard` est retirée. `FedaPayWidget` ne sait pas reprendre une transaction :
il rouvrait un formulaire vide, et le nouvel envoi recevait 409. Elle doublait aussi le bandeau. Il reste une seule
reprise : le bandeau.

**Correction.**
- `FedaPayWidget` : après la création du paiement (`POST /payments`), `setPersistedPaymentState` enregistre :
  - le rendez-vous, le montant, l'opérateur ;
  - `paymentId`, `transactionId`, `paymentUrl` ;
  - le statut `pending` et l'heure.

  Le numéro est conservé vide, sans nom ni e-mail. Les purges existantes s'appliquent toujours : succès, erreur,
  fermeture, annulation, déconnexion, changement de compte.
- `PatientDashboard` :
  - l'effet de réhydratation est retiré ;
  - la question « finaliser plus tard ? » à la fermeture est retirée, car elle n'était plus atteignable :
    `FedaPayWidget` refuse de se fermer pendant un paiement et purge l'état avant de se fermer.
- Ne changent pas :
  - le bandeau et ses appels à l'API ;
  - l'API ;
  - les widgets des séances de groupe, qui ne font que purger l'état.

**Contrôles** (09/12/2026, Node 22).
- `components/__tests__/FedaPayWidget.test.tsx` :
  - après la création, l'état conservé porte `paymentId` et `transactionId`, un numéro vide et ni nom ni e-mail.
    Ce test échoue sur le code antérieur ;
  - rien n'est conservé sur un 409 ni sur une autre erreur.
- `components/__tests__/OrphanedPayment.test.tsx` (nouveau), 3 tests :
  - le bandeau signale un paiement resté en attente, et « Annuler » appelle `POST /payments/pay-1/cancel` puis purge
    l'état ;
  - un paiement réglé entre-temps est confirmé, sans bandeau ;
  - sans état conservé, il n'y a ni bandeau ni appel.
- `tests/recette/post-livraison.spec.ts`, « Déconnexion et connexion entre deux comptes » : la restauration pour le
  même compte se constate par le bandeau au lieu de la fenêtre de paiement. Les purges à la déconnexion, au
  changement de compte et dans un autre onglet sont inchangées. Joué avec l'API et PostgreSQL 16 réels, sur une base
  locale dédiée (`domicares_e2e`) : Chromium bureau 2/2 et Chromium iPhone 2/2. WebKit est couvert par la CI.
- Non vérifié localement : la création réelle d'une transaction FedaPay sandbox depuis le navigateur, faute d'accès
  au réseau FedaPay. L'écriture est couverte par le test du widget.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 316 tests ok (312 + 4), `npm run lint` ok,
  `npm run build` ok, `npx playwright test --project chromium` 40 ok.

## 57. `useGroupSessionRegistration` supprimé — 9 décembre 2026

**Constat.** Le hook `useGroupSessionRegistration` n'est importé nulle part, ni dans `src/` ni dans les tests.
Il appelait `POST /group-sessions/:id/register`. `GroupSessionPaymentWidget` appelle déjà cette route et fait le même
travail de façon plus complète :
- il transmet le nom et l'e-mail du payeur ;
- il traite le 409 d'une inscription existante ;
- il ouvre le widget FedaPay sur la transaction et purge l'état de paiement conservé.

Le brancher aurait fait doublon avec ce parcours.

**Correction.** Suppression de `src/hooks/useGroupSessionRegistration.ts` (77 lignes).

Ne changent pas :
- la route d'inscription et l'API ;
- `GroupSessionPaymentWidget` et `RetryGroupSessionPaymentWidget`.

**Contrôles** (09/12/2026, Node 22).
- Aucune référence restante dans le dépôt actif (`grep`).
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 316 tests ok (aucun test ne portait sur ce hook ; 318 après fusion du §59),
  `npm run lint` ok, `npm run build` ok, `npx playwright test --project chromium` 40 ok.

## 58. Litige : le praticien est prévenu de la retenue de ses fonds, puis de sa levée — 9 décembre 2026

**Constat.** Depuis le §55, un litige actif bloque les fonds encaissés du rendez-vous : ils restent en retenue ou y
reviennent. Seuls l'administration (litige créé) et l'auteur du signalement (changement de statut) étaient
notifiés. Le praticien ou le coach voyait son solde disponible baisser, ou ses fonds ne pas se libérer, sans aucune
explication.

**Décision.**
- Le praticien est notifié quand un litige ouvert ou rouvert bloque des fonds de son rendez-vous.
- Il est notifié de nouveau quand le dernier litige actif du rendez-vous est résolu ou fermé.

Le texte reste générique : date de la consultation et montant retenu, sans le contenu du signalement ni le nom du
déclarant. Le lien ouvre ses reversements :
- praticien : `/dashboard/practitioner?tab=payouts` ;
- coach : `/dashboard/coach?tab=revenue`.

Aucune notification n'est envoyée si aucun fonds encaissé n'est en retenue pour ce rendez-vous.

**Correction** (`DisputesService`).
- `holdFunds` appelle `notifyPractitionerOfHold(…, 'held')` après la remise en retenue, à la création et à la
  réouverture. Le passage `open` → `investigating` reste entre deux statuts actifs : il n'envoie rien.
- `adminUpdate` : passage d'un statut actif à `resolved` ou `closed` sans autre litige actif sur le rendez-vous →
  `notifyPractitionerOfHold(…, 'lifted')`.
- Le montant est la somme des paiements `paid` ou `partially_refunded` du rendez-vous en `held`, montant net sinon
  brut. Notification de type `payout`.
- Ne changent pas :
  - les règles de retenue et de libération du §55 ;
  - les notifications de l'administration et du déclarant.

**Contrôles** (09/12/2026, Node 22).
- `test/support-disputes.e2e-spec.ts` :
  - cycle du §55 : après le signalement, le coach reçoit une notification « Fonds retenus » de 8 500 XOF, sans le
    texte du signalement, avec le lien `/dashboard/coach?tab=revenue`. Le passage en examen n'en ajoute pas d'autre.
    La résolution envoie « Retenue levée ». Ce test échoue sur le code antérieur ;
  - litige sur un rendez-vous sans paiement : aucune notification de retenue.
- API (`api/`) : `npm run typecheck` ok, `npm test` 196 tests ok, `npm run lint` ok, `npm run build` ok ;
  `npm run test:e2e` complet sur une base locale dédiée (`domicares_e2e`) : 176 ok, 5 sautés (essais S3, sans MinIO
  local ; joués par la CI). Après fusion du §59, qui ajoute ses assertions au même cycle :
  `test/support-disputes.e2e-spec.ts` 8 ok.
- Front inchangé ; le lien suit les chemins déjà acceptés par `notificationPath`.

## 59. Suivi des retenues : les fonds sous litige ne sont plus annoncés « prêts à libérer » — 9 décembre 2026

**Constat.** Depuis le §55, `releaseHeldFunds` ignore les paiements dont le rendez-vous a un litige actif. Le suivi
des retenues ne le savait pas :
- `GET /admin/finance/held-funds` comptait dans `ready_count` et `ready_amount` tout paiement retenu dont
  `hold_until` était dépassé ;
- l'écran « Release Fonds » (`FundsReleaseSection`) refaisait le même calcul : « Prêt à libérer », badge « Prêt »,
  bouton « Libérer manuellement (n) ».

Un paiement sous litige y apparaissait libérable alors que la libération le laissait en retenue.

**Décision.** Le suivi suit la règle du §55 : un paiement sous litige actif n'est pas libérable, quelle que soit son
échéance. Il reste dans « Encore bloqué », et sa ligne l'indique.

**Correction.**
- API, `FinanceService.heldPayments` :
  - chaque ligne porte `under_dispute`, calculé par la condition commune `paymentHasActiveDispute` ;
  - `ready_count` et `ready_amount` excluent ces paiements ;
  - `disputed_count` et `disputed_amount` s'ajoutent à la réponse.
- Front, `FundsReleaseSection` :
  - « Prêt à libérer » et le bouton de libération manuelle excluent les paiements sous litige ;
  - « Encore bloqué » précise « dont n sous litige » ;
  - la ligne affiche « Litige en cours » et « Bloqué jusqu'au traitement du litige ».
- Ne changent pas :
  - la libération elle-même (§55) ;
  - les autres champs de la réponse.

**Contrôles** (09/12/2026, Node 22).
- `test/support-disputes.e2e-spec.ts`, cycle du §55 :
  - sous litige, la ligne du paiement porte `under_dispute: true`, et `ready_count` et `disputed_count`
    correspondent aux lignes renvoyées ;
  - après résolution, `under_dispute: false`.

  Ce test échoue sur le code antérieur.
- `components/__tests__/FundsReleaseSection.test.tsx` (nouveau), 2 tests :
  - un paiement échu sous litige n'est pas compté prêt : le bouton annonce 1 et non 2 ;
  - sans paiement libérable, le bouton reste désactivé.

  Ces 2 tests échouent sur le code antérieur.
- Chromium, recette locale, API réelle, 1280 et 390 px. Deux paiements retenus échus sont insérés, l'un sous
  litige actif :
  - avant : les deux « Prêt », « Libérer manuellement (2) » ;
  - après : 4 000 XOF prêts, 8 500 XOF bloqués « dont 1 sous litige », « Libérer manuellement (1) » et badge
    « Litige en cours ».

  Le débordement horizontal à 390 px existe avant comme après ce lot ; il est attribué ici au tableau, à tort :
  il vient de l'en-tête de la carte, corrigé au §60. Données de recette
  restaurées : mêmes compteurs de litiges, paiements, jetons, notifications et journaux qu'avant. Seul l'horodatage
  de dernière connexion du compte admin de recette a changé, du fait de la connexion.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 318 tests ok (316 + 2), `npm run lint` ok,
  `npm run build` ok, `npx playwright test --project chromium` 40 ok.
- API (`api/`) : `npm run typecheck` ok, `npm test` 196 tests ok, `npm run lint` ok, `npm run build` ok ;
  `npm run test:e2e` complet sur une base locale dédiée (`domicares_e2e`) : 176 ok, 5 sautés (essais S3, sans MinIO
  local ; joués par la CI).

## 60. Release des fonds : plus de débordement horizontal sur mobile — 9 décembre 2026

**Constat.** Dans l'espace administrateur, onglet Finances puis « Release Fonds », la page défilait
horizontalement à 320 et 390 px : largeur de document 464 px. Le bouton « Libérer manuellement » commençait à
313 px et finissait à 464 px, hors de l'écran. La mesure, élément par élément, montre que la cause n'est pas le
tableau, qui défile déjà dans son propre conteneur (`overflow-x-auto`), mais l'en-tête de la carte « Release
automatique des fonds » : le titre, la description et les deux boutons tenaient sur une seule ligne
(`flex justify-between`), sans retour possible. Le §59 attribuait ce débordement au tableau ; c'était inexact.

**Décision.** Reprendre le motif déjà utilisé par les autres sections d'administration (`AdminManagement`,
`AuditLogs`, `ComplianceSection`) : titre et actions empilés sous 640 px, côte à côte au-delà. Le tableau garde
son défilement interne ; aucune donnée, règle ni appel d'API ne change.

**Correction** (`src/components/admin/FundsReleaseSection.tsx`) :

- conteneur de l'en-tête : `flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4` ;
- bloc du titre : `min-w-0` ;
- groupe de boutons : `flex flex-wrap gap-2`.

**Preuves :**

- `tests/recette/post-livraison.spec.ts`, nouveau parcours « 5. Release des fonds sur mobile » (390 px, API et
  PostgreSQL réels) : le bouton « Libérer manuellement » finit dans l'écran, et la page ne défile pas
  horizontalement. Il passe en Chromium et Chromium iPhone. Il échoue sur le code antérieur : bord droit du
  bouton à 463,6 px pour 390 attendus.
- Chromium, recette locale, API réelle, deux paiements retenus échus dont un sous litige actif, mesures à 320,
  390, 768 et 1280 px :
  - avant : largeur de document 464 px à 320 et 390 px, bouton hors écran ;
  - après : largeur égale à la fenêtre à toutes les tailles, boutons sous le titre sous 640 px, disposition
    inchangée à 768 et 1280 px.

  Données de recette restaurées : aucun paiement retenu ni litige ajouté ne subsiste, jetons de la séance
  supprimés.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 318 tests ok, `npm run lint` ok,
  `npm run build` ok, `npx playwright test --project chromium` 40 ok ;
  `npm run test:recette` (`--project chromium --project chromium-iphone`) 34 ok, dont les 2 nouveaux.
- API : non modifiée.

## 61. Release des fonds : informations conformes à l'API actuelle — 9 décembre 2026

**Constat.** L'onglet Finances de l'administration décrivait encore l'ancienne pile, et une durée qui peut être
fausse :

- carte « Informations » de « Release Fonds » :
  - « Période de hold : par défaut 48h après le paiement (configurable dans create-payment) ». `create-payment`
    était une fonction Supabase, supprimée. La durée réelle se lit dans la clé
    `system_config.payment_hold_period_days`, modifiable par un administrateur (onglet Conformité), et vaut
    sinon `PAYMENT_HOLD_PERIOD_DAYS` (2 jours par défaut) ;
  - « s'exécute toutes les heures (à minute 0) ». Le job `funds.release` du worker tourne toutes les heures à
    compter du démarrage du worker, sans alignement sur la minute 0 ;
  - « l'opération est rollback ». Chaque paiement est libéré dans sa propre transaction : un échec n'annule que
    celui-là ;
  - rien sur les litiges, qui bloquent pourtant la libération depuis le §55 ;
- indicateur « Fonds en rétention (48h) » et étape « 2. Fonds retenus 48h » du parcours de reversement : la
  durée était codée en dur.

**Décision.** L'écran affiche la durée réellement appliquée, fournie par l'API, et décrit le fonctionnement
actuel. Les deux autres libellés ne reprennent plus de durée : ils l'affirmaient sans la connaître, et la carte
de « Release Fonds » la donne.

**Correction :**

- API :
  - `PaymentsService.holdPeriodDays` devient public, sans changement de calcul ;
  - `GET /admin/finance/held-funds` ajoute `hold_period_days` à sa réponse. Les champs existants ne changent pas.
- Front :
  - `FundsReleaseSection` lit `hold_period_days` et réécrit la carte « Informations » : libération horaire par
    le worker, durée de rétention et clé de réglage, règle des litiges, effet sur le solde, traitement des
    erreurs. Sans valeur renvoyée, la carte écrit « selon la configuration », sans inventer de durée ;
  - la description de la carte mentionne l'exception des litiges ;
  - `FinanceSection` : « Fonds en rétention » et « 2. Fonds retenus », sans durée.

**Preuves :**

- `test/group-sessions-finance.e2e-spec.ts`, libération des fonds à l'échéance :
  - sans clé en base, `hold_period_days` vaut 2 ;
  - avec `{"days": 3}`, il vaut 3 ;
  - la valeur antérieure de la clé est restaurée en fin de test.

  Ce test échoue sur le code antérieur : `hold_period_days` absent.
- `components/__tests__/FundsReleaseSection.test.tsx`, 2 tests ajoutés :
  - avec `hold_period_days: 3`, la carte affiche « 3 jours (72 h) » et la règle des litiges, sans
    `create-payment`, « 48 h » ni « minute 0 » ;
  - sans valeur, « selon la configuration » s'affiche, sans « 48 h ».

  Ces 2 tests échouent sur le code antérieur.
- Chromium, recette locale, API réelle, `payment_hold_period_days` réglé à 3 jours :
  - avant : « Fonds en rétention (48h) », « 2. Fonds retenus 48h », « Par défaut 48h … (configurable dans
    create-payment) » ;
  - après : « Fonds en rétention », « 2. Fonds retenus », « Période de rétention : 3 jours (72 h) après le
    paiement » et la règle des litiges.

  Le débordement à 390 px encore mesuré ici est celui que corrige le §60, fusionné depuis. Données de recette
  restaurées : la clé de configuration, les paiements et le litige ajoutés sont supprimés, ainsi que les jetons
  de la séance.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 320 tests ok (318 + 2), `npm run lint` ok,
  `npm run build` ok, `npx playwright test --project chromium` 40 ok.
- API (`api/`) : `npm run typecheck` ok, `npm test` 196 tests ok, `npm run lint` ok, `npm run build` ok ;
  `npm run test:e2e` complet sur une base locale dédiée (`domicares_e2e`) : 176 ok, 5 sautés (essais S3,
  sans MinIO local ; joués par la CI). Ce résultat est celui des deuxième et troisième passages. Le premier, lancé
  pendant la reconstruction et la relance du serveur de recette local, a compté 1 échec. Le nom du test n'a pas été
  capturé, si bien que la cause n'est pas établie.

## 62. Tableau de bord coach : revenus nets calculés par l'API, avec la commission configurée — 9 décembre 2026

**Constat.** La carte « Revenus (net, 100 derniers) » du tableau de bord coach recalculait les revenus dans le
navigateur :

- avec `COACH_REVENUE_RATE = 0.63` (`lib/session-validation.ts`), soit 37 % de commission, alors que le
  commentaire voisin annonçait 95 %. L'API prélève la commission configurée, `payment_commission_rate`, soit 5 %
  par défaut (`parseFeeConfig`) ;
- sur les 100 premiers éléments chargés pour les listes (séances et rendez-vous), et non sur toutes les données.

Les trois indicateurs de la carte (séances à venir, participants, revenus) suivaient le même calcul local.
Pourtant, `GET /stats/coach` les calcule déjà côté serveur, sur toutes les données et avec le taux configuré,
mais le front ne l'appelait pas. Exemple mesuré : 2 consultations terminées à 10 000 FCFA donnaient 12 600 FCFA
affichés, pour 19 000 FCFA réellement dus au coach.

**Décision.** Brancher le tableau de bord sur `GET /stats/coach` et retirer le taux du front. Aucune règle
de calcul n'est dupliquée, et l'API ne change pas.

**Correction :**

- `hooks/useCoachStats.ts` (nouveau) :
  - lit `GET /stats/coach` ;
  - se rafraîchit, comme les listes du tableau de bord, quand un rendez-vous, une séance ou une inscription
    change (`onTableChange`).
- `components/coach/CoachStatsCards.tsx` (nouveau) :
  - les trois cartes, alimentées par cette réponse ;
  - « Revenus nets » indique la commission appliquée (« après 5 % de commission ») ;
  - pendant le chargement ou en cas d'erreur, « — » s'affiche, jamais un montant estimé.
- `pages/CoachDashboard.tsx` : le calcul local (`useMemo`) est remplacé par ces composants. Les listes gardent
  leur chargement par 100.
- `lib/session-validation.ts` : `COACH_REVENUE_RATE` supprimé, faute d'autre usage.

**Limite connue, inchangée.** `GET /stats/coach` estime le net par montant brut × (1 − commission). Ce calcul
est exact avec la configuration par défaut, où les frais de passerelle sont payés par la plateforme. Si
`payment_gateway_fees.paid_by` passait à `patient`, il surestimerait le net du coach. L'onglet « Revenus »
(`CoachPayoutsSection`) additionne, lui, le `net_amount` enregistré de chaque paiement.

**Preuves :**

- `components/__tests__/CoachStatsCards.test.tsx` (nouveau), 3 tests :
  - les montants viennent de `/stats/coach`. 19 000 FCFA et « après 5 % de commission » s'affichent, et non
    12 600 ;
  - le rafraîchissement suit un changement de rendez-vous ou de séance, puis le désabonnement au démontage ;
  - sans profil coach, il n'y a ni appel ni montant.

  Ces tests portent sur des modules nouveaux : sur le code antérieur, ils échouent à l'import.
- Chromium, recette locale, API réelle, compte coach de recette, 2 consultations terminées à 10 000 FCFA
  insérées :
  - avant : « Revenus (net, 100 derniers) 12 600 FCFA » ;
  - après : « Revenus nets 19 000 FCFA, … après 5 % de commission », à 1280 et 390 px, sans débordement.

  Données de recette restaurées : rendez-vous ajoutés et jetons de la séance supprimés.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 321 tests ok (318 + 3), `npm run lint` ok,
  `npm run build` ok, `npx playwright test --project chromium` 40 ok.
- API non modifiée ; `GET /stats/coach` reste couvert par `test/support-disputes.e2e-spec.ts` (taux 0,95,
  19 000 pour 2 consultations à 10 000).

## 63. Messages de format de téléphone de l'API : exemples valides — 9 décembre 2026

**Constat.** Trois schémas Zod de l'API donnaient, en cas de refus, un exemple de numéro faux ou périmé. Ces
messages ne sont pas internes : `ZodValidationPipe` les place dans `details`, et `errorMessage` les affiche côté
front après « Données invalides ».

- Paiement d'un rendez-vous (`payments.dto.ts`) et inscription à une séance de groupe (`group-sessions.dto.ts`) :
  « +229XXXXXXXX ou **+2290101XXXXXXXX** ». Ce second exemple, avec « 01 » en double, est refusé par la règle
  même qu'il illustre (`^\+229(01)?\d{8}$`). Les écrans de paiement citent, eux, `+22901XXXXXXXX`.
- Inscription praticien (`practitioners.dto.ts`) : « format : +229XXXXXXXX », soit le format à 8 chiffres
  abandonné pour les comptes au §22. Le service convertit d'ailleurs ce format en numéro à 10 chiffres.

**Décision.** Corriger les trois messages, sans toucher aux règles de validation, ni au contrat de réponse
(`message`, `details`).

**Correction :**

- paiements et séances de groupe : « Le numéro doit être au format béninois : +229XXXXXXXX ou +22901XXXXXXXX » ;
- inscription praticien : « Numéro de téléphone invalide (format : +22901XXXXXXXX) ».

**Preuves :**

- `api/src/common/phone-messages.spec.ts` (nouveau), 3 tests :
  - message exact des deux schémas de paiement ;
  - les deux exemples cités passent la règle, et `+229010197000000` (l'ancien exemple) est refusé ;
  - message de l'inscription praticien.

  Les 3 tests échouent sur le code antérieur.
- API (`api/`) : `npm run typecheck` ok, `npm test` 199 tests ok (196 + 3), `npm run lint` ok, `npm run build`
  ok ; `npm run test:e2e` complet sur une base locale dédiée (`domicares_e2e`) : 176 ok, 5 sautés (essais S3,
  sans MinIO local ; joués par la CI).

**Constat annexe : échec intermittent du test de nettoyage en local.** Le premier passage e2e de ce lot a compté
1 échec, comme celui du §61. Le test en cause est « nettoyage hors production : un compte en échec … » dans
`test/admin.e2e-spec.ts`. Il purge tous les comptes sans rôle de la base et attend exactement 1 échec. Cause
reproduite :

1. lancer la recette Playwright (`RECETTE_DATABASE_URL`) sur la même base locale `domicares_e2e` ;
2. lancer le test : il compte alors 2 échecs (7 suppressions au lieu de 8). La recette laisse un compte
   `@domicares.test` que le nettoyage ne peut pas supprimer ;
3. une fois ce nettoyage passé, les exécutions suivantes repassent (12/12 sur le fichier, 176 sur la suite).

En CI, l'API (`api-ci.yml`) et la recette (`recette.yml`) utilisent chacune leur propre conteneur PostgreSQL :
l'interférence est propre aux essais locaux qui partagent une base. Ce n'est pas un défaut applicatif. En local,
utiliser une base distincte pour la recette, ou relancer le test après le premier nettoyage. L'échec non
identifié du premier passage du §61, lancé lui aussi après une recette sur la même base, relève très
probablement de la même cause.


## 64. Triage d'urgence : le 112 du SAMU-Bénin, plus le 15 français — 9 décembre 2026

**Constat.** Une évaluation classée « URGENCE VITALE » (pages `/triage` et onglet du tableau de bord patient)
renvoyait vers le **15**, numéro du SAMU en France :

- première recommandation calculée par l'API (`api/src/medical/triage.ts`) : « Appeler le 15 (SAMU) immédiatement » ;
- bouton du résultat (`TriageForm.tsx`) : « Appeler le 15 », qui composait `tel:15`.

Le niveau « URGENCE » conseillait aussi « appeler SOS Médecins », service français sans équivalent au Bénin. Le
reste du site affiche pourtant déjà le **112** : bouton « Urgence 112 » de l'en-tête, lien du pied de page. Dans la
liste officielle des numéros courts d'urgence publiée par l'ARCEP Bénin, le 112 est celui du SAMU-Bénin (urgences
médicales), le 117 celui de la police et le 118 celui des sapeurs-pompiers. Constat dans Chromium sur le code de
`main`, à 1280 et 390 px, avec l'en-tête « Urgence 112 » et le résultat « Appeler le 15 » sur le même écran.

Le front gardait aussi une copie du calcul (`calculateTriageScore` dans `src/types/triage.ts`) avec les mêmes
textes. Cette copie n'était plus appelée nulle part depuis que l'API calcule le score.

**Correction :**

- API : constante `EMERGENCY_NUMBER = '112'`. Recommandation vitale : « Appeler le 112 (SAMU) immédiatement ».
  Niveau urgent : « Se rendre au service des urgences le plus proche ». Barème, seuils, messages et structure de
  réponse sont inchangés.
- Front : le bouton devient un lien `tel:112`, « Appeler le 112 » (`Button asChild`), comme celui du pied de
  page. La copie morte `calculateTriageScore` est supprimée ; le questionnaire (`triageQuestions`) reste en place.
- Les évaluations déjà enregistrées gardent le texte calculé à leur date, ce qui peut inclure « Appeler le 15 ».
  Aucune réécriture des données n'est faite.

**Preuves :**

- `api/src/medical/triage.spec.ts` (nouveau), 3 tests :
  - recommandation vitale exacte ;
  - niveau urgent sans SOS Médecins ;
  - aucun niveau ne cite le 15 ni SOS Médecins.

  Les 3 tests échouent sur le code antérieur.
- `api/test/medical.e2e-spec.ts` : la recommandation vitale renvoyée par `POST /api/triage` est vérifiée mot
  pour mot. Le test se contentait jusqu'ici de chercher « SAMU ».
- `TriageForm.test.tsx` : pour un résultat `immediate`, le lien « Appeler le 112 » pointe vers `tel:112`, et
  « Appeler le 15 » n'apparaît plus. Ce test échoue sur le code antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 324 tests ok, `npm run lint` ok,
  `npm run build` ok, Playwright chromium 40/40.
- API : `npm run typecheck` ok, `npm test` 202 tests ok (199 + 3), `npm run lint` ok, `npm run build` ok,
  `npm run test:e2e` sur la base locale dédiée `domicares_e2e` : 176 ok, 5 sautés (essais S3, joués par la CI).
- Chromium, préversion locale, évaluation anonyme (rien n'est enregistré en base), 1280 et 390 px :
  - avant (`main`) : recommandation « Appeler le 15 (SAMU) », bouton « Appeler le 15 », aucun lien `tel:` ;
  - après : recommandation « Appeler le 112 (SAMU) », lien `tel:112` « Appeler le 112 ». À 390 px, les trois
    boutons du résultat tiennent sur une ligne.
- Reste à faire sur un téléphone réel : vérifier que le lien ouvre bien le composeur sur le 112 (document 12,
  point 7).

## 65. Triage : score rapporté au vrai maximum, historique accessible depuis le résultat — 9 décembre 2026

**Constat 1 : score supérieur au maximum affiché.** Le barème du triage atteint 37 points :

- 5 points au plus pour chacune des quatre premières questions ;
- 4 pour la douleur ;
- 13 si tous les symptômes sont cochés.

L'API annonçait pourtant `maxScore: 25` (`TRIAGE_MAX_SCORE`). Le front écrivait de son côté « /25 » en dur :

- dans le résultat ;
- sur chaque ligne de l'historique ;
- dans la moyenne.

Une évaluation grave affichait donc un score supérieur au maximum. Constat dans Chromium sur `main` :

- évaluation anonyme avec les pires réponses : « Score de triage: 37/25 » (1280 et 390 px) ;
- historique d'un patient : « Score: 31/25 » et « Score moyen 31.0/25 ».

**Constat 2 : « Voir l'historique » sans effet après une évaluation.** L'écran de résultat de `TriageForm` est un
rendu distinct du questionnaire, et seul le questionnaire contenait la fenêtre `TriageHistory`. Après une
évaluation, le bouton « Voir l'historique » passait donc `showHistory` à `true` sans rien afficher. Constat dans
Chromium sur `main` : aucune fenêtre ne s'ouvre au clic.

**Correction :**

- API (`api/src/medical/triage.ts`) : `TRIAGE_MAX_SCORE` est calculé à partir du barème. Il additionne la pire
  réponse de chaque question à choix unique et la totalité des symptômes, soit 37. Le barème, les seuils (15, 10,
  5) et la structure des réponses `POST /triage` et `GET /triage/history` sont inchangés.
- Le front reprend le maximum renvoyé par l'API :
  - `maxScore` de `POST /triage` pour le résultat ;
  - `stats.maxScore` de `GET /triage/history` pour l'historique et la moyenne. La requête de l'historique garde
    désormais toute la réponse, pas seulement `data`.
- Écran de résultat : il contient maintenant la fenêtre `TriageHistory`, comme le questionnaire.
- Les scores enregistrés ne changent pas. Une évaluation affichée « 31/25 » s'affiche désormais « 31/37 ».

**Preuves :**

- `api/src/medical/triage.spec.ts` : `TRIAGE_MAX_SCORE` vaut 37 et égale le score des pires réponses. Le test
  échoue sur le code antérieur (25).
- `api/test/medical.e2e-spec.ts` : `maxScore: 37` dans la réponse de `POST /api/triage`.
- `TriageHistory.test.tsx` (nouveau) : « Score: 30/37 », « Score: 4/37 » et « 17.0/37 » avec `maxScore: 37`
  renvoyé par l'API, aucun « /25 ». Le test échoue sur le code antérieur.
- `TriageForm.test.tsx` : deux tests qui échouent sur le code antérieur :
  - « Score de triage: 30/37 » ;
  - après une évaluation, « Voir l'historique » ouvre la fenêtre d'historique.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 326 tests ok, `npm run lint` ok,
  `npm run build` ok, Playwright chromium 40/40.
- API : `npm run typecheck` ok, `npm test` 203 tests ok, `npm run lint` ok, `npm run build` ok,
  `npm run test:e2e` sur la base locale dédiée `domicares_e2e` : 176 ok, 5 sautés (essais S3, joués par la CI).
- Chromium, préversion locale :
  - évaluation anonyme avec les pires réponses : « 37/25 » avant, « 37/37 » après (1280 et 390 px) ;
  - patient connecté, 390 px : historique « Score: 31/25 » et « Score moyen 31.0/25 » avant, « 31/37 » et
    « 31.0/37 » après ;
  - « Voir l'historique » depuis le résultat : sans effet avant, fenêtre ouverte après.

  Les 6 évaluations créées pour ces essais dans la base locale `domicares_rev` ont été supprimées : la table
  `triage_results` est revenue à 0 ligne, son état initial.

## 66. Coordonnées publiques : support@domicares.life et +229 01 96 59 24 61 — 9 décembre 2026

**Constat.** Le site affichait des coordonnées d'exemple, injoignables :

- **Page Contact** :
  - deux numéros à 8 chiffres, « +229 97 12 34 56 » (« Ligne d'urgence 24h/24 ») et « +229 96 78 90 12 »
    (« Service client ») ; un numéro à 8 chiffres n'est plus joignable depuis le passage au plan à 10 chiffres
    (§22) ;
  - les adresses `support@domicares.com` et `partenaires@domicares.com`, alors que le domaine du site est
    `domicares.life`.
- **Politique de confidentialité** (§ « Vos droits » et § 10 « Contact ») :
  - `privacy@domicares.com` ;
  - « +225 XX XX XX XX XX », un gabarit avec l'indicatif de la Côte d'Ivoire ;
  - « Adresse : DomiCares, [Adresse complète] ».
- **En-têtes des PDF** :
  - relevés de versements praticien et coach : `contact@domicares.com` ;
  - compte rendu de consultation : `www.domicares.com`.
- **Autres** : valeur de repli de `SITE_URL` (balises de partage de l'accueil) en `https://domicares.com` ;
  exemples des champs e-mail de l'administration en `admin@domicares.com`.

**Coordonnées fournies par l'équipe le 9 décembre 2026** : support `support@domicares.life`, téléphone
`01 96 59 24 61`, soit `+229 01 96 59 24 61`.

**Correction :**

- `src/lib/contact.ts` (nouveau) est la source unique : `SUPPORT_EMAIL`, `SUPPORT_PHONE` (`+2290196592461`
  pour le lien `tel:`), `SUPPORT_PHONE_DISPLAY`, `POSTAL_ADDRESS_LINES` et `SITE_HOST` (`domicares.life`).
  L'adresse postale est celle que la page Contact affichait déjà (Haie Vive, Avenue Jean-Paul II, Cotonou).
- Page Contact :
  - « Support » : +229 01 96 59 24 61 ;
  - « Urgence médicale (SAMU-Bénin) » : 112. Domicares n'a pas de ligne d'urgence propre, comme au §64 ;
  - un seul e-mail, « Support et partenariats » : `support@domicares.life` ;
  - dans les horaires, « Service d'urgence 24h/24 » devient « Urgence médicale : 24h/24 - 7j/7 : composez le 112
    (SAMU-Bénin) ».
- Politique de confidentialité : `support@domicares.life`, le numéro du support et l'adresse postale.
- PDF de versements : `support@domicares.life`. Compte rendu : `domicares.life`.
- Les messages au praticien sur le dossier KYC (`PractitionerDashboard`, `DocumentsSection`) citaient déjà
  `support@domicares.life`. Ils lisent désormais la constante.
- Repli de `SITE_URL` en `https://domicares.life` (la production fournit `VITE_SITE_URL`) ; exemples des champs
  e-mail de l'administration en `admin@domicares.life`.

Non modifiés, faute d'information de l'équipe : les horaires du service client et des consultations, et le
texte juridique des conditions.

**Preuves :**

- `src/lib/__tests__/contact.test.ts` (nouveau) : le numéro respecte `BENIN_PHONE_PATTERN` (10 chiffres, préfixe
  01), l'affichage correspond au lien, et l'adresse est sur le domaine du site.
- `Contact.test.tsx` : liens `tel:+2290196592461`, `mailto:support@domicares.life` et `tel:112` présents, aucun
  ancien numéro ni `domicares.com`. Le test échoue sur le code antérieur.
- `PrivacyPolicy.test.tsx` (nouveau) : deux liens `support@domicares.life`, le numéro, l'adresse postale, aucun
  `domicares.com`, `+225`, `XX XX` ni `[Adresse`. Le test échoue sur le code antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 330 tests ok, `npm run lint` ok,
  `npm run build` ok, Playwright chromium 40/40. L'API n'est pas modifiée.
- Chromium, préversion locale, à 1280, 390 et 320 px :
  - avant : liens `tel:+22997123456`, `tel:+22996789012`, `mailto:support@domicares.com` et
    `mailto:partenaires@domicares.com` ; confidentialité : `privacy@domicares.com`, « +225 XX XX XX XX XX »,
    « [Adresse complète] » ;
  - après : liens `tel:+2290196592461`, `tel:112` et `mailto:support@domicares.life` ; confidentialité : support,
    numéro et adresse postale. Aucun débordement horizontal, à 320 px compris.
- À faire par l'équipe : un appel au numéro depuis un téléphone réel, et la réception d'un e-mail envoyé à
  `support@domicares.life`. Ce sont des vérifications d'exploitation, non jouées ici.

## 67. Moyen de paiement enregistré : numéro saisi au format local, converti ou refusé — 9 décembre 2026

**Constat.** Dans le tableau de bord patient, onglet « Paiements », la fenêtre « Ajouter un moyen de paiement »
(`PaymentsSection`) avait un champ libre, avec l'exemple « Ex: 0123456789 ». `normalizePhoneNumber` n'ajoute
l'indicatif +229 qu'à 8 chiffres : un numéro au format à 10 chiffres saisi localement, comme `0166000001`, partait
`+0166000001`. L'API (`POST /payment-methods`) acceptait toute chaîne de 8 à 20 caractères : elle chiffrait et
enregistrait ce numéro sans indicatif, et répondait 201. Le message d'erreur du front citait en outre un exemple
faux, `+22912345678`.

C'est le défaut du §53 (numéro du profil), resté sur le numéro Mobile Money enregistré, que le §53 laissait hors
de son lot.

**Décision.** Le moyen de paiement enregistré suit la règle du paiement Mobile Money, déjà appliquée par
`FedaPayWidget` et l'API (`payments.dto.ts`) : +229 suivi de 8 chiffres (ancien format) ou de 10 chiffres
commençant par 01. Aucune donnée enregistrée n'est migrée ; le numéro n'est affiché que masqué (`****0001`).

**Correction :**

- Front (`PaymentsSection`) :
  - le champ utilise `PhoneInput` (+229, 8 ou 10 chiffres, `BENIN_MOBILE_MONEY_PATTERN`), comme `FedaPayWidget`,
    avec la même aide : « Les deux formats sont acceptés : avec ou sans le préfixe 01 » ;
  - `0166000001` part `+2290166000001` ;
  - un numéro hors règle (`0266000001`) est signalé sur le champ, avec le message de `FedaPayWidget`, et rien
    n'est envoyé.
- API (`savePaymentMethodSchema`, `payment-methods.service.ts`) : le numéro normalisé doit respecter
  `^\+229(01)?\d{8}$`, sinon 400 avec le message des paiements (« +229XXXXXXXX ou +22901XXXXXXXX »). Aucun
  changement de route, de réponse, de chiffrement ni de schéma SQL.

**Preuves :**

- `api/src/payment-methods/payment-methods.schema.spec.ts` (nouveau), 9 tests : les deux formats acceptés, avec
  ou sans espaces ; `0166000001`, `0123456789`, `+22912345`, `+33612345678` et `+229010166000001` refusés. Les
  5 refus échouent sur le code antérieur.
- `api/test/medical.e2e-spec.ts` : `0166000001` reçoit 400 et rien n'est enregistré ; `+229 01 66 00 00 01` est
  enregistré et révélé `+2290166000001`.
- `src/components/__tests__/PaymentMethodPhone.test.tsx` (nouveau), 3 tests : saisie locale envoyée avec +229,
  ancien format à 8 chiffres accepté, numéro sans 01 signalé sans envoi. Les tests 1 et 3 échouent sur le code
  antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 329 tests ok (333 après fusion de main et du §66), `npm run lint` ok,
  `npm run build` ok.
- API (`api/`) : `npm run typecheck` ok, `npm test -- --runInBand` 212 tests ok, `npm run lint` ok,
  `npm run build` ok ; `npm run test:e2e` complet sur une base locale dédiée (`domicares_e2e`, chargée comme en
  CI) : 177 ok, 5 sautés (essais S3, sans MinIO local ; joués par la CI).
- Chromium, front `vite` et API locale sur une base PostgreSQL 16 jetable, compte patient de test :
  - avant (front et API antérieurs), à 390 px : `0123456789` → `POST /payment-methods` avec `+0123456789`,
    réponse 201 ;
  - après, à 1280, 390 et 320 px : `0266000001` → aucun envoi, champ en rouge et message ; `0166000001` → envoi
    de `+2290166000001`, moyen affiché `****0001`. Aucun débordement horizontal, à 320 px compris.
  - Les bases `domicares_vis` et `domicares_e2e` ont été supprimées après les essais.

## 68. Triage hors connexion : plus d'historique toujours vide, connexion proposée — 9 décembre 2026

**Constat.** Un visiteur non connecté peut remplir le triage (`/triage`). L'API calcule alors le score sans
l'enregistrer (`POST /triage` renvoie `saved: false`, §65). Le formulaire lui proposait pourtant
« Voir l'historique des évaluations », et l'écran de résultat « Voir l'historique ».

La fenêtre s'ouvrait sur « Aucune évaluation enregistrée — Complétez le formulaire de triage pour… ». Ce vide
était permanent : la requête d'historique n'est lancée que pour un utilisateur connecté, et aucune évaluation
anonyme n'est conservée. Rien n'indiquait qu'il fallait se connecter. Constat dans Chromium sur `main`, à 390 px.

**Correction (`TriageForm.tsx`) :**

- Les boutons d'historique ne s'affichent que pour un utilisateur connecté.
- Hors connexion, le message suivant les remplace, sous le formulaire comme sous le résultat : « Évaluation non
  enregistrée hors connexion. **Se connecter** pour conserver l'historique de vos évaluations. »
- Le lien mène à `/login-email`, comme le bouton « Connexion » de l'en-tête. Il mémorise
  `/dashboard/patient?tab=triage` par `rememberReturnPath` (`return-path.ts` : 15 minutes, onglet seulement,
  chemins internes autorisés). Après une connexion patient, `navigateToDashboard` → `postLoginPath` ramène donc
  sur l'onglet Triage. Pour un autre rôle, le chemin ne correspond pas à son espace et il arrive sur son accueil
  habituel.
- L'API, le calcul et l'enregistrement sont inchangés. Le lien d'appel au 112 reste affiché en cas d'urgence
  vitale, connecté ou non.

**Preuves :**

- `TriageForm.test.tsx` :
  - nouveau test hors connexion : pas de bouton d'historique, ni sous le formulaire ni sous le résultat ; le
    message est affiché ; le lien pointe vers `/login-email` ; un clic mémorise `/dashboard/patient?tab=triage`.
    Ce test échoue sur le code antérieur ;
  - nouveau test connecté : le bouton d'historique est présent, sans message ;
  - les tests existants sont rendus dans un `MemoryRouter`. Le test d'ouverture de l'historique depuis le résultat
    (§65) se joue désormais connecté.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 335 tests ok, `npm run lint` ok,
  `npm run build` ok, Playwright chromium 40/40. L'API n'est pas modifiée.
- Chromium, préversion locale, 390 px :
  - avant (`main`) : la fenêtre « Historique des évaluations » s'ouvre sur « Aucune évaluation enregistrée » ;
  - après : message et lien affichés sous le formulaire. Clic sur « Se connecter », puis connexion du patient de
    recette locale : arrivée sur `/dashboard/patient?tab=triage`, onglet Triage sélectionné, bouton d'historique
    présent.

  Aucune évaluation n'a été créée : la table `triage_results` de la base locale reste à 0 ligne.

## 69. Profil professionnel : années d'expérience et rayon d'intervention bornés et expliqués — 9 décembre 2026

**Constat.** Dans « Profil professionnel » (praticien et coach dont le KYC n'est pas encore validé), vider
« Années d'expérience » ou « Rayon d'intervention » donnait `parseInt('')`, soit `NaN`, envoyé `null` par
`PATCH /practitioners/me`. L'API répondait 400 avec le message brut de zod, en anglais : « Données invalides :
Invalid input: expected number, received null ». Les champs n'avaient pas de bornes : 80 ans ou 150 km
partaient aussi, refusés avec « Too big: expected number to be <=70 » ou « <=100 ». Reproduit contre l'API
locale avec un jeton de praticien de test.

**Décision.** Les bornes existantes de l'API sont conservées : de 0 à 70 ans, entier ; de 1 à 100 km, entier
pour la mise à jour du profil. Seuls les messages changent, en français, identiques côté API et côté front.

**Correction :**

- API (`practitioners.dto.ts`) : `yearsExperienceSchema` et `interventionRadiusSchema` sont partagés par
  l'inscription et la mise à jour, avec `YEARS_EXPERIENCE_MESSAGE` et `INTERVENTION_RADIUS_MESSAGE` pour une
  valeur absente, non entière ou hors bornes. Aucun changement de route, de réponse ni de schéma SQL.
- Front :
  - `lib/practitioner-validation.ts` : `professionalNumbersError` reprend les mêmes bornes et les mêmes
    messages ;
  - `ProfessionalProfileSection` garde un champ vidé comme `''`, et non `NaN`. À l'enregistrement, une valeur
    vide ou hors bornes affiche le message en toast et rien n'est envoyé. Les champs portent `min`, `max`,
    `step=1` et `inputMode="numeric"`.

**Preuves :**

- `api/src/practitioners/practitioners.dto.spec.ts` (nouveau), 10 tests : `null`, décimales et valeurs hors
  bornes refusées avec le message français, bornes acceptées, inscription comprise. Sur le code antérieur, la
  suite ne compile pas : les messages exportés n'existent pas.
- `src/lib/__tests__/practitioner-numbers.test.ts` (nouveau) et
  `src/components/__tests__/ProfessionalProfileSection.test.tsx` (nouveau, 3 tests) : un champ vidé ou à
  150 km affiche le message sans appel à l'API ; une valeur valide est envoyée. Les deux premiers tests
  échouent sur le code antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 345 tests ok (347 après fusion de main et du §68), `npm run lint` ok,
  `npm run build` ok ; Playwright Chromium (`npx playwright test --project chromium --trace off`) 40/40.
- API (`api/`) : `npm run typecheck` ok, `npm test -- --runInBand` 222 tests ok, `npm run lint` ok,
  `npm run build` ok ; `npm run test:e2e` complet sur `domicares_e2e` : 177 ok, 5 sautés (essais S3, sans
  MinIO local ; joués par la CI).
- API locale corrigée, `PATCH /practitioners/me` : `yearsExperience: null` ou `80`, `interventionRadius: null`
  ou `150` reçoivent 400 avec le message français.
- Chromium à 390 px, preview et API locales, compte praticien de recette. Son KYC est passé temporairement à
  `pending`, car le profil est verrouillé une fois le KYC approuvé, puis remis à `approved` :
  - avant (origin/main) : champ vidé → `PATCH` envoyé avec `null`, toast « Données invalides : Invalid input:
    expected number, received null » ;
  - après : aucun `PATCH`, toast « Années d’expérience invalides (doit être un nombre entier entre 0 et 70) »
    ou « Rayon d’intervention invalide (doit être entre 1 et 100 km) ».
  - Valeurs relues après les essais : `approved`, 0 an, 10 km, inchangées.

## 70. Tarifs du coach : le « Coaching individuel » fixe enfin le montant payé, dans les bornes du paiement — 10 décembre 2026

**Constat :**

- Un coach définit ses tarifs dans « Disponibilités » → « Tarifs des Services » (`PractitionerRatesSection`), sous
  les types `coaching_individuel`, `consultation_domicile`, etc. À l'acceptation d'un rendez-vous, l'API cherche
  le tarif dont le type égale la spécialité du rendez-vous. Or la réservation depuis la recherche de coachs
  (`CoachSearch`) envoie toujours `coach_sportif` : aucun tarif ne correspond jamais.
- Le patient payait donc le montant par défaut de 10 000 XOF, quel que soit le tarif affiché au coach. Test e2e
  sur le code antérieur : tarif « Coaching individuel » à 25 000 XOF → paiement initié à 10 000 XOF.
- Le prix n'avait pas de plancher utile (`min(0)` côté API, `min="0"` côté front) : un tarif à 0 ou à 500 XOF
  était enregistré. Appliqué, il aurait été refusé par le paiement : 100 XOF minimum pour l'API, 1 000 XOF
  pour l'écran de paiement du patient.

**Décision.** Le tarif `coaching_individuel` est celui d'un rendez-vous individuel réservé auprès d'un coach.
Un tarif dont le type égale la spécialité garde la priorité ; à défaut, la règle existante (table `services`,
puis montant par défaut) s'applique. Un tarif est payé tel quel par Mobile Money : ses bornes sont celles du
paiement d'un rendez-vous par le patient, de 1 000 à 1 000 000 XOF, entier. Les tarifs déjà enregistrés ne
sont pas modifiés, aucun changement SQL.

**Correction :**

- API :
  - `appointments.service.ts` (acceptation) : sans tarif pour la spécialité, le tarif `COACH_INDIVIDUAL_RATE`
    du coach est appliqué ;
  - `practitioners.dto.ts` : `basePrice` est un entier de `MIN_RATE_PRICE` (1 000) à `MAX_RATE_PRICE`
    (1 000 000), avec le message « Prix invalide (doit être un nombre entier entre 1 000 et 1 000 000 XOF) ».
- Front :
  - `lib/practitioner-rates.ts` (nouveau) : mêmes bornes et message, et `ratePriceError` ;
  - `PractitionerRatesSection` :
    - le champ prix porte `min`, `max`, `step=1` et `inputMode="numeric"` ;
    - un prix hors bornes est signalé sur le champ, sans envoi ;
    - un refus de l'API laisse la saisie ouverte, au lieu d'une promesse rejetée non gérée ;
    - la description indique que « Coaching Individuel » fixe le montant payé par le patient.

**Preuves :**

- `api/test/appointments-payments.e2e-spec.ts`, nouveau test, avec un coach dont le KYC est approuvé :
  - 0, 999, 1 000 001 et 1 500,5 XOF reçoivent 400 avec le message ;
  - un tarif « Coaching individuel » à 25 000 XOF est enregistré ;
  - le patient réserve avec la spécialité `coach_sportif` ;
  - à l'acceptation, le paiement est initié à 25 000 XOF.
  - Sur le code antérieur, le test échoue : tarif à 0 accepté (201), puis paiement à 10 000 XOF.
  - Le nettoyage de la suite couvre désormais les soldes et comptes du coach.
- `api/test/practitioners.e2e-spec.ts` : les contrôles d'accès sur `PATCH /me/rates/:id` envoient 2 000 XOF au
  lieu de 1. Une valeur hors bornes serait refusée par la validation (400) avant le contrôle de propriété (404).
- `src/lib/__tests__/practitioner-rates.test.ts` (nouveau, 10 cas) et
  `src/components/__tests__/PractitionerRatesSection.test.tsx` (nouveau, 4 tests) : description, prix à
  500 XOF refusé sans appel, prix valide envoyé, saisie conservée après un refus. Les 2 premiers tests
  échouent sur le composant antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 349 tests ok (361 après fusion de main et des §68-69), `npm run lint` ok,
  `npm run build` ok ; Playwright Chromium (`npx playwright test --project chromium --trace off`) 40/40.
- API (`api/`) : `npm run typecheck` ok, `npm test -- --runInBand` 212 tests ok (222 après fusion du §69), `npm run lint` ok,
  `npm run build` ok ; `npm run test:e2e` complet sur `domicares_e2e` : 178 ok, 5 sautés (essais S3, sans
  MinIO local ; joués par la CI).
- Chromium à 390 px, preview et API locales, coach de recette, onglet Disponibilités, tarif « Coaching
  Individuel » à 500 XOF :
  - avant (origin/main) : enregistré (`practitioner_rates` : `coaching_individuel|500|60`), puis supprimé ;
  - après : le navigateur bloque l'envoi (minimum 1 000), aucun `POST`, et la description du tarif appliqué
    s'affiche.
  - La table `practitioner_rates` de la base de recette est revenue à 0 ligne.

## 71. Remboursements : un paiement partiellement remboursé propose son restant, plus son montant initial — 10 décembre 2026

**Constat :**

- L'écran « Finance » → « Remboursements » (`RefundsSection`) liste aussi les paiements `partially_refunded`.
  Pour ceux-ci, la fenêtre affichait « Montant Maximum » avec le montant initial du paiement, le pré-remplissait,
  et le contrôle du front ne bornait que par ce montant.
- L'API, elle, refuse tout montant supérieur au restant remboursable (`FinanceService.refund`).
- Reproduit en local : paiement de 15 000 XOF déjà remboursé de 10 000 XOF. La fenêtre propose 15 000 XOF ;
  envoyés par le canal manuel, l'API répond 400 « Le montant ne peut pas dépasser 5 000 XOF ». L'administrateur
  devait deviner le restant, que l'écran n'affichait nulle part.

**Correction :**

- API (`FinanceService.listPayments`) : chaque ligne de `GET /admin/finance/payments` porte `refunded_amount`, la
  somme des remboursements `completed`. C'est la même règle que `refundContext`, utilisée pour le plafond. Le champ
  est ajouté sans modifier les autres ; aucun changement SQL.
- Front (`RefundsSection`) : le restant (`amount - refunded_amount`) est pré-rempli, sert de `max` au champ et de
  plafond au contrôle avant envoi. Le libellé l'indique, avec « déjà remboursé : … XOF », et la liste affiche le
  montant déjà remboursé sous le montant du paiement.

**Preuves :**

- `api/test/group-sessions-finance.e2e-spec.ts` : après les remboursements du paiement `p1` (confirmés, refusés
  et en attente), `refunded_amount` vaut la somme des seuls remboursements confirmés. Toutes les lignes portent
  ce champ numérique. Sur le code antérieur, la valeur est absente (`undefined` au lieu de 10 000).
- `src/components/__tests__/AdminRowDialogs.test.tsx`, nouveau test : paiement de 15 000 XOF remboursé de
  10 000. La liste affiche « Déjà remboursé : 10 000 XOF » ; la fenêtre affiche « Montant Maximum: 5 000 XOF
  (déjà remboursé : 10 000 XOF) », pré-remplit 5 000 avec `max=5000` ; 6 000 XOF est refusé sans appel à
  l'API. Ce test échoue sur le composant antérieur.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 348 tests ok (362 après fusion de main et du §70), `npm run lint` ok,
  `npm run build` ok ; Playwright Chromium (`npx playwright test --project chromium --trace off`) 40/40.
- API (`api/`) : `npm run typecheck` ok, `npm test -- --runInBand` 222 tests ok, `npm run lint` ok,
  `npm run build` ok ; `npm run test:e2e` complet sur `domicares_e2e` : 177 ok, 5 sautés (essais S3, sans
  MinIO local ; joués par la CI).
- Chromium à 1280 px, preview et API locales, administrateur de recette. Données temporaires : un paiement de
  15 000 XOF `partially_refunded` avec un remboursement confirmé de 10 000 XOF, insérés pour l'essai puis
  supprimés.
  - Avant (origin/main) : « Montant Maximum: 15 000 XOF », 15 000 pré-rempli et envoyé.
  - Après : « Montant Maximum: 5 000 XOF (déjà remboursé : 10 000 XOF) », 5 000 pré-rempli et envoyé.
  - Dans les deux cas, l'API refuse ensuite le canal FedaPay, car ce paiement d'essai n'a pas de transaction.
    Le 400 « ne peut pas dépasser 5 000 XOF » a été obtenu par le canal manuel sur l'API antérieure.
  - Après l'essai, la base de recette compte 0 paiement, 0 remboursement et aucune entrée d'audit liée.

## 72. Console du navigateur : plus de données de paiement ni d'abonnement push en production — 10 décembre 2026

**Constat :**

- Une partie des journaux de mise au point est déjà réservée au développement (`if (import.meta.env.DEV)`, par
  exemple dans `NewAppointmentDialog`). Une autre ne l'était pas.
- Le build de production d'origin/main contient 46 `console.log` applicatifs (hors bibliothèques), qui écrivent
  dans la console du navigateur de l'utilisateur :
  - « FedaPay onComplete » avec l'objet renvoyé par FedaPay, et « Payment transaction created successfully »
    avec la transaction et son montant (`FedaPayWidget`, `GroupSessionPaymentWidget`,
    `RetryGroupSessionPaymentWidget`) ;
  - « Push subscription » avec l'abonnement push : point d'accès et clés de l'appareil (`push-notifications.ts`) ;
  - identifiants de rendez-vous, de paiement et d'inscription (`AppointmentsTab`, `PatientDashboard`,
    `PractitionerSignup`, `registration-recovery.ts`).
- Sur un poste partagé ou avec une extension qui lit la console, ces données restent visibles après la session.
  Reproduit dans Chromium sur le build d'origin/main : l'activation des notifications push par le patient de
  recette écrit « Notification permission: granted » puis « Service Worker registered ».

**Correction.** `lib/dev-log.ts` (nouveau) : `devLog` reprend la garde existante (`import.meta.env.DEV`). Les
appels non gardés des 10 fichiers concernés passent par `devLog`. Les `console.error` restent : ils signalent les
erreurs. Aucun changement de comportement, d'API ni de données.

**Preuves :**

- `src/lib/__tests__/dev-log.test.ts` (nouveau, 2 tests) : `devLog` écrit en développement et reste muet
  hors développement (`vi.stubEnv('DEV', false)`).
- Build de production :
  - avant (origin/main) : 46 `console.log` applicatifs ;
  - après : aucun ; les 3 restants appartiennent à la bibliothèque `jspdf-autotable`.
  - Dans le code, il reste 19 `console.log`, tous sous `import.meta.env.DEV`.
- Chromium à 390 px, preview et API locales, patient de recette, permission de notification accordée, clic sur
  « Activer les notifications push » :
  - avant : « Notification permission: granted » et « Service Worker registered » dans la console ;
  - après : aucun journal. L'erreur « Notifications push non configurées sur le serveur » reste affichée, car
    il n'y a pas de clés VAPID en local.
  - Aucun abonnement enregistré (`push_subscriptions` : 0 ligne).
  - Le parcours des onglets des tableaux de bord patient (13), praticien (14) et coach (8) n'écrit aucun
    `console.log`, ni avant ni après.
- Front : `npx tsc --noEmit -p tsconfig.app.json` ok, `npm test` 363 tests ok (364 après fusion de main et du §71), `npm run lint` ok,
  `npm run build` ok ; Playwright Chromium (`npx playwright test --project chromium --trace off`) 40/40.
  L'API n'est pas modifiée.

## 73. Disponibilités : une modification de créneau suit les règles de l'ajout, y compris en simultané — 10 décembre 2026

**Constat :**

- L'ajout d'un créneau (`POST /practitioners/me/availability`) refuse une heure de fin avant le début (400) et
  un chevauchement avec un créneau du même jour (409).
- La modification (`PATCH /practitioners/me/availability/:id`, utilisée par `useUpdateAvailability` et ouverte
  aux clients mobiles) ne contrôlait rien : ni l'ordre des heures, ni le chevauchement. La table n'a pas de
  contrainte qui s'y oppose (seul le créneau identique est unique).
- Reproduit avec le praticien de recette, dans Chromium sur la preview et l'API d'origin/main :
  - deux créneaux du vendredi, 08:00-10:00 et 14:00-16:00 ;
  - `PATCH { endTime: '13:00' }` sur le second : 200, la liste affiche « 14:00 - 13:00 ». Le total d'heures
    de la semaine compte alors une durée négative, et la recherche de praticien disponible ne le trouve plus ;
  - `PATCH { endTime: '15:00' }` sur le premier : 200, deux créneaux du même jour se chevauchent.
- L'ajout contrôlait le chevauchement par une lecture, puis insérait dans une autre transaction. Deux ajouts
  simultanés passaient tous deux le contrôle. Sur origin/main, quatre ajouts simultanés qui se chevauchent
  tous ont enregistré trois créneaux (201, 201, 201, 409).

**Correction :**

- `api/src/practitioners/schedule.service.ts` :
  - ajout et modification prennent un verrou transactionnel par praticien (`pg_advisory_xact_lock`, comme les
    jetons et les fichiers), contrôlent le chevauchement et écrivent dans la même transaction ;
  - la modification calcule le créneau résultant (heures envoyées, sinon heures enregistrées), puis :
    - refuse une fin qui n'est pas après le début (400, même message qu'à l'ajout) ;
    - refuse un chevauchement avec un autre créneau du même jour (409, même message) ;
    - ne compare pas le créneau à lui-même, et des créneaux qui se touchent restent permis.
- `practitioners.dto.ts` : le message d'ordre est partagé (`AVAILABILITY_ORDER_MESSAGE`). Le schéma de
  modification vérifie l'ordre quand les deux heures sont envoyées.
- Front et schéma SQL inchangés : routes, réponses et messages restent ceux de l'ajout.

**Preuves :**

- `api/test/practitioners.e2e-spec.ts`, deux tests ajoutés :
  - modification : fin avant le début avec une seule heure envoyée (400 pour chacune) ou les deux (400) ;
    chevauchement 409, sans écriture ; extension du créneau sur lui-même jusqu'au créneau voisin : 200 ;
  - quatre ajouts simultanés (`Promise.all`) qui se chevauchent tous : un 201, trois 409, une ligne en base.
  - Sur origin/main, le fichier complet échoue :
    - modification : 200 au lieu de 400 ;
    - ajouts simultanés : [201, 201, 201, 409] dans une des deux exécutions. La course n'apparaît pas à chaque
      fois.
  - Avec la correction : 17/17, trois exécutions consécutives.
- Chromium à 390 px, preview et API locales, praticien de recette, onglet Disponibilités, fenêtre « Ajouter un
  créneau » :
  - les ajouts 08:00-10:00 et 14:00-16:00 du vendredi : 201 avant comme après. L'ajout de 09:00-11:00 :
    409 et toast « Ce créneau chevauche une disponibilité existante », avant comme après ;
  - `PATCH` fin 13:00 : avant 200, après 400 ;
  - `PATCH` fin 15:00 : avant 200, après 409 ;
  - liste rechargée : avant « 08:00 - 15:00, 14:00 - 13:00 » ; après « 08:00 - 10:00, 14:00 - 16:00 ».
  - Créneaux de test supprimés : les trois créneaux initiaux du praticien de recette sont inchangés.
- API : `npm run typecheck` ok, `npm test -- --runInBand` 222 tests ok, `npm run build` ok, lint ok.
  `npm run test:e2e` sur `domicares_e2e` : 180 tests ok, 5 sautés (MinIO absent).
  Le front n'est pas modifié.

## 74. Exceptions de planning : une seule par date, et le refus est expliqué — 10 décembre 2026

**Constat :**

- Une exception de planning (`practitioner_exceptions`) dit si le praticien est disponible ou non un jour donné,
  en dehors de ses créneaux hebdomadaires. Ni la table ni l'API n'empêchaient deux exceptions pour la même
  date. La table n'a ni contrainte unique, ni index sur (praticien, date).
- Reproduit avec le praticien de recette, dans Chromium sur la preview et l'API d'origin/main : « Ajouter une
  exception » pour le 1er mars 2027, d'abord « Indisponibilité », puis « Disponibilité exceptionnelle ».
  - Deux 201 et deux toasts « Exception ajoutée ».
  - Deux lignes contradictoires en base. La route publique `GET /practitioners/:id/exceptions` renvoie les
    deux (`is_available` : false et true).
  - La recherche de praticien disponible retient la première ligne renvoyée par la base, sans ordre défini.
    Le tableau de bord retient la dernière.
- `AddExceptionDialog` prévoyait un message « Exception déjà existante » sur une erreur de contrainte unique
  (texte `23505`, « duplicate »…). L'API ne renvoie jamais ce texte : le message ne s'affichait pas. Tout autre
  refus de l'API, par exemple un motif trop long, était remplacé par « Impossible d'ajouter l'exception ».

**Correction :**

- `api/src/practitioners/schedule.service.ts` : `addException` refuse une seconde exception pour la même date.
  Réponse 409 : « Une exception existe déjà pour cette date : supprimez-la avant d'en ajouter une autre ».
  - Contrôle et insertion se font dans la même transaction, sous un verrou par praticien
    (`pg_advisory_xact_lock`, comme les créneaux du §73).
  - Pas de contrainte SQL ajoutée. Une contrainte échouerait sur une base qui contient déjà des doublons, et
    sa mise en place demanderait une procédure de dédoublonnage. La base de recette locale n'en contient aucun.
    La base de production n'a pas été vérifiée.
- `src/components/AddExceptionDialog.tsx` :
  - un 409 (`ApiError`) affiche « Exception déjà existante » avec la date en toutes lettres, et la fenêtre
    reste ouverte ;
  - les autres refus affichent le message de l'API (`errorMessage`) ;
  - la date du champ est lue en heure locale.

**Preuves :**

- `api/test/practitioners.e2e-spec.ts`, nouveau test :
  - une exception, puis une exception contraire à la même date : 409, une seule ligne en base ;
  - après suppression, la date accepte une nouvelle exception ;
  - quatre ajouts simultanés sur une autre date : un 201, trois 409, une ligne en base.
  - Sur origin/main, le fichier échoue (201 au lieu de 409, deux exécutions). Avec la correction : 18/18, trois
    exécutions consécutives.
- `src/components/__tests__/MutationErrorMessages.test.tsx`, deux tests :
  - 409 : « Exception déjà existante » et « … le samedi 14 février 2099 », fenêtre ouverte ;
  - 400 : « Données invalides : Trop long », sans le texte générique.
  - Les deux échouent sur le composant d'origin/main.
- Chromium à 390 px, fuseau Africa/Porto-Novo, preview et API locales, praticien de recette, onglet
  Disponibilités, mêmes deux ajouts pour le 1er mars 2027 :
  - avant : 201 puis 201, deux toasts « Exception ajoutée », deux lignes contradictoires ;
  - après : 201 puis 409, toast « Exception déjà existante — Une exception existe déjà pour le lundi 1 mars
    2027 », fenêtre ouverte, une seule ligne (« Congé », indisponible).
  - Les exceptions de test sont supprimées. Les deux exceptions initiales du praticien de recette sont
    inchangées.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 366 tests ok ;
  - `npm run lint` ok, `npm run build` ok ;
  - Playwright Chromium : 40/40.
- API :
  - `npm test -- --runInBand` : 222 tests ok ;
  - `npm run build` ok ;
  - `npm run test:e2e` sur `domicares_e2e` : 181 tests ok, 5 sautés (MinIO absent).

## 75. Export ICS du planning : fichier conforme, indisponibilités d'une journée entière, motif intact — 10 décembre 2026

**Constat.** Le bouton « Exporter ICS » de l'onglet Disponibilités produisait un fichier qui ne respectait pas la
norme iCalendar (RFC 5545). Le fichier est généré dans le navigateur.

- Les lignes étaient séparées par LF (`\n`) au lieu de CRLF (§3.1), et n'étaient pas pliées à 75 octets.
- Une journée d'indisponibilité avait `DTEND` égal à `DTSTART`. Or `DTEND` est exclusif : l'événement durait
  zéro jour (§3.6.1). Certains agendas le rejettent ou ne l'affichent pas.
- Le motif n'était pas échappé (§3.3.11) :
  - une virgule ou un point-virgule changeait sa lecture ;
  - un retour à la ligne coupait la propriété ;
  - la suite du motif devenait une ligne parasite. Un motif contenant `END:VEVENT` fermait donc l'événement.
- Les dates « AAAA-MM-JJ » des exceptions étaient lues en UTC (`new Date('2027-03-01')`). C'était le cas pour
  l'export, les marqueurs du calendrier, la liste des exceptions et le compteur « à venir ».
- Les créneaux désactivés (`is_active = false`) étaient exportés, alors que la recherche de praticien les ignore.

Reproduit dans Chromium, fuseau Africa/Porto-Novo, sur la preview et l'API d'origin/main.

- Praticien de recette : exception ajoutée le lundi 28 décembre 2026, motif « Congé, formation » puis
  « Suite; jour 2 » sur une seconde ligne, puis export.
- Le fichier, relu avec `icalendar` 7.3.3 (Python, environnement isolé), donne :
  - 122 sauts de ligne LF isolés et une ligne de plus de 75 octets ;
  - 3 indisponibilités sur 13 événements avec `DTEND` égal à `DTSTART` (28 décembre, 5 et 12 janvier) ;
  - le motif relu se réduit à « Congé, formation » : la seconde ligne est perdue.

**Correction :**

- `src/lib/availability-ics.ts` (nouveau) : `buildAvailabilityIcs` produit le fichier sans effet de bord.
  - CRLF et lignes pliées à 75 octets, sans couper un caractère accentué.
  - Texte échappé (`\`, `;`, `,`, retours à la ligne).
  - Journée d'indisponibilité de `DTSTART` au lendemain, y compris en fin de mois.
  - Créneaux ignorés :
    - désactivés ;
    - sur un jour d'indisponibilité ;
    - dont la fin n'est pas après le début (comptés comme ignorés, comme les heures illisibles).
  - `parseDateOnly` lit une date « AAAA-MM-JJ » en heure locale.
- `AvailabilitySection` :
  - l'export appelle `buildAvailabilityIcs` ; les `console.warn` des créneaux illisibles sont retirés, le
    toast « avec avertissement » les compte toujours ;
  - les marqueurs du calendrier, la liste des exceptions et le compteur des exceptions à venir lisent la date
    en heure locale. Le compteur inclut désormais une exception du jour même.
- API et données inchangées.

**Preuves :**

- `src/lib/__tests__/availability-ics.test.ts` (nouveau, 7 tests) : CRLF, `DTEND` au lendemain d'un
  28 février, échappement (un `END:VEVENT` dans le motif ne ferme plus l'événement), pliage d'un nom long et
  accentué, créneaux ignorés, date locale.
- Même parcours Chromium après correction :
  - aucun LF isolé, aucune ligne de plus de 75 octets ;
  - 13 événements, aucun avec `DTEND` inférieur ou égal à `DTSTART` ;
  - le motif relu est « Congé, formation\nSuite; jour 2 », sans propriété parasite ;
  - aucun créneau exporté le 28 décembre.
  - Les exceptions de test sont supprimées. Les deux exceptions initiales du praticien de recette sont
    inchangées.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 371 tests ok (373 après fusion de main et du §74) ;
  - `npm run lint` ok, `npm run build` ok ;
  - Playwright Chromium : 40/40.
- L'API n'est pas modifiée.
- Non vérifié : import du fichier dans Google Agenda, Outlook ou Apple Calendrier. La conformité est établie
  par la relecture du fichier avec `icalendar`.

## 76. Tarifs : un seul par service, donc un seul montant possible à l'acceptation — 10 décembre 2026

**Constat :**

- À l'acceptation d'un rendez-vous, le montant payé est le tarif du praticien pour le service du rendez-vous.
  Pour un coach, c'est le tarif « Coaching individuel » (`appointments.service.ts`, §70). La requête prend la
  première ligne trouvée, sans ordre défini.
- Rien n'empêchait deux tarifs pour le même service :
  - ni la table `practitioner_rates` (pas de contrainte unique) ;
  - ni `POST /practitioners/me/rates` ;
  - ni `PATCH`, qui permet aussi de renommer un tarif vers un service déjà tarifé ;
  - ni l'écran « Tarifs des Services », qui proposait tous les services à chaque ajout.
  Le montant demandé au patient dépendait alors de la ligne renvoyée par PostgreSQL.
- Reproduit dans Chromium à 390 px sur la preview et l'API d'origin/main, avec le coach de recette :
  - ajouts de « Coaching Individuel » à 20 000, puis 30 000 XOF par la fenêtre, puis 9 000 XOF par `POST` : trois
    201 ;
  - la liste affiche les trois tarifs ; trois lignes en base.

**Correction :**

- `api/src/practitioners/schedule.service.ts` :
  - `addRate` et `updateRate` refusent un service déjà tarifé. Réponse 409 : « Un tarif existe déjà pour ce
    service : modifiez-le plutôt que d'en ajouter un autre » ;
  - contrôle et écriture dans la même transaction, sous un verrou par praticien (`pg_advisory_xact_lock`, comme
    les §73 et §74) ;
  - la modification d'un tarif sans changer de service reste permise.
- `PractitionerRatesSection` :
  - l'ajout ne propose que les services sans tarif ; la modification propose aussi le service du tarif ;
  - quand tous les services ont un tarif, « Ajouter un tarif » est désactivé et une phrase invite à modifier un
    tarif existant ;
  - le 409 éventuel reste affiché par le hook, comme les autres erreurs.
- Pas de contrainte SQL : une base qui contient déjà des doublons devrait d'abord être dédoublonnée. Le choix
  du tarif à l'acceptation n'est pas modifié.

**Preuves :**

- `api/test/practitioners.e2e-spec.ts`, nouveau test :
  - second tarif pour un service : 409, une ligne ;
  - `PATCH` vers un service déjà tarifé : 409, rien n'est modifié ;
  - `PATCH` du prix en gardant son service : 200 ;
  - quatre ajouts simultanés du même service : un 201, trois 409, une ligne.
  - Sur origin/main, le fichier échoue (201 au lieu de 409, deux exécutions). Avec la correction : 19/19, trois
    exécutions consécutives.
- `src/components/__tests__/PractitionerRatesSection.test.tsx`, deux tests :
  - les options de l'ajout excluent les services tarifés ;
  - la modification garde le service du tarif ;
  - tous les services tarifés : bouton désactivé avec sa description.
  - Les deux échouent sur le composant d'origin/main.
- Même parcours Chromium après correction :
  - premier ajout 201 ;
  - à la deuxième ouverture, « Coaching Individuel » n'est plus proposé ;
  - `POST` direct : 409 ;
  - la liste affiche un seul tarif (20 000 XOF), une seule ligne en base.
  - Tarifs de test supprimés : le coach de recette revient à 0 tarif, comme avant le test.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 375 tests ok ;
  - `npm run lint` ok, `npm run build` ok ;
  - Playwright Chromium : 40/40.
- API :
  - `npm test -- --runInBand` : 222 tests ok ;
  - `npm run build` ok ;
  - `npm run test:e2e` sur `domicares_e2e` : 182 tests ok, 5 sautés (MinIO absent).
- À vérifier en production : l'absence de doublons existants. Requête :
  `select practitioner_id, service_type, count(*) from practitioner_rates group by 1, 2 having count(*) > 1`.
  La correction n'en crée plus, mais ne supprime pas ceux qui existeraient.

## 77. Séances de groupe : capacité tenue quand le coach la réduit pendant une inscription — 10 décembre 2026

**Constat.** L'inscription à une séance de groupe (`register`) verrouillait la séance (`for update`) avant de
compter les places. Deux écarts laissaient pourtant passer un inscrit au-delà de la capacité :

- L'inscription lisait la séance (statut, capacité) dans `assertRegistrable`, **avant** de prendre le verrou.
  Après l'attente du verrou, elle comparait les inscrits à une capacité périmée.
- La modification par le coach (`PATCH /group-sessions/:id`, via `ownSession`) ne verrouillait pas la séance.
  Elle comptait les inscrits, puis écrivait la nouvelle capacité. Une inscription validée entre les deux
  n'était pas vue. La confirmation, l'annulation et la clôture lisaient aussi la séance sans verrou.

Reproduit en e2e sur origin/main, avec un recouvrement réel. Une transaction du test tient le verrou de la
séance. La requête se bloque dessus (attente constatée dans `pg_stat_activity`). La transaction change alors la
séance et valide.

- Réduction de la capacité de 3 à 1 pendant qu'un deuxième inscrit est validé : 200. La séance garde 2 inscrits
  pour une capacité de 1.
- Inscription pendant que la capacité passe de 3 à 2, avec 2 inscrits : 201. Trois inscrits pour 2 places, et
  un paiement FedaPay créé pour la place en trop.
- Inscription pendant l'annulation : **déjà rattrapée** sur origin/main.
  - La création du paiement relit la séance et refuse (400 « Cette séance a été annulée »).
  - L'inscription est ensuite retirée.
  - Ce cas n'était pas un défaut. Le test le garde comme non-régression.

**Correction.** `api/src/group-sessions/group-sessions.service.ts` :

- `assertRegistrable` lit la séance avec `FOR UPDATE`. Le statut et la capacité sont lus une fois le verrou
  obtenu.
  - Le verrou séparé de `register` est retiré.
  - `retryPayment` passe par le même chemin.
- `ownSession` (modification, confirmation, annulation, clôture) lit aussi la séance avec `FOR UPDATE`. Le
  comptage des inscrits fait ensuite ne bouge plus jusqu'au COMMIT.
- Pas de changement de route, de message, de schéma SQL ni de front. Une inscription sur une séance annulée
  s'arrête dès la lecture de la séance, avec le message existant « Cette séance a été annulée. ».

**Preuves :**

- `api/test/group-sessions-finance.e2e-spec.ts`, bloc « concurrence sur une séance (§77) », 3 tests :
  - réduction pendant une inscription : 400 « Impossible de réduire la capacité sous le nombre d'inscrits (2) »,
    capacité inchangée ;
  - inscription pendant une réduction : 409 « Séance complète », aucune inscription ;
  - inscription pendant l'annulation : 400, ni inscription ni paiement.
  - Sur origin/main, deux exécutions :
    - réduction : 200 au lieu de 400 ;
    - inscription : 201 au lieu de 409 ;
    - le troisième test échoue par contrecoup : le patient est déjà inscrit par le deuxième, d'où un 409.
  - Avec la correction : 17/17, trois exécutions consécutives.
- API :
  - `npm run typecheck` ok ;
  - `npm test -- --runInBand` : 222 tests ok ;
  - `npm run build` ok, lint ok ;
  - `npm run test:e2e` sur `domicares_e2e` : 185 tests ok, 5 sautés (MinIO absent).
- Recette navigateur : `npm run test:recette -- --project chromium` (API et PostgreSQL locaux, base
  `domicares_e2e`) : 17/17. Elle ne couvre pas spécifiquement les séances de groupe.
- Le front n'est pas modifié. Il n'y a pas de comparaison avant/après dans le navigateur : ces courses ne se
  provoquent pas depuis l'interface sans contrôler l'ordre des transactions. Les tests e2e le font.

## 78. Carte Mapbox : feuille de style unique, jeton public seul accepté, état réel affiché — 10 décembre 2026

**Constat (relecture de l'intégration de la carte) :**

- Le jeton suit une seule variable du VPS, `MAPBOX_TOKEN` : l'API la sert par `GET /config/public`
  (`mapboxToken`), et `docker-compose.yml` l'intègre au bundle web au build (`VITE_MAPBOX_TOKEN`). Les écrans
  prennent le jeton du build, sinon celui de l'API. Sans jeton, ils affichent un repli sans planter.
- `LazyPractitionerMap` ajoutait au chargement du module une feuille `mapbox-gl.css` **v3.0.1** depuis le CDN
  Mapbox. `PractitionerMap` importe déjà celle du paquet installé (3.32.0) : double chargement, deux versions
  différentes, requête externe non couverte par le cache PWA.
- `LocationSection` (bouton « Obtenir ma position GPS actuelle ») ne lisait que `VITE_MAPBOX_TOKEN`. Sur une
  image web construite sans jeton, la carte fonctionnait par l'API, mais l'adresse n'était jamais retrouvée,
  sans message d'erreur.
- Administration, onglet API : badge « Opérationnel » écrit en dur, et un dialogue renvoyant à « l'outil de
  gestion des secrets du projet » (héritage Lovable/Supabase) en citant `VITE_MAPBOX_TOKEN`.
- `MAPBOX_TOKEN` acceptait n'importe quelle chaîne : un jeton secret `sk.…` aurait été publié par
  `/config/public` et dans le bundle.

**Correction :**

- `src/components/LazyPractitionerMap.tsx` : injection de la feuille CDN retirée. Seul reste l'import du paquet.
- `src/lib/mapbox-token.ts` (nouveau) : `resolveMapboxToken` prend le jeton du build, sinon celui de
  `/config/public`. Clé de cache `['public-config']`, partagée avec `PractitionerTracking`.
  - `LocationSection` l'utilise pour le géocodage inverse ; le jeton est encodé dans l'URL.
- `src/components/admin/ApiManagementSection.tsx` : badge « Jeton configuré » / « Non configuré » selon le jeton
  réellement disponible. Le dialogue indique l'état côté API et côté build, et la procédure réelle :
  `MAPBOX_TOKEN` dans `deploy/vps/.env` (jeton `pk.`), redémarrage de `api`, reconstruction de `web`,
  restriction du jeton aux URL du site dans le tableau de bord Mapbox.
- `api/src/config/config.schema.ts` : `MAPBOX_TOKEN` vide ou blanc vaut « absent » (comme avant pour
  `MAPBOX_TOKEN=`). Toute autre valeur doit commencer par `pk.`, sinon l'API refuse de démarrer
  (« MAPBOX_TOKEN doit être un jeton public Mapbox »). Espaces de bord retirés.
- `deploy/vps/.env.example` : commentaire sur le jeton public, la reconstruction de `web` et le refus de `sk.`.
- Routes, structure de `/config/public` et composants de carte inchangés.

**À vérifier avant le déploiement :** la valeur de `MAPBOX_TOKEN` sur le VPS (recette et production) doit
commencer par `pk.`. Sinon, l'API ne démarre plus. Contrôle après déploiement :
`curl -s https://domicares.life/api/config/public` doit renvoyer `"mapboxToken":"pk.…"`.

**Preuves :**

- `api/src/config/config.schema.spec.ts` : 3 tests ajoutés (vide ou blanc = absent, `pk.` accepté et nettoyé,
  `sk.` et valeur quelconque refusés).
- `api/test/practitioners.e2e-spec.ts` : `mapboxToken` de `/config/public` vaut `null` ou commence par `pk.`.
- `src/lib/__tests__/mapbox-token.test.ts` (nouveau, 3 tests) : jeton du build sans appel réseau ; repli sur
  l'API avec une seule requête (cache partagé) ; `null` sans jeton.
- `src/components/__tests__/PractitionerProfileForms.test.tsx` : sans jeton au build, le bouton GPS retrouve
  l'adresse avec le jeton de l'API, et l'enregistrement l'envoie. Ce test échoue sur le code d'avant.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 377 tests ok ;
  - `npm run lint` ok, `npm run build` ok ;
  - la feuille CDN `mapbox-gl-js/v3` n'apparaît plus dans `dist/`.
- API :
  - `npm run typecheck` ok ;
  - `npm test -- --runInBand` : 225 tests ok ;
  - `npm run build` ok.
- e2e sur une base locale dédiée (PostgreSQL 16, `domicares_e2e_mapbox`) :
  - `test/practitioners.e2e-spec.ts` et `test/academy-catalog.e2e-spec.ts` : 26/26 sans jeton ;
  - `practitioners` : 18/18 avec `MAPBOX_TOKEN=pk.e2e` ;
  - avec `MAPBOX_TOKEN=sk.secret`, l'API refuse de démarrer avec le message attendu.
- Non vérifié : rendu de la carte dans un navigateur avec un vrai jeton (aucun jeton dans ce conteneur) ; valeur
  du jeton sur le VPS ; restriction d'URL dans le tableau de bord Mapbox.

## 79. Configuration publique : une seule requête et une seule entrée de cache pour tous les écrans — 10 décembre 2026

**Constat (suite du §78) :**

- `GET /config/public` était lu sous quatre formes :
  - `['enabled-features']` (accueil, 30 min) ;
  - `['mapbox-token']` (recherche de praticien, 24 h, même si le jeton était déjà dans le build) ;
  - `['public-config']` (suivi du praticien, Academy, administration) ;
  - un appel direct, hors cache, à chaque montage d'un `AddressSearchInput`. Le formulaire de rendez-vous,
    l'inscription ou l'ajout d'adresse refaisaient donc la requête à chaque ouverture.
- Les trois clés gardaient chacune leur copie de la même réponse, avec des durées de fraîcheur différentes.

**Correction (front seulement) :**

- `src/lib/public-config.ts` (nouveau) : type `PublicConfig`, clé unique `['public-config']`, fraîcheur
  commune de 5 minutes, `fetchPublicConfig`, `getEnvMapboxToken`.
  - 5 minutes : c'était la durée de l'Academy. Un drapeau modifié en administration apparaît sans recharger
    la page.
- `src/hooks/usePublicConfig.ts` (nouveau) :
  - `usePublicConfig(select)` ;
  - `useMapboxToken()` : jeton du build sans aucune requête, sinon jeton de l'API.
- Écrans branchés sur ces hooks :
  - `pages/Index.tsx` (fonctionnalités) ;
  - `pages/PractitionerSearch.tsx` et `PractitionerTracking.tsx` (`useMapboxToken`) ;
  - `hooks/useAcademy.ts` (`useAcademyEnabled`) ;
  - `admin/ApiManagementSection.tsx` ;
  - `AddressSearchInput.tsx` : mêmes messages « Configuration manquante » / « Erreur de configuration »,
    affichés une fois la configuration chargée ou en échec.
- `lib/mapbox-token.ts` (`resolveMapboxToken`, utilisé par `LocationSection`) lit la même entrée de cache.
- API, route et réponse inchangées.

**Preuves :**

- `src/hooks/__tests__/usePublicConfig.test.tsx` (nouveau, 3 tests) :
  - fonctionnalités, jeton Mapbox, Academy et deux champs d'adresse montés ensemble : **une seule** requête
    `/config/public`. Avant la correction, chaque champ d'adresse ajoutait la sienne ;
  - jeton intégré au build : aucune requête ;
  - aucun jeton : `null` une fois chargé.
- `AddressSearchInput.test.tsx` et `FieldErrors.test.tsx` montent le champ sous un `QueryClientProvider`, comme
  dans `App.tsx`.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 382 tests ok ;
  - `npm run lint` ok, `npm run build` ok ;
  - `npx playwright test --project chromium` : 40/40. Ces scénarios simulent `/api/config/public`.
- Non lancé localement : projets WebKit (iPhone, iPad) de `test:browser`, couverts par la CI.

## 80. Supervision : jeton Mapbox invalide ou non restreint détecté — 10 décembre 2026

**Constat :**

- Après le §78, contrôle sur la production :
  - `curl https://domicares.life/api/config/public` renvoyait un jeton `pk.` ;
  - Mapbox répondait `401 Not Authorized - Invalid Token`, avec ou sans `Referer`.
- Le jeton avait été supprimé ou régénéré dans le compte Mapbox. Carte des praticiens, suivi du trajet,
  recherche d'adresse et géocodage du praticien étaient hors service, et aucune sonde ne le signalait. La
  validation du §78 ne contrôle que le préfixe `pk.`.
- L'équipe a créé un nouveau jeton (accepté par Mapbox, HTTP 200). Il répondait aussi **200 sans `Referer`** :
  il n'était pas encore restreint aux URL du site, donc utilisable par n'importe quel site et facturé au compte.

**Correction :**

- `deploy/vps/supervision.sh`, mode `externe` : nouveau contrôle `mapbox`.
  - Il lit le jeton comme le navigateur (`GET /api/config/public`), puis demande à Mapbox le style chargé par la
    carte (`styles/v1/mapbox/streets-v12`).
  - Avec le `Referer` du site :
    - 200 → OK ;
    - 401 → KO « jeton refusé (supprimé ou régénéré) » ;
    - 403 → KO « ajouter l'URL aux restrictions ».
  - Jeton absent (`null`) : KO.
  - Mode `restreint` (défaut), même requête sans `Referer` : 403 → OK ; 200 → KO « jeton accepté hors du
    site ».
  - Réglage `SUPERVISION_MAPBOX` : `restreint` (défaut), `valide` (validité seule), `0` (non vérifié).
  - Le jeton n'est jamais écrit dans la sortie, qui part en alerte.
- `.github/workflows/supervision.yml` : variable de dépôt `SUPERVISION_MAPBOX` transmise aux sondes
  production et recette.
- Document 07 §14 : contrôle et variable ajoutés au tableau et à l'activation.

**Preuves :**

- `bash -n deploy/vps/supervision.sh` ok (`shellcheck` absent du conteneur).
- Faux `curl` placé dans le `PATH` (hors dépôt), qui simule l'API et Mapbox. Les 5 scénarios × 3 modes donnent
  le résultat attendu :
  - jeton restreint : OK, code 0 ;
  - jeton ouvert : KO en mode `restreint`, OK en mode `valide` ;
  - 401 et 403 : KO dans les deux modes ;
  - jeton `null` : KO ;
  - mode `0` : aucun contrôle.
  - Le jeton n'apparaît dans aucune sortie.
- Non vérifié par l'équipe : exécution réelle dans `supervision.yml` après fusion.

**Conséquence attendue :** tant que le nouveau jeton n'est pas restreint, la sonde externe de production est
KO (« jeton accepté hors du site ») et une alerte part au premier passage. Pour la faire repasser OK : ajouter
`https://domicares.life`, `https://www.domicares.life` et `https://staging.domicares.life` aux URL
restrictions du jeton.

## 81. Avis patients : note du praticien exacte et double envoi refusé proprement, même en simultané — 10 décembre 2026

**Constat.** Le dépôt d'un avis (`POST /reviews`) recalcule la note publique du praticien (`practitioners.rating`). Il le fait dans la
transaction de l'avis : il lit la moyenne des avis visibles, puis l'écrit. La modération d'un avis par un administrateur fait de même.
Rien n'ordonnait ces recalculs entre eux :

- Deux avis simultanés sur deux consultations du même praticien lisaient chacun une moyenne sans l'avis de l'autre, encore non validé.
  La dernière écriture gardait donc une note qui omettait un avis. Elle restait fausse jusqu'au recalcul suivant.
- Un double envoi du même avis (double clic, nouvel essai réseau) passait le contrôle « déjà évalué » des deux côtés. Le second butait
  ensuite sur la contrainte unique `reviews_appointment_id_key` : erreur serveur 500 au lieu du 409 prévu.

Reproduit en e2e sur origin/main, avec un recouvrement réel. Une transaction du test tient le verrou attendu et la requête se bloque
dessus (attente constatée dans `pg_stat_activity`) ; la transaction valide ensuite.

- **Note :** un avis 1/5 est en cours sur une autre consultation et un avis 5/5 arrive, avec un avis 3/5 déjà visible.
  - Moyenne attendue : 3.
  - Obtenu : 4 dans la réponse comme dans `practitioners.rating`, l'avis 1/5 étant omis.
- **Double envoi :** le second envoi reçoit 500 (violation d'unicité).

**Correction.** `api/src/reviews/reviews.service.ts` :

- `recomputeRating` verrouille la fiche du praticien (`FOR NO KEY UPDATE`) avant de lire la moyenne.
  - Les recalculs du même praticien, dépôt d'avis ou modération, passent donc l'un après l'autre. Chacun voit les avis validés avant lui.
  - `FOR NO KEY UPDATE` est le verrou que l'`UPDATE` prenait déjà. Il ne bloque pas les insertions des tables qui référencent le praticien.
- `create` lit le rendez-vous avec `FOR NO KEY UPDATE` : un second envoi attend le premier, voit son avis et reçoit 409
  « Vous avez déjà évalué ce rendez-vous ».
- Ordre des verrous : rendez-vous puis praticien. La modération ne verrouille que l'avis modifié puis le praticien, sans cycle.
- Pas de changement de route, de message, de schéma SQL ni de front.

Constat annexe, non traité dans ce lot : le front n'a pas d'écran de dépôt d'avis. `useCreateReview`
(`src/hooks/useReviews.ts`) n'est appelé nulle part. La route sert donc aux clients de l'API, et le double envoi par l'interface
n'est pas encore possible.

**Preuves :**

- `api/test/medical.e2e-spec.ts`, bloc « avis simultanés (§81) », 2 tests :
  - deux avis simultanés : note 3 dans la réponse et en base ;
  - double envoi : 409 avec le message attendu, un seul avis en base.
- Sur origin/main, les deux échouent : note 4 au lieu de 3, et 500 au lieu de 409. Avec la correction : 15/15, trois exécutions
  consécutives.
- API :
  - `npm run typecheck` ok ;
  - `npm test -- --runInBand` : 225 tests ok ;
  - `npm run build` ok, eslint ok sur les fichiers modifiés ;
  - `npm run test:e2e` sur `domicares_e2e` : 187 tests ok, 5 sautés (MinIO absent).
- Recette navigateur : `npm run test:recette -- --project chromium` (API et PostgreSQL locaux, base `domicares_e2e`) : 17/17.
  Elle ne couvre pas les avis.
- Le front n'est pas modifié. Il n'y a pas de comparaison avant/après dans le navigateur : aucun écran ne dépose d'avis.

## 82. Avis patients : le patient peut évaluer une consultation terminée depuis son historique — 10 décembre 2026

**Constat.** L'API accepte les avis (`POST /reviews`, §81), mais aucun écran ne permettait d'en déposer un. Le hook `useCreateReview`
(`src/hooks/useReviews.ts`) n'était appelé nulle part, depuis la toute première version du front. L'onglet « Mes évaluations » invitait
pourtant à « laisser un avis après vos consultations », et son bouton menait aux rendez-vous, où rien ne le permettait. Par conséquent :

- les profils publics des praticiens n'avaient d'avis que ceux insérés hors application ;
- la note `practitioners.rating` restait à 0.

Reproduit dans Chromium sur origin/main avec le patient de recette, dont la consultation du 7 décembre est terminée. L'onglet
Rendez-vous › Historique affiche la carte « Terminé » avec le seul bouton « Contacter » : zéro bouton « Laisser un avis ».

**Correction (front uniquement, route et hook existants) :**

- `src/components/ReviewDialog.tsx` (nouveau) : fenêtre « Évaluer la consultation ».
  - **Note :** cinq boutons radio natifs (étoiles), utilisables au clavier avec les flèches. Chaque nom est lisible (« 4 sur 5 —
    Satisfait ») et le libellé de la note est annoncé.
  - **Commentaire :** facultatif, limité à 2 000 caractères (limite de l'API), avec un compteur.
  - **Envoi :** « Publier mon avis » reste désactivé tant qu'aucune note n'est choisie, puis pendant l'envoi.
  - **Transparence :** la fenêtre indique que la note, le commentaire et le nom du patient seront visibles sur le profil public. La
    route publique renvoie bien `patient_name`.
  - **Erreurs :**
    - succès : toast « Merci pour votre avis » ;
    - 409 (déjà évalué ailleurs, ou consultation plus évaluable) : message de l'API, fenêtre fermée et liste des avis relue ;
    - autre erreur : message de l'API, fenêtre ouverte avec la saisie conservée.
- `AppointmentCard` : nouvelle propriété `reviewed`, pour le patient sur une consultation terminée.
  - `false` : bouton « Laisser un avis » ;
  - `true` : badge « Avis envoyé » ;
  - absente (avis pas encore chargés) : rien, plutôt qu'un bouton qui finirait en 409.
- `AppointmentsTab` (historique patient) : déduit `reviewed` des avis du patient (`GET /reviews/mine`, déjà utilisé par « Mes
  évaluations »).
- `useCreateReview` : un 409 relit aussi les avis, donc le bouton disparaît.

**Limite connue.** `GET /reviews/mine` renvoie les 50 derniers avis. Un patient qui en a plus de 50 peut voir le bouton sur une
consultation déjà évaluée. L'envoi reçoit alors 409, avec le message « Vous avez déjà évalué ce rendez-vous », et le bouton disparaît
après relecture.

**Preuves :**

- `src/components/__tests__/ReviewDialog.test.tsx`, 5 tests :
  - bouton seulement pour un patient, une consultation terminée et un avis non déposé ;
  - badge « Avis envoyé » quand l'avis existe ;
  - rien tant que les avis ne sont pas chargés ;
  - note obligatoire, envoi `{ appointmentId, rating, comment }` puis fermeture ;
  - commentaire vide envoyé à `null` ;
  - 409 : message de l'API et fermeture ;
  - autre erreur : saisie conservée.
  - Sur le code d'origin/main, les 5 échouent : ni bouton ni fenêtre. Avec la correction : 5/5.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 387 tests ok ;
  - `npm run lint` ok, `npm run build` ok ;
  - `npx playwright test --project chromium` : 40/40.
- Recette `--project chromium` (API et PostgreSQL locaux, base `domicares_e2e`) : 17/17.
- Comparaison avant/après dans Chromium : API réelle, base `domicares_rev`, patient de recette, 390 et 320 px.
  - **Avant (origin/main) :** 0 bouton « Laisser un avis » dans l'historique.
  - **Après, parcours complet :**
    - « Publier mon avis » désactivé sans note ;
    - note choisie au clavier (4/5 — Satisfait) et commentaire saisi ;
    - pas de débordement horizontal (dialogue 388/388 px, puis 318/318 px) ;
    - `POST /reviews` → 201, note du praticien 4 ;
    - le bouton disparaît au profit du badge « Avis envoyé » ;
    - un second envoi direct reçoit 409 « Vous avez déjà évalué ce rendez-vous » ;
    - l'avis apparaît dans « Mes évaluations ».
  - Le texte d'information de la fenêtre a été reformulé après cette passe ; les tests unitaires vérifient le texte final.
  - Données de recette remises en état : avis et notification supprimés, note du praticien remise à 0.
- L'API n'est pas modifiée.

## 83. Signalements : le patient retrouve son signalement, son statut et la réponse de l'équipe — 10 décembre 2026

**Constat.** Après une consultation, le patient peut signaler un problème depuis « Confirmer la consultation » (`POST /disputes`,
§51 et §55). Ensuite, plus aucun écran ne lui montrait ce signalement :

- l'API expose `GET /disputes` (litiges du déclarant ou des parties), mais le front ne l'appelait nulle part ;
- l'administration change le statut et saisit la résolution. Le patient en est prévenu par la notification « Mise à jour de votre
  litige », dont le lien est `/dashboard?tab=disputes`.
  - Aucun espace n'a d'onglet `disputes`. `useDashboardTab` retombe donc sur l'onglet par défaut (Rendez-vous).
  - La résolution n'était lisible que tronquée à 200 caractères dans le texte de la notification.

Reproduit dans Chromium sur origin/main, avec l'API réelle et la base `domicares_rev`. Le patient de recette signale un problème sur
sa consultation du 7 décembre, puis l'administrateur le marque « résolu » avec une résolution. Le clic sur la notification mène à
`/dashboard/patient?tab=disputes`, mais l'écran affiche les rendez-vous, sans aucune trace du signalement ni de la résolution.

**Correction (front uniquement, route existante) :**

- `src/hooks/useDisputes.ts` (nouveau) : `useMyDisputes`, qui appelle `GET /disputes` avec la pagination de l'API (10 par page).
- `src/components/dashboard/DisputesSection.tsx` (nouveau) : section « Mes signalements ».
  - Pour chaque signalement :
    - l'objet et le statut (Ouvert, En cours d'examen, Résolu, Fermé) ;
    - la date du signalement ;
    - la consultation concernée (date, heure, praticien) ;
    - la description du patient ;
    - la réponse de l'équipe (résolution et date) une fois le signalement résolu ou fermé, sinon une phrase d'état.
  - États vide et erreur : le vide explique où signaler, l'erreur donne le message de l'API et un bouton « Réessayer ».
  - Pagination « Précédent » / « Suivant ».
  - Renvoi vers le support pour apporter une précision.
- `PatientDashboard` : l'onglet `disputes` (« Signalements ») est ajouté.
  - Les notifications déjà enregistrées avec `/dashboard?tab=disputes` ouvrent donc la bonne section, sans migration des données.
  - Le lien de l'API est inchangé.
- `ConsultationConfirmation` : après un signalement, la liste est relue. Le message de confirmation indique où suivre le traitement.

**Hors périmètre, noté pour un lot suivant :**

- **Fil d'échanges :** l'API a des messages de litige (`GET`/`POST /disputes/:id/messages`), mais l'administration n'a pas d'écran
  pour les lire ni pour y répondre. Ajouter un fil côté patient seul produirait des messages que personne ne lit. La section renvoie
  donc au support.
- **Praticiens et coachs :** ils reçoivent les notifications de retenue de fonds (§58), qui pointent vers leurs revenus. Aucun écran
  « Signalements » ne leur est ajouté ici.
- **Barre d'onglets mobile :** l'onglet ouvert par une notification peut rester hors de la partie visible de la barre (défilement
  horizontal). C'est le cas de tous les onglets de fin de liste ; le contenu affiché est le bon.

**Preuves :**

- `src/components/__tests__/DisputesSection.test.tsx`, 4 tests :
  - liste avec statut, consultation, description et réponse de l'équipe ;
  - état vide ;
  - pagination (page 1 demandée à l'API) ;
  - erreur, puis nouvel essai.
  - Sur origin/main, le fichier échoue : la section n'existe pas. Avec la correction : 4/4.
  - `ConsultationConfirmation.test.tsx` reste 5/5.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` ok ;
  - `npm test` : 391 tests ok ;
  - `npm run lint` ok, `npm run build` ok ;
  - `npx playwright test --project chromium` : 40/40.
- Recette `--project chromium` (API et PostgreSQL locaux, base `domicares_e2e`) : 17/17.
- Comparaison avant/après dans Chromium : API réelle, base `domicares_rev`. Le signalement et sa résolution sont créés par l'API,
  puis le patient clique sur la notification « Mise à jour de votre litige ».
  - **Avant (origin/main, 390 px) :** URL `/dashboard/patient?tab=disputes`, onglet Rendez-vous affiché, réponse de l'équipe absente.
  - **Après (390 et 320 px) :** même URL, onglet « Signalements » actif, section « Mes signalements » avec la résolution, aucun
    débordement horizontal.
  - Données de recette remises en état : litige, journal d'audit et notifications créés pendant l'essai supprimés. Le rendez-vous n'a
    pas de paiement, donc aucune retenue n'a été posée.
- L'API n'est pas modifiée.

## 84. Litiges : échanges entre le déclarant et l'équipe, visibles des deux côtés — 10 décembre 2026

**Constat.** L'API expose depuis la migration `GET` et `POST /disputes/:id/messages` :
- seuls le déclarant et les administrateurs y ont accès ;
- une réponse d'un administrateur notifie le déclarant, avec le lien `/dashboard?tab=disputes` ;
- un message du déclarant notifie les rôles `DISPUTE_ADMIN_ROLES` ;
- un litige fermé refuse les messages (403 « Ce litige est fermé »).

Aucun écran ne les utilisait. Côté patient, l'onglet « Signalements » (§83) renvoyait vers le formulaire de contact général. Côté administration, la fenêtre « Gérer le litige » ne montrait que la description et le commentaire de résolution. Une question de l'équipe ne pouvait donc pas être posée depuis le litige, et un message du patient arrivé par l'API produisait une notification que l'administrateur ne pouvait pas lire.

**Correction (front uniquement, routes et réponses API inchangées).**
- `src/hooks/useDisputes.ts` :
  - `MyDispute` expose `raised_by`, déjà renvoyé par l'API ;
  - `useDisputeMessages(id, enabled)` lit le fil (clé `['disputes','messages',id]`) ;
  - `useSendDisputeMessage(id)` envoie `{ message }`, puis relit le fil.
- `src/components/DisputeThread.tsx`, nouveau composant partagé :
  - liste `<ol aria-label="Messages">` avec auteur et horodatage ;
  - côté patient : « Vous » ou « Équipe DomiCares » (le nom de l'agent n'est pas exposé au patient) ;
  - côté administration : « Vous », « Nom (déclarant) » ou « Nom (équipe) » ;
  - formulaire limité à 5 000 caractères, comme la validation de l'API ;
  - le texte saisi est conservé en cas d'échec ;
  - un litige fermé n'affiche plus de formulaire, seulement « Ce litige est fermé : il n'accepte plus de message. » ;
  - états de chargement, d'erreur (bouton « Réessayer ») et de fil vide.
- `src/components/dashboard/DisputesSection.tsx` : la carte « Contacter le support » est remplacée, sur chaque signalement, par le bouton « Échanges avec notre équipe ».
  - `aria-expanded` et `aria-controls` indiquent l'état du fil ;
  - l'`aria-label` nomme le signalement, comme l'exige `RepeatedActionNames.test.tsx` ;
  - le fil n'est chargé qu'à l'ouverture.
- `src/components/admin/OperationsSection.tsx` : la fenêtre « Gérer le litige » gagne la section « Échanges avec le déclarant », placée avant le commentaire de résolution. La fenêtre défile désormais (`max-h-[90dvh] overflow-y-auto`) pour rester utilisable sur petit écran.

**Preuves.**
- Tests unitaires :
  - `src/components/__tests__/DisputeThread.test.tsx` (4 tests) : libellés patient ; libellés administrateur et envoi du texte nettoyé suivi d'une relecture ; litige fermé sans formulaire ; refus 403 qui conserve la saisie ;
  - `src/components/__tests__/DisputesSection.test.tsx` : nouveau cas « Échanges avec notre équipe » qui ouvre le fil du signalement.
- Échec sur l'ancien code : sur un worktree `origin/main` avec ces deux fichiers de test, le cas `DisputesSection` échoue (1 échec, 4 réussites) et `DisputeThread.test.tsx` échoue à l'import (le composant n'existe pas).
- Contrôles :
  - `npx tsc --noEmit -p tsconfig.app.json` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 87 fichiers, 396 tests réussis ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette `playwright.recette.config.ts` (chromium, base `domicares_e2e`) : 17/17.
- Navigateur Chromium, API réelle et base de recette `domicares_rev`, avant/après :
  - **Avant (`origin/main`) :** la fenêtre « Gérer le litige » ne contient aucune section d'échanges.
  - **Après (390 et 320 px) :**
    - l'administrateur répond depuis la fenêtre du litige (201) ;
    - la patiente ouvre la notification « Réponse sur votre litige », arrive sur `?tab=disputes`, ouvre le fil et lit le message signé « Équipe DomiCares » ;
    - elle répond (201) sans débordement horizontal ;
    - l'administrateur lit sa réponse, signée « Patiente Alpha … (déclarant) » ;
    - une fois le litige fermé, un envoi direct est refusé (403) et le formulaire patient disparaît.
  - Données de recette remises en état : litige, messages, journal d'audit et notifications créés pendant l'essai supprimés.
- L'API n'est pas modifiée.

**Hors périmètre.** Le praticien concerné n'a toujours pas accès au fil : c'est une règle de l'API (accès réservé au déclarant et à l'équipe). L'ouvrir demanderait une évolution décidée et testée côté API.

## 85. Séances collectives : le coach retrouve ses séances passées et les clôture — 10 décembre 2026

**Constat.** Les revenus des séances du coach (`GET /stats/coach`, `sessionsRevenue`) ne comptent que les séances au statut `terminee`. Le seul passage à ce statut est `POST /group-sessions/:id/complete`, réservé au coach une fois l'heure de début passée. Or le tableau de bord du coach :
- lisait le catalogue public `GET /group-sessions?coachId=`, qui ne renvoie que les séances planifiées ou confirmées non passées : une séance disparaissait de l'écran le lendemain ;
- ne proposait aucune action de clôture.

Les séances collectives n'étaient donc jamais comptées dans les revenus affichés au coach (« Aucun revenu »), même après avoir eu lieu et été payées. La route `GET /group-sessions/coach` (tous statuts, compteurs payés et en attente) existait déjà, mais seule la section des versements l'utilisait.

**Correction (front uniquement, API inchangée).**
- `src/hooks/useGroupSessions.ts` :
  - nouveau `useCoachGroupSessions(enabled)`, qui lit `GET /group-sessions/coach` (100 séances au plus, limite de l'API) ;
  - il porte les mutations confirmer, annuler et clôturer (`POST /group-sessions/:id/complete`), qui rechargent les séances et `['coach-stats']` ;
  - `useGroupSessions` reste le catalogue public de la recherche de coachs, sans les mutations du coach qu'il était seul à exposer ;
  - `groupSessionStarted`, `groupSessionAwaitingClosure` et `orderCoachSessions` appliquent la règle de l'API (`isPast` : date et heure de début dépassées).
- `src/components/coach/GroupSessionCard.tsx` : une séance ouverte dont l'heure de début est passée affiche « Clôturer la séance ».
  - « Confirmer » et « Modifier » disparaissent ;
  - « Annuler » reste proposé pour une séance planifiée qui n'a pas eu lieu, ce qui déclenche les remboursements.
- `src/components/dashboard/coach/tabs/SessionsTab.tsx` :
  - ordre d'affichage : les séances à clôturer, puis les séances à venir (la plus proche d'abord), puis l'historique (la plus récente d'abord) ;
  - un bandeau compte les séances passées qui attendent une clôture.
- `src/pages/CoachDashboard.tsx` : fenêtre de confirmation « Clôturer la séance ? ». Elle explique que la séance doit avoir eu lieu, que ses revenus seront comptés et que la clôture est définitive.

**Preuves.**
- `src/components/__tests__/CoachSessionClosure.test.tsx` (4 tests) :
  - une séance passée ouverte propose la clôture au lieu de confirmer et modifier ;
  - une séance à venir ou terminée ne la propose pas ;
  - ordre d'affichage ;
  - le hook lit `/group-sessions/coach`, puis la clôture appelle `/complete` et recharge séances et revenus.
- Échec sur l'ancien code : sur un worktree `origin/main`, 3 des 4 tests échouent (`useCoachGroupSessions` et `orderCoachSessions` n'existent pas, aucun bouton de clôture).
- Contrôles :
  - `npx tsc --noEmit -p tsconfig.app.json` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 87 fichiers, 395 tests réussis (88 fichiers, 400 tests après fusion de `main` avec le §84) ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette (chromium, base `domicares_e2e`) : 17/17.
- Navigateur Chromium, API réelle et base `domicares_rev`, avec le coach de recette, une séance d'hier confirmée (2 participants à 10 000 FCFA) et une séance à venir :
  - **Avant (`origin/main`, 390 px) :** la séance d'hier est absente de l'onglet « Séances », aucun bouton de clôture, `sessionsRevenue` = 0.
  - **Après (320, 390 et 1280 px) :**
    - la séance passée apparaît en tête avec le bandeau « 1 séance passée attend votre clôture » ;
    - « Clôturer la séance » puis « Oui, clôturer » renvoie 200 ;
    - la carte passe à « Terminée » ;
    - les revenus nets affichent 19 000 FCFA (20 000 moins 5 % de commission) ;
    - une seconde clôture directe est refusée par l'API (400) ;
    - aucun débordement horizontal.
  - Les deux séances de test ont été supprimées ensuite. La clôture ne crée ni notification ni journal.
- L'API n'est pas modifiée.

**Hors périmètre.**
- Le tableau de bord charge au plus 100 séances, la limite de la route. La pagination de l'historique reste à faire si un coach dépasse ce volume.
- La liste des participants (`GET /group-sessions/:id/participants`) n'est toujours pas affichée au coach.

## 86. Séances collectives : le coach consulte ses inscrits, sans le numéro des inscriptions non payées — 10 décembre 2026

**Constat.**
- **Aucun écran pour la liste.** `GET /group-sessions/:id/participants` (coach de la séance ou administrateur) existait, mais aucun écran ne l'utilisait. La carte du coach n'affichait que des compteurs (« 2/10 participants (1 payé, 1 en attente) »). Pour organiser la séance ou prévenir les inscrits, il ne voyait ni leurs noms ni leurs coordonnées.
- **Téléphone transmis pour toutes les inscriptions.** La route renvoyait le téléphone du profil quel que soit l'état du paiement. Un patient qui avait seulement commencé une inscription (paiement en attente) ou avait été remboursé voyait donc son numéro transmis au coach.

**Correction.**
- API, `GroupSessionsService.listParticipants` :
  - le champ `phone` vaut `null` sauf pour une inscription `paid` ;
  - route, contrôle d'accès et structure de réponse inchangés ;
  - nom et état du paiement restent transmis, nécessaires pour suivre les inscriptions.
- Front :
  - `useGroupSessionParticipants(sessionId, enabled)` dans `src/hooks/useGroupSessions.ts` : chargé à l'ouverture et rechargé lors d'une modification d'inscription (temps réel) ;
  - nouvelle fenêtre `src/components/coach/GroupSessionParticipantsDialog.tsx` : nombre d'inscrits et de payés, puis pour chaque inscrit son nom, l'état « Payé », « Paiement en attente » ou « Remboursé » et la date d'inscription ;
  - pour un inscrit payé seulement, un lien `tel:` vers son numéro ;
  - états de chargement, d'erreur avec « Réessayer », et liste vide ;
  - `GroupSessionCard` : bouton « Voir les participants » dans la vue coach. Son `aria-label` nomme la séance. La vue patient ne l'affiche pas.

**Preuves.**
- e2e `api/test/group-sessions-finance.e2e-spec.ts` : le participant en attente (p3) a désormais un téléphone dans son profil. La liste du coach doit renvoyer le numéro de p1 (payé) et `null` pour p3.
  - Sur l'ancien service : échec, `Received: "+229…"`, le numéro de p3 était transmis.
  - Avec la correction : 17/17.
- Front `src/components/__tests__/GroupSessionParticipants.test.tsx` (3 tests) :
  - ouverture de la liste (chargée seulement à l'ouverture), noms, états et lien `tel:` limité au payé ;
  - erreur puis « Réessayer » et liste vide ;
  - absence du bouton en vue patient.
  - Sur `origin/main` : 2 échecs (bouton absent), 1 réussite (vue patient).
- Contrôles front :
  - `tsc` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 89 fichiers, 403 tests ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette chromium (`domicares_e2e`) : 17/17.
- Contrôles API :
  - `npm run typecheck` : ok ;
  - `npm test -- --runInBand` : 225/225 ;
  - `npm run build` : ok ;
  - `npm run test:e2e` (`domicares_e2e`) : le premier passage complet a signalé 1 échec non identifié (sortie tronquée), non reproduit sur les deux passages suivants (187 réussis, 5 ignorés).
- Navigateur Chromium, API réelle et base `domicares_rev`. Données : une séance confirmée du coach de recette, avec patiente Alpha (payé) et patient Beta (en attente), tous deux avec un téléphone de profil.
  - **Avant (`origin/main`) :** la route renvoie `pending:+229…762` et `paid:+229…761`, et l'écran n'a aucun bouton de liste.
  - **Après (320, 390 et 1280 px) :**
    - la route renvoie `pending:null` et `paid:+229…761` ;
    - « Voir les participants » ouvre la liste des deux inscrits ;
    - un seul lien `tel:`, celui de la patiente payée ;
    - aucun débordement horizontal.
  - Un chevauchement du bouton de fermeture avec le nom de la séance, vu à 390 px, a été corrigé (marge à droite de l'en-tête).
  - Séance et inscriptions de test supprimées ensuite.

**Hors périmètre.** L'administrateur ne dispose toujours pas d'écran pour cette liste. La route lui reste ouverte, avec la même règle de téléphone.

## 87. Notifications : non lues comptées et listées au-delà des 50 dernières — 10 décembre 2026

**Constat.** L'onglet « Notifications » (patient, praticien, coach) charge les 50 dernières notifications (`GET /notifications?limit=50`) et calculait tout sur cette page :
- le badge du titre ;
- la carte « Non lues » ;
- le filtre « Non lues » ;
- l'affichage du bouton « Tout marquer comme lu ».

Dès que les 50 plus récentes étaient lues, une notification non lue plus ancienne n'était ni comptée, ni listée, et le bouton qui l'aurait marquée disparaissait. La carte « Total » affichait 50 au plus.

L'API offrait pourtant `GET /notifications/unread-count` et le filtre `unreadOnly`, sans écran pour les utiliser. Côté API, `unreadOnly` était lu par `z.coerce.boolean()` : `unreadOnly=false` filtrait aussi les non lues, car toute chaîne non vide devient vraie.

**Correction.**
- `src/hooks/useNotifications.ts` :
  - `NOTIFICATIONS_PAGE_LIMIT` (50) ;
  - `useUnreadNotificationsCount` lit `GET /notifications/unread-count` ;
  - `useUnreadNotifications` lit `GET /notifications?unreadOnly=true`, seulement quand le filtre « Non lues » est choisi ;
  - les deux clés sont sous `['notifications', userId]` : le temps réel et les mutations existantes (lecture, tout lire, suppression) les rechargent sans changement.
- `src/components/dashboard/NotificationsSection.tsx` :
  - le badge, la carte « Non lues » et l'affichage de « Tout marquer comme lu » suivent le total de l'API ;
  - le filtre « Non lues » liste les non lues renvoyées par l'API, avec un état de chargement ;
  - « Actualiser » recharge aussi le compteur ;
  - les cartes « Total » et « Lues » deviennent « Récentes (50 dernières au plus) » et « Lues parmi les récentes » ;
  - à 320 px, les cartes ont des marges et des libellés réduits, avec retour à la ligne.
- `api/src/notifications/notifications.dto.ts` : `unreadOnly` accepte seulement `true` ou `false`, lus littéralement. Les autres valeurs sont refusées (400).

**Preuves.**
- `src/components/dashboard/NotificationsSection.test.tsx`, nouveau cas : 50 notifications récentes lues et 2 non lues selon l'API. Il vérifie :
  - le badge 2, la carte 2 et « Récentes » 50 ;
  - que « Tout marquer comme lu » est proposé et appelé ;
  - que le filtre « Non lues » active la requête dédiée et affiche l'ancienne notification, sans les récentes lues.
  - Sur `origin/main` : 1 échec et 6 réussites.
- `api/src/notifications/notifications.dto.spec.ts` (2 tests) : `unreadOnly=false` est lu `false` et une valeur ambiguë est refusée. Sur l'ancien schéma, les 2 échouent.
- Contrôles front :
  - `tsc` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 88 fichiers, 401 tests (89 fichiers, 404 tests après fusion de `main` avec le §86) ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette chromium : 17/17.
- Contrôles API :
  - `npm run typecheck` : ok ;
  - `npm test -- --runInBand` : 227/227 ;
  - `npm run build` : ok ;
  - `npm run test:e2e` (`domicares_e2e`) : 187 réussis, 5 ignorés. Un premier passage avait échoué en entier (`ECONNREFUSED`, PostgreSQL local arrêté) ; il a été relancé après redémarrage.
- Navigateur Chromium, API réelle, base `domicares_rev`, patiente de recette. Données : 6 non lues existantes, plus 3 anciennes non lues et 52 récentes lues ajoutées.
  - **Avant (`origin/main`, 390 px) :** titre sans badge, « Non lues » 0, pas de bouton « Tout marquer comme lu », filtre « Non lues » vide.
  - **Après (320, 390 et 1280 px) :**
    - badge 9 et carte « Non lues » 9 ;
    - bouton présent ;
    - le filtre « Non lues » liste les 3 anciennes ;
    - « Tout marquer comme lu » ramène le compteur de l'API à 0 ;
    - aucun débordement horizontal.
  - Cet essai a aussi marqué comme lues les 6 notifications de recette existantes. Elles ont été remises en non lues par leur identifiant, et les 55 notifications de test supprimées : état final, 6 non lues comme avant l'essai.

**Hors périmètre.** Il n'y a pas de pagination des notifications plus anciennes que les 50 dernières : l'API n'expose pas de décalage. L'espace administrateur garde sa propre lecture des 50 dernières pour les alertes KYC.

## 88. Notifications : accès aux notifications plus anciennes que les 50 dernières — 10 décembre 2026

**Constat.** Le §87 a laissé ce point hors périmètre. `GET /notifications` renvoyait au plus les 50 dernières notifications, sans décalage. Dans l'onglet Notifications, une notification plus ancienne n'était donc accessible par aucun moyen : ni lisible, ni ouvrable, ni supprimable. Les non lues restaient accessibles par le filtre « Non lues » (§87), dans la même limite de 50.

Avec 60 notifications récentes lues et 6 anciennes non lues, l'onglet affichait 50 notifications sans moyen d'aller plus loin.

**Correction.**
- `api/src/notifications/notifications.dto.ts` : paramètre `offset` (entier de 0 à 100 000, 0 par défaut). Une valeur négative est refusée (400).
- `api/src/notifications/notifications.service.ts` :
  - `list` applique `offset` ;
  - le tri devient total (`created_at desc, id desc`), pour que deux pages ne se recouvrent pas ni ne sautent une ligne quand deux notifications ont la même date.
- `src/hooks/useNotifications.ts` : nouveau hook `useOlderNotifications(userId, unreadOnly, enabled)`.
  - Requête infinie (`useInfiniteQuery`) par pages de 50, à partir du décalage 50.
  - Elle suit le filtre « Non lues » et ne part qu'à la demande.
  - Sa clé est sous `['notifications', userId]` : le temps réel et les mutations existantes la rechargent.
- `src/components/dashboard/NotificationsSection.tsx` :
  - bouton « Afficher les notifications plus anciennes » sous la liste, proposé quand la première page est pleine, puis tant que la dernière page l'est ;
  - les pages s'ajoutent à la liste, sans doublon par identifiant (une notification arrivée entre deux lectures décale les pages) ;
  - le filtre « Lues » s'applique aussi aux pages chargées ;
  - changer de filtre revient à la première page ;
  - le bouton a un état de chargement et un message d'erreur.

**Preuves.**
- `src/components/dashboard/NotificationsSection.test.tsx`, deux nouveaux cas :
  - 50 notifications récentes et une page ancienne de 51 lignes, dont un doublon : rien n'est demandé avant le clic ; après le clic, les anciennes sont listées, le doublon une seule fois, et un second clic demande la page suivante ;
  - avec une première page incomplète, le bouton n'est pas proposé.
  - Avec l'ancien composant : 1 échec et 8 réussites.
- `api/src/notifications/notifications.dto.spec.ts` : `offset` vaut 0 par défaut, `'50'` est lu 50 et `-1` est refusé.
- `api/test/messaging-realtime.e2e-spec.ts` (test « notifications : liste, lecture… »), pages de 1 :
  - les pages 0 et 1 restituent exactement la liste complète, dans l'ordre ;
  - la page 2 est vide ;
  - `unreadOnly=false` renvoie tout ;
  - `offset=-1` renvoie 400.
  - Avec l'ancien service et l'ancien DTO : 1 échec sur 11 dans ce fichier.
- Contrôles front :
  - `tsc` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 89 fichiers, 406 tests ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette chromium : 17/17.
- Contrôles API :
  - `npm run typecheck` : ok ;
  - `npm test -- --runInBand` : 227/227 ;
  - `npm run build` : ok ;
  - `npm run test:e2e` (`domicares_e2e`) : 187 réussis, 5 ignorés.
- Navigateur Chromium à 390 px, API réelle, base `domicares_rev`, patiente de recette. Données : 6 non lues existantes, plus 60 notifications récentes lues marquées `§88`.
  - **Avant (`origin/main`) :** 50 notifications `§88` affichées, ni la plus ancienne (`§88 notif 60`) ni « Ancienne notification » ; aucun bouton.
  - **Après :**
    - 50 notifications puis le bouton ;
    - après un clic, les 60 notifications `§88` et les 6 anciennes sont listées, et le bouton disparaît (dernière page incomplète) ;
    - aucun débordement horizontal (largeur de page 390).
  - Les 60 notifications de test ont été supprimées : état final, 6 notifications, toutes non lues, comme avant l'essai.

**Hors périmètre.**
- La pagination reste par décalage. Une notification créée pendant la lecture peut décaler les pages ; la déduplication évite les doublons affichés, sans garantir l'absence de saut. Un curseur par date demanderait un changement de contrat.
- L'espace administrateur garde sa lecture des 50 dernières pour les alertes KYC (traité au §89).

## 89. Espace administrateur : badge et lecture des alertes KYC — 10 décembre 2026

**Constat.** L'API crée les alertes KYC des administrateurs avec le type `kyc` : « Nouvelle demande KYC » à l'inscription d'un praticien, « Documents KYC mis à jour » à un nouveau téléversement. `AdminDashboard` cherchait le type `kyc_pending`, celui de l'ancienne plateforme, et seulement parmi les 50 dernières notifications.

Conséquences :
- le badge de l'onglet KYC restait absent, quel que soit le nombre de dossiers signalés ;
- l'ouverture de l'onglet KYC ne marquait jamais ces alertes comme lues ;
- elles restaient comptées dans les non lues de l'administrateur.

En recette, l'administrateur avait 2 alertes `kyc` non lues et aucun badge.

**Correction.**
- `api/src/notifications/notifications.dto.ts` : paramètre `types` sur `GET /notifications`, au plus 10 types en minuscules séparés par des virgules. Une valeur mal formée est refusée (400).
- `api/src/notifications/notifications.service.ts` : `list` filtre sur ces types.
- `src/hooks/useNotifications.ts` :
  - `ADMIN_KYC_NOTIFICATION_TYPES` vaut `kyc` et `kyc_pending` ; `kyc_pending` est gardé pour d'éventuelles notifications importées ;
  - `useUnreadNotificationsOfTypes` lit jusqu'à 200 non lues de ces types (`unreadOnly=true&types=`) ;
  - sa clé est sous `['notifications', userId]`, donc la lecture d'une alerte et le temps réel la rechargent.
- `src/pages/AdminDashboard.tsx` :
  - le badge et la lecture à l'ouverture de l'onglet KYC suivent cette requête ;
  - `useNotifications` reste appelé pour l'abonnement temps réel, les sons et les toasts.

**Preuves.**
- `src/pages/AdminDashboard.test.tsx` (nouveau, 2 cas). L'API simulée renvoie 50 notifications récentes d'autres types et 2 alertes KYC (`kyc`, `kyc_pending`) :
  - sur la vue d'ensemble, le badge KYC affiche 2, la requête filtrée est envoyée et rien n'est marqué lu ;
  - à l'ouverture de l'onglet KYC, les 2 alertes sont marquées lues.
  - Avec l'ancien composant : 2 échecs sur 2.
- `api/src/notifications/notifications.dto.spec.ts` : la liste de types est lue ; une majuscule, une virgule finale et plus de 10 types sont refusés. Avec l'ancien DTO, le fichier ne compile pas.
- `api/test/practitioners.e2e-spec.ts` : après l'inscription d'un praticien, avec une autre alerte non lue ajoutée à l'administrateur :
  - `GET /notifications?unreadOnly=true&types=kyc,kyc_pending` renvoie l'alerte « Nouvelle demande KYC » sans l'autre ;
  - `types=KYC;x` renvoie 400.
  - Avec l'ancien service et l'ancien DTO : 1 échec sur 19, l'autre alerte est renvoyée.
- Contrôles front :
  - `tsc` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 90 fichiers, 406 tests (90 fichiers, 408 tests après fusion de `main` avec le §88) ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette chromium : 17/17.
- Contrôles API :
  - `npm run typecheck` : ok ;
  - `npm test -- --runInBand` : 228/228 ;
  - `npm run build` : ok ;
  - `npm run test:e2e` (`domicares_e2e`) : 187 réussis, 5 ignorés.
- Navigateur Chromium à 390 px, API réelle, base `domicares_rev`, administrateur de recette avec 2 alertes `kyc` non lues :
  - **Avant (`origin/main`) :** onglet « KYC » sans badge ; après son ouverture, les 2 alertes restent non lues en base.
  - **Après :** badge « 2 » sur l'onglet, lisible à côté de « Admins » ; après ouverture de l'onglet, badge retiré et les 2 alertes lues en base.
  - Les 2 alertes ont été remises en non lues après l'essai.

**Hors périmètre.**
- Les autres alertes destinées aux administrateurs (litiges, rapprochements FedaPay, tickets de support) n'ont pas de badge d'onglet ; elles restent dans les notifications générales.
- Au-delà de 200 alertes KYC non lues, le badge affiche « 99+ » et les plus anciennes sont lues aux ouvertures suivantes de l'onglet.

## 90. API : booléens de chaîne de requête lus littéralement — 10 décembre 2026

**Constat.** Le §87 a corrigé `unreadOnly`, mais deux autres paramètres utilisaient encore `z.coerce.boolean()`. Ce schéma convertit toute chaîne non vide en vrai, donc « false » était lu comme vrai :
- `GET /practitioners?onlineOnly=false` (liste publique) ne renvoyait que les praticiens en ligne ;
- `GET /admin/disputes?overdue=false` ne renvoyait que les litiges en retard.

Une valeur quelconque (`onlineOnly=1`, `oui`) était aussi acceptée et activait le filtre. Le front actuel n'envoie pas « false », mais le contrat public de l'API était faux.

En recette, les deux praticiens validés étant hors ligne, `onlineOnly=false` renvoyait 0 praticien, contre 2 sans paramètre.

**Correction.**
- `api/src/common/utils/query-boolean.ts` : `queryBoolean()` accepte seulement « true » ou « false », lus littéralement ; toute autre valeur est refusée (400).
- Ce schéma est utilisé par `listPractitionersQuerySchema.onlineOnly`, `adminDisputesQuerySchema.overdue` et `listNotificationsQuerySchema.unreadOnly`. Ce dernier reprend la règle du §87, sans changement de comportement.
- Plus aucun `z.coerce.boolean()` dans `api/src`.

**Preuves.**
- `api/src/common/utils/query-boolean.spec.ts` (3 cas, un par paramètre) : « true », « false » et absence sont lus correctement, « 1 » et « oui » sont refusés. Avec les anciens DTO : 2 échecs sur 3, `unreadOnly` étant déjà corrigé.
- `api/test/practitioners.e2e-spec.ts` : avec le praticien hors ligne, `onlineOnly=true` l'exclut, `onlineOnly=false` le renvoie et `onlineOnly=1` renvoie 400.
- `api/test/support-disputes.e2e-spec.ts` : avant l'escalade, `overdue=false` renvoie le litige qui n'est pas en retard.
- Avec les anciens DTO : 2 échecs sur 27 dans ces deux fichiers.
- Contrôles API :
  - `npm run typecheck` : ok ;
  - `npm test -- --runInBand` : 231/231 ;
  - `npm run build` : ok ;
  - `npm run test:e2e` (`domicares_e2e`) : 187 réussis, 5 ignorés.
- Contrôles front (sans modification du front) :
  - `tsc` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 408 tests ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette chromium : 17/17.
- API réelle sur la base `domicares_rev` (2 praticiens validés, hors ligne), en lecture seule :

  | Requête | Avant (`origin/main`) | Après |
  |---|---|---|
  | `onlineOnly=false` | 0 | 2 |
  | `onlineOnly=1` | 0 (200) | 400 |
  | `onlineOnly=true` | 0 | 0 |
  | sans paramètre | 2 | 2 |

  La base de recette n'a pas de litige : le cas `overdue` est couvert par l'e2e.

**Hors périmètre.** Aucun écran ne propose aujourd'hui un filtre « en retard » sur les litiges, ni « hors ligne » sur la liste publique : seul le contrat de l'API change.

## 91. Revenus du praticien et du coach : paiements remboursés en partie — 10 décembre 2026

**Constat.** Les onglets « Revenus et Reversements » du praticien et « Revenus » du coach lisent `GET /payments?status=paid`. Un paiement remboursé en partie passe au statut `partially_refunded` : il disparaissait donc entièrement de ces onglets (nombre de paiements, totaux brut, commission et net, graphique mensuel, tableau, export PDF). Le solde de l'API (`BalancesService`) le compte pourtant toujours, pour sa part non remboursée.

Le DTO `GET /payments` refusait d'ailleurs `status=partially_refunded` (400), et n'acceptait qu'un statut à la fois.

En recette, avec un paiement de 10 000 XOF (net 8 500) et un de 20 000 XOF remboursé de 5 000 (net restant 12 750), l'onglet affichait 1 paiement et 8 500 F CFA de revenus nets, pour un solde disponible de 21 250 F CFA.

**Correction.**
- `api/src/payments/payments.dto.ts` : `status` accepte un ou plusieurs statuts séparés par des virgules, `partially_refunded` compris. Un statut inconnu est refusé (400).
- `api/src/payments/payments.service.ts`, `listOwn` :
  - filtre `status in (…)` ;
  - chaque ligne porte `refunded_amount` (remboursements confirmés) et `net_refunded` (part nette reprise, arrondie par remboursement comme dans `BalancesService`).
- `src/lib/payment-earnings.ts` :
  - `EARNED_PAYMENT_STATUSES` vaut `paid,partially_refunded` ;
  - `withoutRefunds` retire la part remboursée du brut, du net et, au prorata, de la commission.
- `PayoutsSection` (praticien) et `CoachPayoutsSection` (rendez-vous et séances de groupe) demandent ces deux statuts et appliquent `withoutRefunds` dès la lecture. Statistiques, graphiques, tableaux et export PDF suivent sans autre changement.

**Preuves.**
- `src/components/dashboard/practitioner/PayoutsSection.test.tsx` (nouveau) : l'API simulée renvoie un paiement payé et un remboursé en partie. L'onglet doit afficher « 2 paiement(s) » et 21 250 de revenus nets, et la requête doit porter `status=paid,partially_refunded`. Avec l'ancien composant : échec (1 paiement).
- `src/lib/payment-earnings.test.ts` (2 cas) : déduction de la part remboursée ; paiement sans remboursement inchangé.
- `api/src/payments/payments.dto.spec.ts` (2 cas) : liste de statuts acceptée, `partially_refunded` compris ; statut inconnu et liste mal formée refusés. Avec l'ancien DTO : 1 échec sur 2.
- `api/test/group-sessions-finance.e2e-spec.ts`, après les remboursements partiels de la séance de groupe :
  - `GET /payments?status=paid,partially_refunded` renvoie au coach le paiement avec `refunded_amount` 6000 et `net_refunded` 5700 ;
  - `status=paid` l'exclut ;
  - `status=paid,bogus` renvoie 400.
  - Avec l'ancien DTO et l'ancien service : 2 échecs sur 17 dans ce fichier.
- Contrôles API :
  - `npm run typecheck` : ok ;
  - `npm test -- --runInBand` : 233/233 ;
  - `npm run build` : ok ;
  - `npm run test:e2e` (`domicares_e2e`) : 187 réussis, 5 ignorés.
- Contrôles front :
  - `tsc` : ok ;
  - `npm run lint` : ok ;
  - `npm test` : 92 fichiers, 411 tests ;
  - `npm run build` : ok ;
  - Playwright chromium : 40/40 ;
  - recette chromium : 17/17.
- Navigateur Chromium à 390 px, API réelle, base `domicares_rev`, praticien de recette. Ajout temporaire de deux paiements marqués `S91` et d'un remboursement confirmé de 5 000 XOF :
  - **Avant (`origin/main`) :** « 1 paiement(s) », total des revenus nets 8 500 F CFA, solde disponible 21 250 F CFA.
  - **Après :** « 2 paiement(s) », total des revenus nets 21 250 F CFA, égal au solde disponible ; aucun débordement horizontal.
  - Nettoyage : paiements et remboursement supprimés, aucune écriture comptable créée. Le solde enregistré par la lecture (`practitioner_balances`, 21 250) a été remis à 0, valeur recalculée sans ces paiements.

**Hors périmètre.**
- Ces onglets lisent au plus 200 paiements, puis filtrent et calculent dans le navigateur. Un total calculé par l'API serait plus juste au-delà de ce volume.
- Les paiements remboursés intégralement (`refunded`) restent exclus, comme avant.

## 92. Revenus du praticien : totaux calculés sur tous les paiements, pas sur la page du tableau — 10 décembre 2026

**Constat.** Dans l'onglet « Revenus » du praticien, une seule requête servait le tableau et les statistiques. Elle était coupée à la taille de la page du tableau (20 paiements, puis +20 par « Voir plus »). La carte « Total revenus nets », le nombre de paiements, la tendance mensuelle, les deux graphiques, le compteur de l'onglet « Paiements » et l'export PDF ne portaient donc que sur les 20 derniers paiements. Un praticien avec 25 paiements de 8 500 F CFA nets voyait 170 000 F CFA au lieu de 212 500. L'onglet du coach n'a pas ce défaut : il calcule déjà sur les 200 derniers paiements.

**Correction** (`src/components/dashboard/practitioner/PayoutsSection.tsx`) :
- Une requête lit les paiements acquis (`paid,partially_refunded`, au plus 200, comme l'onglet du coach), filtrés par praticien et par période. Sa clé ne dépend plus de la pagination du tableau.
- Les totaux, la tendance, les graphiques, le compteur de l'onglet et l'export PDF portent sur ces paiements.
- Le tableau en affiche une page (`slice(0, paymentsLimit)`). « Voir plus » n'apparaît que s'il reste des paiements à afficher ; avant, il apparaissait aussi quand la page était exactement pleine.
- L'API n'est pas modifiée.

**Preuves :**
- `src/components/dashboard/practitioner/PayoutsSection.test.tsx`, nouveau cas avec 25 paiements : « 25 paiement(s) », total 212 500, 20 lignes et un bouton « Voir plus ». Ce cas échoue sur l'ancien code (« 25 paiement(s) » introuvable : seuls 20 étaient comptés).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK (0 avertissement), `npm test` 92 fichiers et 412 tests OK, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- Recette (`playwright.recette.config.ts`, Chromium) : 17/17.
- Navigateur Chromium à 390 px, API réelle, base `domicares_rev`, praticien de recette. Ajout temporaire de 25 paiements `paid` marqués `S92` (10 000 XOF, 8 500 nets) :
  - **Avant (`origin/main`) :** « Total revenus nets » 170 000 F CFA, « 20 paiement(s) », onglet « Paiements » 20.
  - **Après :** 212 500 F CFA, « 25 paiement(s) », onglet 25. Le tableau affiche 20 lignes, « Voir plus » en ajoute 5 puis disparaît. Aucun débordement horizontal.
  - Nettoyage : les 25 paiements ont été supprimés. État final : 0 paiement, 0 écriture comptable, solde du praticien à 0.

**Hors périmètre.**
- Au-delà de 200 paiements, les deux onglets (praticien et coach) restent limités par la route `GET /payments`. Un total calculé par l'API reste à faire pour ce volume.
- Le filtre de période est appliqué après la lecture des 200 derniers paiements. Pour un historique plus long, la période « Tout » est donc tronquée de la même façon.

## 93. Revenus du coach : paiements des séances au-delà des 100 plus récentes — 12 décembre 2026

**Constat.** L'onglet « Revenus » du coach rattache chaque paiement de séance de groupe à une séance de `GET /group-sessions/coach`, pour la compter et la nommer. Il ne lisait que la première page de cette liste : 100 séances, de la plus récente à la plus ancienne, séances futures comprises. Le paiement d'une séance plus ancienne était donc écarté, alors que `GET /payments` le renvoyait bien au coach. Un coach qui a planifié 100 séances à venir voyait ainsi « Revenus séances » à 0 F CFA, malgré un paiement reçu pour une séance passée. Le total net, les graphiques et l'export PDF suivaient le même calcul.

**Correction** (`src/components/dashboard/coach/CoachPayoutsSection.tsx`) :
- L'onglet lit toutes les pages de `GET /group-sessions/coach` (100 séances par page, la taille maximale de la route). Il s'arrête à la dernière page, au plus tard à 20 pages (2 000 séances).
- Le rattachement et l'affichage des paiements ne changent pas.
- L'API n'est pas modifiée.

**Preuves :**
- `src/components/dashboard/coach/CoachPayoutsSection.test.tsx`, nouveau test : 101 séances, un paiement sur la plus récente et un sur la 101ᵉ. Le résultat attendu est « 2 paiements », 8 500 F CFA, et la page 1 demandée. Ce test échoue sur l'ancien code (« 2 paiements » introuvable).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK (0 avertissement), `npm test` 93 fichiers et 413 tests OK, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- Recette (`playwright.recette.config.ts`, Chromium) : 17/17.
- Navigateur Chromium à 390 px, API réelle, base `domicares_rev`, coach de recette. Ajouts temporaires, tous marqués `S93` : 100 séances à venir, 1 séance passée et 1 paiement `paid` de 10 000 XOF (8 500 nets) sur cette séance passée.
  - **Avant (`origin/main`) :** « Revenus séances » 0 F CFA, 0 paiement.
  - **Après :** 8 500 F CFA, 1 paiement. Aucun débordement horizontal.
  - Nettoyage : séances et paiement supprimés. État final : 0 séance, 0 paiement, 0 écriture comptable, solde du coach à 0.

**Hors périmètre.**
- Les paiements restent limités aux 200 derniers renvoyés par `GET /payments` (voir §92).
- L'onglet lit encore deux fois `GET /payments`, une fois pour les rendez-vous et une fois pour les séances. Le résultat est juste ; seule une requête est en trop.

## 94. Remboursements : tous les paiements remboursables, avec recherche et pagination — 12 décembre 2026

**Constat.**
- L'écran « Remboursements » de l'administration lisait deux listes de 50 paiements (`paid`, puis `partially_refunded`) et n'en gardait que les 50 plus récents, sans recherche ni pagination. Un paiement plus ancien ne pouvait pas être remboursé depuis l'interface, par exemple celui d'un litige tranché quelques semaines plus tard.
- Dans la liste des paiements de l'administration, le filtre « Annulés » envoyait `status=cancelled`. Les paiements annulés ont le statut `canceled` : le filtre affichait toujours « Aucune transaction ». L'API acceptait n'importe quelle chaîne comme statut et renvoyait une liste vide au lieu de signaler l'erreur.

**Correction :**
- API (`GET /admin/finance/payments`, `finance.dto.ts`, `finance.service.ts`) :
  - `status` accepte un ou plusieurs statuts connus, séparés par des virgules. Un statut inconnu reçoit une réponse 400. La liste des statuts (`PAYMENT_STATUSES`) est la même que celle de `GET /payments` (§91).
  - Nouveau paramètre `search`, de 2 à 100 caractères. Il cherche une correspondance exacte sur la référence du paiement, la transaction FedaPay ou le numéro de facture, et une correspondance partielle, sans tenir compte de la casse, sur le nom du patient ou du payeur. `%` et `_` sont échappés : ils ne valent que pour eux-mêmes.
  - Le total (`count`) porte sur le même périmètre que la page. La forme de la réponse ne change pas.
- Front :
  - `RefundsSection.tsx` fait une seule lecture paginée (`status=paid,partially_refunded`, 20 par page, « Précédent » et « Suivant »). Un champ de recherche (saisie temporisée de 300 ms) revient à la page 1. Quand une recherche ne trouve rien, l'écran le dit.
  - `FinanceSection.tsx` : le filtre « Annulés » envoie `canceled`.

**Preuves :**
- API :
  - `src/finance/finance.dto.spec.ts`, nouveau (2 tests) : plusieurs statuts et recherche acceptés ; `cancelled`, `paid,` et une recherche d'un seul caractère refusés.
  - `test/group-sessions-finance.e2e-spec.ts`, lectures de la finance. `status=paid,partially_refunded` ne renvoie que ces statuts et `status=cancelled` reçoit une réponse 400. La recherche par référence en majuscules trouve exactement le paiement. La recherche par nom ne renvoie que ce patient, avec un total égal à la liste. `search=%%` ne renvoie rien et `search=a` reçoit une réponse 400.
  - Ce test échoue sur l'ancienne API : 0 paiement pour `status=paid,partially_refunded`.
  - `npm run typecheck` OK, `npm test -- --runInBand` 235/235, `npm run build` OK.
  - `npm run test:e2e` sur `domicares_e2e` : 187 réussis, 5 ignorés, sur deux passages consécutifs. Un passage antérieur avait signalé 1 échec que je n'ai pas pu identifier : le journal n'était pas conservé, PostgreSQL n'a pas redémarré pendant ce passage, et l'échec n'est pas réapparu.
- Front :
  - `src/components/__tests__/AdminRowDialogs.test.tsx`, nouveau test : 45 paiements. Il vérifie la première requête (`status=paid,partially_refunded`, page 0), l'affichage « Page 1 sur 3 (45 paiements) », le passage à la page 3 avec le bouton « Suivant » désactivé, puis la recherche qui revient à la page 0. Il échoue sur l'ancien écran.
  - Les simulations des trois tests existants du même fichier suivent maintenant la liste de statuts.
  - `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 93 fichiers et 414 tests OK, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- Recette (`playwright.recette.config.ts`, Chromium) : 17/17.
- Navigateur Chromium, API réelle, base `domicares_rev`, administrateur de recette. Ajouts temporaires marqués `S94` : 54 paiements payés récents, 1 paiement payé de 12 345 XOF vieux de 30 jours (« S94 Ancien ») et 1 paiement annulé.
  - **Avant (`origin/main`) :** le filtre « Annulés » affiche « Aucune transaction ». L'écran des remboursements propose 50 paiements, sans champ de recherche ; celui de 12 345 XOF n'est pas proposé.
  - **Après :** le filtre « Annulés » affiche le paiement annulé. L'écran des remboursements affiche 20 lignes et « Page 1 sur 3 (55 paiements) ». La recherche « S94 Ancien » trouve 1 ligne, et sa fenêtre propose « Montant Maximum: 12,345 XOF ». Aucun débordement horizontal à 390 px.
  - Nettoyage : les 56 paiements ont été supprimés. État final : 0 paiement, 0 remboursement, 0 écriture comptable.

**Hors périmètre.**
- La recherche ne porte pas sur le téléphone du patient.
- La liste « Transactions patients » de l'administration n'a pas reçu de champ de recherche ; seul son filtre « Annulés » est corrigé.

## 95. Suivi des reversements en cours : un reversement bloqué reste visible — 12 décembre 2026

**Constat.** Dans l'administration, l'onglet « Flux temps réel » de la finance a une carte « Reversements en cours ». Elle lisait les 100 derniers reversements, tous statuts confondus, puis ne gardait que les statuts « en cours ». Un reversement resté planifié ou envoyé sans confirmation sortait donc du suivi dès que 100 reversements plus récents existaient. C'est pourtant le cas qu'il faut surveiller : un reversement bloqué. La carte affichait alors « Aucun reversement actif ». Elle cherchait aussi les statuts `queued` et `processing`, qui n'existent pas pour un reversement (`practitioner_payouts_status_check` : `planned`, `sent`, `completed`, `failed`). Le filtre `status` de l'API n'acceptait qu'un statut à la fois.

**Correction :**
- API (`GET /admin/finance/payouts`, `finance.dto.ts`, `finance.service.ts`) : `status` accepte un ou plusieurs statuts connus (`PAYOUT_STATUSES`), séparés par des virgules. Un statut inconnu reçoit une réponse 400, comme avant. Le total porte sur le même périmètre ; la forme de la réponse ne change pas.
- Front (`PaymentFlowsDashboard.tsx`) :
  - La carte demande les reversements en cours à l'API (`status=planned,sent`, 25 au plus).
  - Si plus de 25 reversements sont en cours, la description le précise : « (25 plus récents sur N) ».
  - Les libellés des statuts inexistants sont retirés.

**Preuves :**
- API :
  - `src/finance/finance.dto.spec.ts`, 2 nouveaux tests : `planned,sent` accepté ; `processing` et `planned,queued` refusés.
  - `test/group-sessions-finance.e2e-spec.ts`, lectures de la finance : pour le coach, le total de `status=completed,failed` est la somme des totaux de `completed` et de `failed`, et chaque ligne a l'un de ces statuts ; `status=processing` reçoit une réponse 400. Ce test échoue sur l'ancienne API (400 sur la liste de statuts).
  - `npm run typecheck` OK, `npm test -- --runInBand` 237/237, `npm run build` OK, `npm run test:e2e` sur `domicares_e2e` : 187 réussis, 5 ignorés.
- Front :
  - `src/components/admin/PaymentFlowsDashboard.test.tsx`, nouveau : 120 reversements terminés, puis un reversement envoyé plus ancien. Le reversement envoyé est affiché, la carte n'indique pas « Aucun reversement actif », et la requête porte sur `status=planned,sent` avec 25 au plus. Ce test échoue sur l'ancien écran.
  - `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 94 fichiers et 415 tests OK, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- Recette (`playwright.recette.config.ts`, Chromium) : 17/17.
- Navigateur Chromium, API réelle, base `domicares_rev`, administrateur de recette. Ajout temporaire de 101 reversements terminés et, plus ancien qu'eux, d'un reversement « envoyé » de 17 777 XOF vieux de 9 jours. Tous sont marqués `s95` dans `account_details`.
  - **Avant (`origin/main`) :** « Aucun reversement actif ».
  - **Après :** le reversement de 17 777 XOF apparaît, au statut « Envoyé ». Aucun débordement horizontal à 390 px.
  - Nettoyage : les 102 reversements ont été supprimés. État final : 0 reversement, 0 écriture comptable.

**Hors périmètre.**
- Au-delà de 25 reversements en cours, la carte montre les 25 plus récents et indique le total. L'ordre de l'API (du plus récent au plus ancien) n'est pas modifié.
- La carte « Transactions FedaPay » du même onglet lit toujours les 100 derniers paiements ; c'est voulu, elle montre l'activité récente.

## 96. Tickets de support de l'administration : recherche et pagination — 12 décembre 2026

**Constat.** Dans l'administration, l'onglet « Support » lisait les 100 tickets les plus récents (`limit: 100`), sans recherche ni pagination. Au-delà de 100 tickets, les plus anciens n'étaient plus accessibles depuis l'écran, même filtrés par statut ou priorité si plus de 100 tickets correspondaient. Ces tickets peuvent pourtant être encore ouverts. L'API proposait déjà `page`, `limit`, `search` et un total (`count`), mais l'écran ne les utilisait pas. De plus, la recherche de l'API insérait le texte saisi tel quel dans le motif `ILIKE` : `%` et `_` servaient de jokers, et une recherche « % » renvoyait tous les tickets.

**Correction :**
- Front (`SupportSection.tsx`) :
  - La liste est paginée par 20 (`page`, `limit`) et affiche « Page X sur Y (N tickets) » avec « Précédent » et « Suivant ».
  - Un champ « Rechercher un ticket » (sujet ou nom du demandeur) envoie `search` à l'API à partir de 2 caractères, après une courte attente (`useDebouncedValue`).
  - Un changement de recherche, de statut ou de priorité ramène à la première page. La page précédente reste affichée pendant le chargement de la suivante.
  - Les compteurs globaux (`/admin/support/tickets/stats`) ne changent pas.
- API :
  - Nouveau `src/common/utils/like-pattern.ts` (`containsPattern`) : échappe `\`, `%` et `_` et entoure le terme de `%`.
  - `support.service.ts` (`adminList`) utilise ce motif.
  - `finance.service.ts` (recherche des paiements, §94) réutilise ce motif au lieu de son échappement en ligne ; son comportement est inchangé.
  - La route, ses paramètres et la forme de la réponse ne changent pas.

**Preuves :**
- API :
  - `src/common/utils/like-pattern.spec.ts`, nouveau : échappement de `%`, `_` et `\`.
  - `test/support-disputes.e2e-spec.ts`, lecture administrateur des tickets : `search=%25` ne renvoie pas le ticket du test, et le total égale le nombre de lignes ; `search=retard&limit=1&page=0` renvoie 1 ligne. Ce test échoue sur l'ancien `support.service.ts` (le `%` saisi renvoie le ticket).
  - `npm run typecheck` OK, `npm test -- --runInBand` 238/238, `npm run build` OK.
  - `npm run test:e2e` sur `domicares_e2e` : un premier passage a eu 1 échec, que la sortie résumée n'a pas permis d'identifier. Les trois passages complets suivants ont donné 187 réussis et 5 ignorés.
- Front :
  - `src/components/__tests__/AdminRowDialogs.test.tsx`, nouveau test avec 105 tickets : la première requête porte sur `page: 0, limit: 20`, l'écran affiche « Page 1 sur 6 (105 tickets) ». La recherche « facture » envoie `search` et trouve le ticket le plus ancien. Ce test échoue sur l'ancien écran.
  - `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 94 fichiers et 416 tests OK, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- Recette (`playwright.recette.config.ts`, Chromium) : 17/17.
- Navigateur Chromium, API réelle, base `domicares_rev`, administrateur de recette. Ajout temporaire de 110 tickets marqués `S96` ; le plus ancien s'intitule « S96 Facture ancienne introuvable ».
  - **Avant (`origin/main`) :** 100 tickets affichés, sans champ de recherche ni pagination. Le ticket le plus ancien n'apparaît pas.
  - **Après :** 20 tickets et « Page 1 sur 6 (110 tickets) ». La recherche « facture ancienne » affiche ce seul ticket. Après effacement, « Suivant » mène à « Page 2 sur 6 » (« S96 Sujet 21 », …).
  - Nettoyage : les 110 tickets ont été supprimés. État final : 0 ticket.

**Hors périmètre.**
- La recherche porte sur le sujet et le nom du demandeur, comme l'API le faisait déjà. Elle ne porte ni sur la description ni sur le téléphone.
- Les autres recherches `ILIKE` de l'API, hors support et paiements, n'ont pas été passées en revue dans ce lot.

## 97. Paiement d'un rendez-vous déjà réglé : plus de « Paiement requis », 409 `ALREADY_PAID` reconnu — 12 décembre 2026

**Constat.** Un rendez-vous `confirmed` peut être payé ou non. Il redevient `confirmed` sans paiement quand un paiement en attente est annulé. L'onglet « Rendez-vous » du patient décide donc d'afficher le bandeau « Paiement requis » d'après ses paiements. Trois défauts :
- Un paiement remboursé en partie (`partially_refunded`) n'était pas compté comme encaissé. Le rendez-vous revenait sous « Paiement requis », avec « Payer maintenant » et « Annuler ». L'API, elle, le considère comme payé : `POST /payments` refuse avec 409 `ALREADY_PAID`, et le solde du praticien le compte.
- L'onglet lisait les 100 derniers paiements, tous statuts confondus. Un rendez-vous payé plus ancien que ces 100 paiements revenait aussi sous « Paiement requis ».
- `FedaPayWidget` traitait toute réponse 409 comme un paiement déjà en cours. Pour `ALREADY_PAID`, il affichait « ⏳ Paiement déjà en cours » et proposait « Annuler et réessayer ». Ce bouton cherchait un paiement en attente qui n'existe pas, puis échouait (« Impossible d'annuler le paiement »).

**Correction (front uniquement ; l'API ne change pas) :**
- `src/lib/settled-payment.ts`, nouveau : `SETTLED_PAYMENT_STATUSES` (`authorized`, `paid`, `partially_refunded`) et `hasSettledPayment`. Un paiement compte aussi comme encaissé si ses fonds sont prêts ou versés (`payout_status` `ready` ou `paid`), comme avant.
- `AppointmentsTab.tsx` :
  - La requête ne lit que les paiements encaissés (`status=authorized,paid,partially_refunded`, 200 au plus).
  - Sa clé de cache, `['payments', patientId, 'settled']`, ne se mélange plus avec la liste du tableau de bord. Les invalidations existantes sur `['payments']` la couvrent toujours.
  - Le bandeau utilise `hasSettledPayment`.
- `PatientDashboard.tsx` : le contrôle avant paiement utilise `hasSettledPayment`. Une copie inutilisée du calcul `confirmedAwaitingPayment` est retirée.
- `FedaPayWidget.tsx`, sur 409 `ALREADY_PAID` :
  - message « Rendez-vous déjà payé » ;
  - rafraîchissement des paiements et des rendez-vous ;
  - fermeture de la fenêtre, sans appel à `onError`.
  - Les autres 409 (paiement en cours) gardent « Annuler et réessayer ».

**Preuves :**
- Front :
  - `src/lib/__tests__/settled-payment.test.ts`, nouveau : statuts comptés et ignorés, filtre envoyé à l'API.
  - `src/components/__tests__/OrphanedPayment.test.tsx` : deux rendez-vous confirmés, dont un avec un paiement `partially_refunded`. Seul l'autre est sous « Paiement requis (1) », et la requête porte sur `status=authorized,paid,partially_refunded`. Ce test échoue sur l'ancien onglet.
  - `src/components/__tests__/FedaPayWidget.test.tsx` : sur 409 `ALREADY_PAID`, l'écran affiche « Rendez-vous déjà payé », pas « Paiement déjà en cours », et la fenêtre se ferme sans `onError`. Ce test échoue sur l'ancien widget.
  - `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 95 fichiers et 421 tests OK, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- API : aucun fichier modifié ; ses contrôles n'ont pas été relancés pour ce lot.
- Recette (`playwright.recette.config.ts`, Chromium) : 17/17.
- Navigateur Chromium à 390 px, API réelle, base `domicares_rev`, patiente A de recette.
  - Ajout temporaire d'un paiement `partially_refunded` sur son rendez-vous confirmé du 06/12/2026 avec Docteur Gamma :
    - **Avant (`origin/main`) :** « Paiement requis (8) », dont ce rendez-vous. « Payer » affiche « ⏳ Paiement déjà en cours — Ce rendez-vous est déjà payé — Annuler et réessayer ».
    - **Après :** « Paiement requis (7) », sans ce rendez-vous.
  - Paiement `paid` inséré pour le rendez-vous du coach du 06/12, alors que la page est déjà ouverte, puis « Payer » :
    - **Avant :** « ⏳ Paiement déjà en cours … Annuler et réessayer », fenêtre restée ouverte.
    - **Après :** « Rendez-vous déjà payé », fenêtre fermée, rendez-vous retiré du bandeau.
  - Nettoyage : les 2 paiements ajoutés sont supprimés. État final : 0 paiement, 0 écriture comptable.

**Hors périmètre.**
- Au-delà de 200 paiements encaissés, le bandeau peut encore se tromper pour les plus anciens. L'API refuse alors le paiement (409), et l'écran l'affiche maintenant correctement.
- Constaté pendant la vérification : `usePatientAppointments` (`src/hooks/useAppointments.ts`) met en cache sous `['appointments', 'patient', patientId, page]`, sans la taille de page. L'onglet (10 par page) et le tableau de bord (100) partagent donc la même entrée. Après un rafraîchissement, l'onglet peut afficher les 100 rendez-vous du tableau de bord : « Paiement requis (23) » au lieu de 7 dans l'essai ci-dessus. C'est le cas sur `origin/main` aussi, après tout paiement réussi. Non corrigé dans ce lot ; corrigé au §98.
- `GroupSessionPaymentWidget` n'est pas concerné : une inscription déjà payée reçoit une réponse 400, avec son propre message.

## 98. Listes de rendez-vous : la taille de page fait partie de la clé de cache — 12 décembre 2026

**Constat (relevé au §97).** `usePatientAppointments(patientId, page, pageSize)` (`src/hooks/useAppointments.ts`) mettait ses données en cache sous `['appointments', 'patient', patientId, page]`, sans `pageSize`.
- L'onglet « Rendez-vous » (`AppointmentsTab.tsx`) l'appelle avec 10 par page, le tableau de bord (`PatientDashboard.tsx`) avec 100. Pour la page 0, les deux partagent donc la même entrée.
- Après une invalidation de `['appointments']` (paiement réussi, annulation, événement temps réel), c'est la requête du dernier lecteur rendu, celle de 100, qui remplit l'entrée. L'onglet affiche alors 100 rendez-vous sur sa « page 1 » et le bandeau « Paiement requis (N) » compte trop : 23 au lieu de 7 dans l'essai du §97. Au premier chargement, l'inverse est possible : le tableau de bord ne reçoit que 10 rendez-vous.
- Même collision côté praticien : `PractitionerDashboard.tsx` lit 200 rendez-vous ; `CareNotesSection`, `ConsultationReportSection` et `AppointmentSelectionDialog` en lisent 100 avec la même clé.
- Vérification des invalidations : `AppointmentsTab.tsx` invalidait `['patient-appointments']` après la reprise d'un paiement orphelin réglé (vérification au chargement et synchronisation manuelle). Aucune requête ne porte cette clé : la liste du patient n'était pas rafraîchie par ces deux chemins.

**Correction (front uniquement ; l'API ne change pas) :**
- `src/hooks/useAppointments.ts` : nouvel objet `appointmentListKeys`. Clés `['appointments', 'patient', patientId, page, pageSize]` et `['appointments', 'practitioner', practitionerId, page, pageSize]`. La taille ajoutée en fin de clé garde intacts les préfixes existants.
- Invalidations vérifiées, toutes par préfixe (correspondance partielle par défaut de TanStack Query, aucune `exact: true`, aucun `setQueryData`/`getQueryData` sur ces listes) :
  - `['appointments']` : `FedaPayWidget`, `PractitionerStatusControl`, `PatientDashboard` ;
  - `['appointments', 'patient', patientId]` : écouteur temps réel du hook, `useCreateAppointment`, `useMutateAppointment`, `PatientDashboard` (invalidation et `refetchQueries`) ;
  - `['appointments', 'practitioner', id]` : écouteur temps réel, `useMutateAppointment`, `CoachDashboard`.
  Toutes couvrent les nouvelles clés.
- `AppointmentsTab.tsx` : les deux invalidations `['patient-appointments']` deviennent `['appointments', 'patient', patientId]` (synchronisation manuelle) et `['appointments', 'patient']` (vérification au chargement, pour ne pas ajouter `patientId` aux dépendances de cet effet et le relancer ; le cache ne contient que le compte courant, `session-cache.ts`).

**Preuves :**
- `src/hooks/__tests__/useAppointments.test.tsx`, nouveau (hooks réels, un seul `QueryClient`, `GET /appointments/page` simulé selon `limit`/`offset`) :
  - patient : onglet (10) puis tableau de bord (100), invalidation de `['appointments']` : l'onglet garde 10 lignes, le tableau de bord 100. **Sur l'ancien code**, l'assertion après invalidation échoue : « expected … to have a length of 10 but got 100 ».
  - patient : `invalidateQueries(['appointments', 'patient', patientId])` puis un événement temps réel redemandent les deux tailles (10 et 100). Échoue sur l'ancien code (le tableau de bord reçoit 10).
  - praticien : listes de 100 et 200 distinctes après invalidation. Échoue sur l'ancien code (200 attendus, 100 reçus).
- `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK (0 erreur, 0 avertissement), `npm test` 96 fichiers et 424 tests OK, `npm run build` OK, `npx playwright test --project chromium --trace off` 40/40.
- API : aucun fichier modifié ; ses contrôles n'ont pas été relancés pour ce lot.
- Non fait dans cet environnement : l'essai navigateur sur API réelle (base de recette, patiente A) du §97, qui devrait maintenant afficher « Paiement requis (7) » après un paiement réussi. À rejouer lors de la prochaine recette.

**Hors périmètre.**
- `FedaPayWidget.tsx` invalide et relance aussi `['patient-appointments']`, sans effet mais sans conséquence : l'invalidation voisine de `['appointments']` couvre déjà les listes. Laissé en l'état.
- Le bandeau « Paiement requis » ne compte que les rendez-vous de la page affichée de l'onglet (10). C'est le comportement d'origine, désormais cohérent avec la pagination.

## 99. Revue du paiement patient → praticien : un paiement tardif ne rétablit plus un rendez-vous clos — 12 décembre 2026

**Parcours revu.** Le parcours va de la demande du patient (`awaiting_practitioner`) à l'acceptation du praticien. Celle-ci fixe le tarif, passe le rendez-vous en `pending_payment` et crée la transaction FedaPay. Viennent ensuite :
- le paiement par le patient ;
- le webhook signé (idempotent, fenêtre d'horodatage), la synchronisation ou les jobs `payments.sync` et `payments.cleanup` ;
- le passage du paiement à `paid` (rétention, ledger, solde), du rendez-vous à `confirmed` et les notifications ;
- le déroulement de la consultation, la confirmation et l'annulation.

Côté front, `FedaPayWidget`, `PaymentCallback` et l'onglet « Rendez-vous » laissent l'API décider de l'état du paiement ; aucun défaut n'y a été trouvé. Trois défauts sont côté API.

**Constat :**
1. `PaymentsService.transition`, sur `paid`, passait le rendez-vous à `confirmed` sans regarder son statut. Un paiement approuvé chez FedaPay après la clôture du rendez-vous le rétablissait donc. Cela arrive quand le patient valide sur son téléphone pendant l'annulation, ou quand l'annulation distante, faite au mieux, échoue. Le rendez-vous `cancelled` (ou `cancelled_unpaid`, `rejected`) redevenait `confirmed`. Le praticien recevait « 💰 Nouveau paiement reçu » et le montant entrait dans son solde, pour une visite annulée.
2. Même transition, sur une consultation déjà commencée ou terminée (paiement expiré, rendez-vous de nouveau `confirmed`, consultation lancée, puis approbation tardive) : `in-progress`, `awaiting_confirmation` ou `completed` reculait à `confirmed`.
3. `AppointmentsService.cancel` par l'administration : l'annulation du paiement ouvert passait par `cancelPending`. Cette méthode n'accepte que le patient ou le praticien. Le 403 était avalé, le paiement restait `initiated` et le lien FedaPay restait payable. On retombait alors sur le défaut 1.

**Correction (API uniquement ; le schéma et les routes ne changent pas) :**
- `api/src/payments/payments.service.ts`, `transition` sur `paid` d'un rendez-vous (après le contrôle de doublon) :
  - Mise à jour conditionnelle du rendez-vous, avec `status in ('pending_payment','confirmed','pending')`. Sous READ COMMITTED, elle attend une annulation concurrente non validée, puis réévalue le statut.
  - Rendez-vous clos (`cancelled`, `cancelled_unpaid`, `rejected`) : le paiement est enregistré `paid`, puisque l'argent est arrivé. Il est exclu des soldes et du ledger praticien (`payout_status = failed`, comme un doublon). L'événement `payment.appointment_closed` est journalisé. La finance reçoit « ⚠️ Paiement encaissé sur un rendez-vous clos », le patient « Paiement reçu : remboursement à venir ». Le praticien n'est pas notifié. La réponse porte `appointmentClosed`.
  - Consultation en cours ou terminée : le statut est conservé et le paiement est crédité normalement (`held`).
- `api/src/appointments/appointments.service.ts`, `cancel` :
  - `load()` a déjà vérifié l'appartenance (patient, praticien ou administration). Le paiement ouvert (`OPEN_STATUSES`) est donc annulé par `cancelOpen`, ici et chez FedaPay, quel que soit l'auteur.
  - `refundRequired` est lu après la mise à jour du rendez-vous (ligne verrouillée). Il compte `paid` et `partially_refunded`, hors paiements déjà exclus des soldes.

**Preuves :**
- `api/test/appointments-payments.e2e-spec.ts` : 4 nouveaux tests, qui échouent tous sur l'ancien code (4 échecs, 19 réussis) :
  - annulation par le patient puis approbation tardive : le rendez-vous reste `cancelled`. Le paiement est `paid` / `failed`, les soldes sont inchangés, sans écriture ledger. La finance et le patient sont alertés, le praticien non ;
  - concurrence avec un recouvrement réel : la ligne du rendez-vous est verrouillée par une annulation non validée. Le webhook attend le verrou (vérifié dans `pg_stat_activity`), puis trouve le rendez-vous annulé ;
  - annulation par l'administration : le paiement passe à `canceled`, et la transaction aussi chez FedaPay ;
  - approbation tardive pendant la consultation : le rendez-vous reste `in-progress`, le paiement est `held`.
- PostgreSQL 16 local (schéma `db/native` comme en CI) :
  - API : `npm run typecheck` OK, `npm test -- --runInBand` 34 suites et 238 tests OK, `npm run build` OK.
  - `npm run test:e2e` : 14 suites et 191 tests OK. La suite S3 (5 tests) est ignorée faute de MinIO local ; elle reste exigée en CI.
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK (0 avertissement), `npm test` 424/424, `npm run build` OK, `npx playwright test --project chromium` 40/40.
- Recette (`npm run test:recette -- --project chromium`, API et PostgreSQL réels) : 17/17.
- Pas d'essai sur la sandbox FedaPay réelle dans cet environnement : à rejouer selon `09-CAMPAGNE-SANDBOX.md`, en annulant un rendez-vous pendant la validation Mobile Money.

**Décision de l'équipe (12 décembre 2026).**
- Règle **validée** : un paiement arrivé sur un créneau expiré (`cancelled_unpaid`) est traité comme un paiement sur un rendez-vous annulé. Il est remboursé et le rendez-vous n'est pas rétabli, car le praticien n'est pas prévenu de l'expiration du créneau.
- Le remboursement reste manuel (finance), comme pour un doublon.

**Hors périmètre.** Les séances de groupe (coach) ne sont pas concernées par ce lot : une inscription payée après l'annulation d'une séance garde son traitement actuel.

## 100. Rendez-vous payé puis annulé : fonds retenus jusqu'au remboursement, finance prévenue — 12 décembre 2026

**Constat.** `AppointmentsService.cancel` accepte l'annulation d'un rendez-vous déjà payé (`confirmed`, `in-progress`).
L'autre partie reçoit « Un remboursement sera traité par le support » et la réponse porte `refundRequired: true`.
Mais rien d'autre ne se passait :
- la finance n'était pas prévenue : le remboursement dépendait d'un signalement du patient ;
- le paiement restait `paid` / `held`, et `funds.release` le passait en `ready` à `hold_until` (2 jours après le
  paiement par défaut). Le montant entrait dans le solde disponible du praticien et pouvait partir au prochain
  reversement, pour une visite annulée ;
- un rendez-vous pris plus de 2 jours à l'avance avait déjà ses fonds en `ready` au moment de l'annulation : ils y
  restaient.

Reproduit sur PostgreSQL 16 local : rendez-vous payé, fonds libérés, puis annulation par le patient ; le paiement
reste `ready` (test ci-dessous, en échec sur l'ancien code : `payout_status` reçu `ready`, attendu `held`).

**Décision.** Le remboursement reste une action de la finance (canal API FedaPay ou manuel, §71 et document 08) :
aucun remboursement automatique n'est ajouté. Tant que le paiement d'un rendez-vous annulé est encore `paid` (aucun
remboursement enregistré), ses fonds restent retenus. Un remboursement enregistré, total ou partiel, lève le blocage :
le restant d'un remboursement partiel suit alors le parcours habituel (libération à `hold_until`).

**Correction.**
- `api/src/payments/cancellation-hold.ts` (nouveau), sur le modèle de `dispute-hold.ts` (§55) :
  - `paymentAwaitingCancellationRefund()` : paiement `paid` sur un rendez-vous `cancelled` ;
  - `holdFundsForCancellation()` : les paiements `ready` du rendez-vous repassent en `held` (événement
    `funds_held_cancellation`), sauf ceux réservés par un reversement `planned`, `sent` ou `completed`, que la
    fonction signale.
- `AppointmentsService.cancel`, quand un paiement est encaissé :
  - remise en retenue ci-dessus et recalcul du solde du praticien ;
  - événement `payment.appointment_cancelled` (auteur, rôle, motif, paiements retenus ou déjà engagés) ;
  - notification de la finance « Remboursement à traiter : rendez-vous annulé », qui précise si une partie est déjà
    engagée dans un reversement.
- `FinanceService` :
  - `releaseHeldFunds` (job `funds.release` et bouton d'administration) ignore ces paiements ;
  - `heldPayments` renvoie `awaiting_refund` par ligne et `awaiting_refund_count`, et ne les compte pas comme prêts.
- Front, `FundsReleaseSection` : badge « Annulé, à rembourser », mention « Bloqué jusqu'à l'enregistrement du
  remboursement », règle rappelée dans la carte « Informations » ; ces lignes ne sont pas comptées comme libérables.
- Ne changent pas : routes, statuts, schéma SQL, ledger, canal de remboursement, annulation d'un paiement encore ouvert,
  paiement tardif sur rendez-vous clos (§99), séances de groupe.

**Base existante.** Aucune migration. Les paiements de rendez-vous annulés avant ce correctif et encore `held` sont
bloqués dès le déploiement. Ceux déjà passés en `ready` ne sont pas repris automatiquement ; requête de contrôle à
lancer sur le VPS (lecture seule) avant la mise en production :

```sql
select p.id, p.amount, p.payout_status, a.date, a.practitioner_name
from payments p join appointments a on a.id = p.appointment_id
where a.status = 'cancelled' and p.status = 'paid' and p.payout_status in ('held', 'ready');
```

**Preuves** (12/12/2026, Node 22, PostgreSQL 16 local chargé comme en CI).
- `api/test/appointments-payments.e2e-spec.ts`, test « rendez-vous payé puis annulé » : paiement, libération des fonds,
  annulation par le patient → `refundRequired: true`, paiement `held`, solde disponible diminué, événements tracés,
  finance notifiée ; `funds.release` et le bouton de libération ne libèrent rien ; `held-funds` signale
  `awaiting_refund` ; remboursement manuel → `refunded`, fonds toujours non libérés, retenue du praticien diminuée.
  Le nettoyage de la suite supprime aussi les remboursements et leurs écritures.
- API : `npm run typecheck` OK, `npm test -- --runInBand` 238/238, `npm run build` OK ; `npm run test:e2e`
  14 suites, 192 tests OK (suite S3 ignorée faute de MinIO local, exigée en CI).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm test` 425/425 (dont un test `FundsReleaseSection`),
  `npm run lint` OK, `npm run build` OK.
- Non joué : sandbox FedaPay réelle et recette sur `staging` (annuler un rendez-vous payé, vérifier l'alerte finance
  et l'écran « Release Fonds »).

**Statut `pending` des rendez-vous (point examiné, non modifié).** La contrainte `appointments_status_check` accepte
encore `pending`, ancien statut que plus aucun parcours n'écrit. L'API et le front le traitent comme un rendez-vous
actif et payable (`ACTIVE_STATUSES`, `PAYABLE_STATUSES`, statistiques, `AppointmentCard`), pour les données importées.
Le retirer exige de savoir si la base de production en contient, puis de décider de leur conversion : sans accès à
cette base, rien n'est changé. Contrôle à lancer sur le VPS (lecture seule) :

```sql
select status, count(*) from appointments where status = 'pending' group by status;
```

Si le résultat est vide, le retrait pourra faire l'objet d'un lot : contrainte resserrée dans un fichier SQL
idempotent rejoué après `schema.native.sql`, et retrait de `pending` des listes de l'API et du front.

## 101. Doublons de boutons et verrou de la photo après KYC (lot A de la revue des sessions et interfaces) — 12 décembre 2026

**Origine.** La revue du 12/12/2026 (durées de session et interfaces des trois espaces) a proposé trois lots. Ce
paragraphe couvre le lot A, sans décision préalable : doublons de boutons, verrou de la photo appliqué par l'API et
défauts voisins. Les lots B (inactivité pendant une consultation ou un suivi de trajet) et C (durées de session par
rôle, nouvelle authentification avant les actions financières) attendent une décision de l'équipe : rien n'y est changé.

**Règle API : photo verrouillée après validation du KYC.**
- Constat : l'interface verrouillait la photo du profil professionnel après validation, mais l'espace coach affichait
  un second envoi de photo (profil personnel) jamais verrouillé. `PATCH /profile` (`avatarUrl`) recopie la photo dans
  `practitioners.image` sans contrôle, et `PATCH /practitioners/me` (`image`) l'acceptait aussi.
- Correction : `api/src/practitioners/photo-lock.ts` (`assertPhotoUnlocked`), appelé dans la transaction de
  `ProfilesService.updateOwn` et `PractitionersService.updateOwn`. Pour un praticien ou coach dont `kyc_status` vaut
  `approved`, un changement de photo répond 403 (« Photo verrouillée… Contactez le support »). Renvoyer la photo
  actuelle reste accepté ; les autres champs du profil restent modifiables ; un dossier non validé n'est pas concerné.
- Hors périmètre : les autres champs désactivés par l'interface après validation (spécialité, numéro d'ordre…) ne
  sont toujours verrouillés que par l'interface. Les fermer côté API est une règle métier à décider (décidé et appliqué au §102).

**Doublons retirés (front).**

| Écran | Avant | Après |
|---|---|---|
| Admin, en-tête | « Se déconnecter » de la page et « Déconnexion » de l'en-tête commun | Seul celui de l'en-tête (bureau et menu mobile), qui efface aussi le chemin de retour (`return-path.ts`). Le bouton retiré vidait tout `localStorage`/`sessionStorage` ; la purge du cache de compte reste assurée par `session-cache.ts`. |
| Patient, rendez-vous | « Payer maintenant » et « Annuler » dans l'encadré « Paiement requis », puis sur la carte | L'encadré reste un rappel avec « Voir le rendez-vous pour payer ou annuler » (onglet « À venir », filtre retiré, défilement et focus sur « Payer maintenant »). La carte porte seule les deux actions, y compris pour un rendez-vous `confirmed` sans paiement réglé (`paymentDue`), payable auparavant depuis l'encadré seulement. |
| Coach, profil | Deux envois de photo, trois « Actualiser » | `ProfileSection showAvatar={false}` dans l'espace coach ; un seul « Actualiser » pour la fiche (voir ligne suivante). |
| Praticien et coach, profil | « Actualiser le profil professionnel » et « Actualiser les documents » | Seul celui des documents, qui recharge la fiche et régénère les liens signés. |
| Praticien, rapports (liste vide) | « Nouveau rapport » et « Créer mon premier rapport » | « Nouveau rapport » seul. |
| Support (liste vide) | « Nouveau ticket » (qui refermait aussi le formulaire) et « Créer mon premier ticket », visible sous le formulaire | « Nouveau ticket » seul, masqué pendant la saisie ; le formulaire se ferme par « Annuler ». |
| Patient, signalements en erreur | « Actualiser » et « Réessayer » | « Réessayer » seul. |
| Patient, rendez-vous en erreur | Message de la page avec « Réessayer » et icône « Rafraîchir » de l'onglet | Sur l'onglet Rendez-vous, un seul message avec « Réessayer » (liste, compteurs et paiements) ; la page garde le sien sur les autres onglets. |
| Patient, dossier médical | « Enregistrer les informations médicales » et « Enregistrer le médecin traitant » (absent pour un médecin de la plateforme) | Un seul « Enregistrer mon dossier médical » en bas du dossier ; Entrée dans un champ enregistre toujours. |
| Rendez-vous, carte | « Contacter » (icône téléphone, envoie un message) à côté de « Écrire au praticien » | Renommé « Écrire » (icône message), masqué quand le suivi affiche déjà « Écrire au praticien » ; la fenêtre nomme le bon destinataire (« Écrire à <patient> » côté praticien). |
| Coach, Disponibilité | Coordonnées bancaires aussi présentes dans Revenus | Dans Revenus seulement. |
| Admin, Finance | Sous-onglets « Reversements » et « Lots de Versement » | « Lots de reversements » ; la carte « Reversements » renvoie vers les lots. |
| Admin, KYC | « Télécharger » ouvrait un onglet | « Nouvel onglet » (icône lien externe). |

**Défauts voisins corrigés.**
- Praticien : l'onglet Notifications reçoit son entrée dans la barre d'onglets (il n'était accessible que par l'adresse).
- Patient, écran large : carte « Signalements » ajoutée à la grille (12 cartes) ; la carte de l'onglet affiché est
  mise en évidence (`aria-current="page"`).
- Patient : le titre « Mes rendez-vous » n'est plus affiché au-dessus de tous les onglets ; il est porté par l'onglet
  Rendez-vous (h2).
- Praticien : le rappel pendant la visite renvoie à l'onglet « Rapports » (et non « Comptes-rendus ») ; il n'est pas
  affiché au coach, qui n'a pas cet onglet.
- Coach : « Terminer » et « Annuler » sur les rendez-vous individuels confirmés, comme le praticien (mêmes actions
  `complete` et `cancel` de l'API, donc retenue des fonds d'un rendez-vous payé, §100) ; un rendez-vous terminé en
  attente de confirmation du client est rangé dans « Terminés ».
- Code inutilisé retiré : l'ancienne annulation de `PatientDashboard` (`window.confirm`).

Ne changent pas : routes, structures de réponse, statuts, schéma SQL, parcours de paiement et de remboursement,
durées de session.

**Preuves** (12/12/2026, Node 22, PostgreSQL 16 local chargé comme en CI).
- `api/test/practitioners.e2e-spec.ts`, test « photo verrouillée après validation KYC » : après approbation, 403 sur
  `PATCH /profile` et `PATCH /practitioners/me`, photo inchangée en base, nom modifiable, même photo acceptée, coach
  non validé libre. En échec sur l'ancien code (statut 200 au lieu de 403).
- API : `npm run typecheck` OK, `npm test -- --runInBand` 238/238, `npm run build` OK ; `npm run test:e2e`
  14 suites, 193 tests OK (suite S3 ignorée faute de MinIO local, exigée en CI).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm run build` OK, `npm test` 431/431, dont
  `DuplicateActions.test.tsx` (coach « Terminer »/« Annuler », destinataire de « Écrire », bouton unique du support),
  `OrphanedPayment.test.tsx` (encadré → carte, un seul « Payer maintenant » par rendez-vous), `ProfilePhone.test.tsx`
  (photo absente de l'espace coach), `DisputesSection.test.tsx`, `KeyboardActions.test.tsx` (12 cartes avec état actif).
- Navigateur : `npx playwright test --project chromium` 41/41, dont « espace patient : « Paiement requis » renvoie vers
  la carte » à 320, 390, 768 et 1280 px sans débordement (grille, onglet actif, focus sur « Payer maintenant »).
- Non joué : projets WebKit (`npm run test:webkit`, démon Docker indisponible dans cet environnement) et recette sur appareil réel.

## 102. Qualifications verrouillées après KYC, activité pendant une visite, durées de session par rôle (lots B et C) — 12 décembre 2026

**Origine.** Suite du §101 : l'équipe a demandé de prendre la meilleure décision métier sur trois points restés ouverts
(champs verrouillés après validation, lot B, lot C). Les décisions ci-dessous sont appliquées et testées.

**Décision 1 : ce que la validation KYC a vérifié ne change plus sans le support.**
- Règle : après `kyc_status = approved`, la photo, la spécialité, le numéro d'agrément (`license_number`), les diplômes et
  les certifications ne se modifient plus en libre-service, dans l'API comme à l'écran. Motif : ce sont les informations
  contrôlées par l'équipe ; les modifier sans contrôle rendrait la validation trompeuse pour les patients. Le chemin
  existant reste celui du support : un nouveau justificatif (`PUT /practitioners/me/documents`) repasse le dossier en
  `pending` (fiche retirée de la recherche jusqu'à la nouvelle validation), ce qui rouvre ces champs.
- Les informations d'exercice restent libres, y compris après validation : présentation, langues, années d'expérience,
  rayon d'intervention, communes, zone, adresse, types de séance, disponibilité. L'écran les verrouillait aussi
  auparavant (bouton « Modifier » masqué après validation) : le praticien ne pouvait plus ajuster son rayon ni ses communes.
- API : `api/src/practitioners/kyc-lock.ts` (renommé depuis `photo-lock.ts`), `assertKycCheckedFieldsUnchanged`, appelé
  dans la transaction de `PractitionersService.updateOwn` ; `assertPhotoUnlocked` (§101) en dérive. 403 avec un message
  qui renvoie au support ; renvoyer la valeur actuelle reste accepté (comparaison après suppression des espaces et des
  entrées vides).
- Front : `ProfessionalProfileSection` affiche « Modifier » quel que soit le statut ; diplômes et numéro d'agrément
  restent désactivés après validation, avec la mention « Diplômes et numéro d'agrément vérifiés avec votre dossier :
  contactez le support pour les modifier ».

**Lot B : une visite en cours compte comme activité.**
- Règle : la déconnexion après 15 minutes d'inactivité (`useIdleTimeout`) est suspendue tant qu'un rendez-vous de
  l'utilisateur est `confirmed`/`in-progress` avec un suivi `en_route`, `arrived` ou `in_progress` (praticien ou coach en
  route ou en consultation, patient qui attend ou reçoit la visite). Les 15 minutes repartent de la fin de la visite.
  Plafond : 4 h après le début du suivi, la règle ordinaire reprend (avertissement à 14 min, déconnexion à 15 min).
- Front : `src/lib/idle-activity.ts` (`syncIdleHolds`, `idleHoldReference`, `clearIdleHolds`, clé
  `domicares.idle-holds` partagée entre onglets), `src/hooks/useVisitIdleHold.ts` appelé par les trois tableaux de bord
  (listes de rendez-vous tenues à jour en temps réel). Effacé à la déconnexion (`auth.signOut`).

**Lot C : durées de session par rôle et confirmation avant les sorties d'argent.**

| Compte | Jeton d'accès | Refresh (glissant) | Durée maximale depuis la connexion |
|---|---|---|---|
| Patient, praticien, coach | 15 min (inchangé) | 30 jours (inchangé) | 90 jours (`SESSION_MAX_AGE_SECONDS`) |
| Administrateur (ligne `user_roles`) | 15 min | 30 min (`ADMIN_REFRESH_TTL_SECONDS`) | 12 h (`ADMIN_SESSION_MAX_AGE_SECONDS`) |

- Base : `db/native/150_session_limits.sql` ajoute `refresh_tokens.family_started_at` (début de la session, recopié à
  chaque rotation), rempli pour les sessions existantes avec le plus ancien `created_at` de leur famille. Idempotent ;
  retour arrière `db/native/rollback/150_session_limits.down.sql`. Branché dans les trois workflows CI, `prepare-db.sh`,
  `build-native-schema.sh`, `import-native.sh`, `deploy/vps/docker-compose.yml` (initialisation) et contrôlé par
  `deploy/vps/preflight.sh`.
- API : `TokensService.issueSession` fixe `expires_at = min(maintenant + refresh, début + durée maximale)` ; au-delà,
  `POST /auth/refresh` répond 401 « Session expirée » et l'écran de connexion s'affiche (comportement existant).
- Confirmation du mot de passe (step-up) : `POST /auth/reauth { password }` (authentifié, limité par IP, même compteur
  d'échecs et même verrou que la connexion) renvoie un jeton valable 5 min (`STEP_UP_TTL_SECONDS`), signé avec un secret
  dérivé : il ne vaut pas jeton d'accès et un jeton d'accès ne le remplace pas. `StepUpGuard` l'exige (en-tête
  `X-Step-Up-Token`, émis pour l'appelant) sur les quatre routes qui font sortir de l'argent : `POST /admin/finance/payouts`,
  `POST /admin/finance/payout-batches/:id/process`, `POST /admin/finance/refunds`, `POST /admin/finance/refunds/:id/confirm`.
  Sans lui : 403 `STEP_UP_REQUIRED`. La création d'un lot, la libération des fonds retenus et les autres routes ne
  changent pas.
- Front : `src/lib/step-up.ts` (`withStepUp`, jeton en mémoire seulement, effacé à la déconnexion) et
  `src/components/admin/StepUpDialog.tsx` (fenêtre « Confirmez votre mot de passe ») dans `RefundsSection` et
  `PayoutsManagementSection`. Rien n'est envoyé avant la confirmation ; un mauvais mot de passe laisse la fenêtre ouverte
  avec le message ; annuler n'envoie rien et garde la saisie ; une confirmation encore valide n'est pas redemandée.

**Déploiement (ordre impératif).**
1. Sur le VPS, appliquer `db/native/150_session_limits.sql` puis `020_grants.sql` (en-tête du fichier) **avant** de
   déployer l'API qui lit la colonne ; `deploy/vps/preflight.sh` signale son absence.
2. Optionnel : ajuster les quatre variables dans `.env` (valeurs par défaut dans `deploy/vps/.env.example`).
3. Effets attendus : une session patient ouverte depuis plus de 90 jours se termine à son prochain refresh ; un
   administrateur se reconnecte après 30 min sans activité ou 12 h ; il saisit son mot de passe avant un remboursement ou
   le traitement d'un lot. La campagne FedaPay (`test/campaign/fedapay-sandbox.campaign.ts`) envoie la confirmation.

**Preuves** (12/12/2026, Node 22, PostgreSQL 16 local chargé comme en CI).
- `api/test/practitioners.e2e-spec.ts`, « qualifications verrouillées après validation KYC… » : 403 sur numéro,
  diplômes, certifications et spécialité (base inchangée), 200 sur présentation, langues, expérience, rayon et communes ;
  nouveau justificatif → `pending` → numéro modifiable ; nouvelle validation → de nouveau 403.
- `api/test/session-limits.e2e-spec.ts` (nouveau) : patient 30 jours glissants bornés à 90 jours puis 401 ; administrateur
  30 min bornées à 12 h puis 401 ; 403 `STEP_UP_REQUIRED` sur les quatre routes, mauvais mot de passe 401 avec compteur
  incrémenté, confirmation acceptée et compteur remis à zéro, jeton refusé comme jeton d'accès et pour un autre compte.
  `group-sessions-finance` et `appointments-payments` envoient désormais la confirmation.
- `api/src/auth/tokens.service.spec.ts` : durées par rôle, plafond à la rotation, refus au-delà, séparation des secrets.
- SQL : `150_session_limits.sql` appliqué deux fois sur la base locale existante et sur une base neuve contenant des
  sessions (familles de 100 et 2 jours retrouvées), retour arrière puis réapplication OK.
- API : `npm run typecheck` OK, `npm test -- --runInBand` 244/244, `npm run build` OK, `npm run test:e2e` 15 suites,
  197 tests OK (suite S3 ignorée faute de MinIO local, exigée en CI).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm run build` OK, `npm test` 438/438, dont
  `IdleTimeout.test.tsx` (visite de 90 min sans déconnexion, plafond de 4 h, autre onglet),
  `ProfessionalProfileSection.test.tsx` (dossier validé : rayon modifiable, qualifications verrouillées) et
  `AdminRowDialogs.test.tsx` (confirmation avant remboursement, erreur, annulation, rejeu après expiration).
- Navigateur : `npx playwright test --project chromium` 41/41.
- Non joué : projets WebKit (démon Docker indisponible dans cet environnement), recette sur appareil réel, application
  du fichier 150 sur le VPS.

## 103. Agendas de rendez-vous et de disponibilité : un créneau demandé est bloqué, la durée et les horaires réels comptent (lot D) — 12 décembre 2026

**Origine.** Revue du fonctionnement des deux agendas (prise de rendez-vous du patient, disponibilités du praticien).
Six défauts relevés : aucun contrôle de double réservation ; l'API ne revérifiait pas le créneau quand le patient
choisissait un praticien ; durée ignorée ; grille fixe 08:00–18:00 à l'écran au lieu des horaires du praticien ;
exception « disponible » traitée différemment par l'écran et l'API ; heure du serveur (UTC) au lieu de l'heure du Bénin.
L'équipe a validé la règle : **un créneau est bloqué dès la demande** (`awaiting_practitioner`), pas seulement à la confirmation.

**Règles (module propriétaire `api/src/appointments/booking-rules.ts`, testé par `booking-rules.spec.ts`).**
- Fenêtres du jour : exception « indisponible » → aucune ; sinon plages hebdomadaires actives du jour
  (`practitioner_availability`) ; exception « disponible » un jour sans plage → 08:00–18:00 (`EXCEPTION_DAY_WINDOW`).
  L'écran de prise de rendez-vous applique désormais la même lecture de l'exception (elle décide du jour).
- Un rendez-vous doit tenir entier dans une fenêtre (`time + duration`, 60 min par défaut) et ne chevaucher aucun
  rendez-vous du praticien dans les statuts bloquants `awaiting_practitioner`, `pending_payment`, `pending`, `confirmed`,
  `in-progress`. Annulé, refusé, terminé ou en attente de confirmation de fin libèrent le créneau.
- Date et heure jugées à l'heure du Bénin (`Africa/Porto-Novo`, UTC+1) : jour passé ou heure déjà passée refusés.
- Concurrence : verrou consultatif `appointments:practitioner:<id>` pris dans la transaction de création, d'acceptation
  et de réattribution, avant la relecture de l'agenda du jour.

**API.**
- `POST /appointments` avec praticien choisi : 409 `SLOT_UNAVAILABLE` hors des horaires (ou jour non travaillé), 409
  `SLOT_TAKEN` si un rendez-vous bloquant chevauche. Sans praticien : la recherche du plus proche ignore les praticiens
  occupés ; le repli « hors créneau » (admins prévenus, comportement existant) ne retient plus qu'un praticien sans
  rendez-vous qui chevauche.
- Acceptation (`/respond` `accept`) : 409 `SLOT_TAKEN` si un autre rendez-vous bloquant chevauche déjà (données
  antérieures aux règles) ; la demande reste `awaiting_practitioner`.
- Refus avec réattribution : le remplaçant doit être libre sur le créneau, revérifié sous son verrou ; sinon refus
  notifié au patient (`rejected`, `reassignedTo: null`). La date relue en base est normalisée en AAAA-MM-JJ
  (`toDateOnly`) avant le calcul du jour de semaine (durcissement : le test rejoué sur le code de `main` montre que la
  réattribution vers un praticien libre y fonctionnait déjà ; le défaut prouvé était la réattribution vers un praticien occupé).
- `GET /practitioners/:id/slots?date=&duration=` (authentifié, nouveau) : `{ date, duration, slots, reason }`, créneaux
  libres au pas de 30 min, `reason` ∈ `past_day`, `day_off`, `no_availability`, `full` ou `null` ; 404 praticien inconnu.
- `GET /practitioners/available` accepte `duration` (15–480, défaut 60) ; `isAvailableAt` suit les mêmes règles
  (fenêtres, chevauchement, heure du Bénin). Routes, formats de réponse et autres champs inchangés.
- Aucune évolution SQL.

**Front.**
- `NewAppointmentDialog` (praticien présélectionné) affiche les créneaux servis par l'API (`usePractitionerFreeSlots`,
  `src/hooks/useAvailability.ts`) au lieu de la grille fixe, avec un message par cas (jour passé, congé, pas d'horaires,
  journée complète, erreur de chargement). Sur 409, l'heure choisie est effacée, les créneaux rechargés et la fenêtre
  reste ouverte. Durée commune `APPOINTMENT_DURATION_MINUTES` (60) dans `useAppointments`.

**Adaptations de tests liées à la règle.** Les praticiens de `appointments-payments.e2e-spec.ts`, de la campagne FedaPay
sandbox et des guides (`tests/guides/global-setup.ts`, jours ouvrés) reçoivent des plages horaires ; trois horaires de test
qui se chevauchaient sur un même praticien sont décalés ; le cas « hors créneau » vise 05:00.

**Effet en exploitation.** Un praticien sans aucune plage horaire n'est réservable que par la recherche sans praticien
(repli hors créneau). À l'écran, il l'était déjà peu (grille masquée sans plage) : vérifier avant ouverture que les
praticiens validés ont renseigné leurs horaires.

**Preuves** (12/12/2026, Node 22, PostgreSQL 16 local chargé comme en CI).
- `api/test/booking-slots.e2e-spec.ts` (nouveau, 6 tests) : créneaux 60 et 90 min, congé, jour passé, exception
  disponible ; 409 `SLOT_UNAVAILABLE` (hors plage, débordement, congé) ; deux demandes simultanées sur 09:00 et 09:30
  (`Promise.all`) → une 201, une 409 `SLOT_TAKEN`, un seul rendez-vous en base ; créneau pris retiré de `/slots` et de
  `/available` puis rendu à l'annulation ; acceptation refusée sur chevauchement hérité ; réattribution vers un praticien
  libre, jamais vers un praticien occupé (ce dernier cas échoue sur le code de `main` : réattribué à « Doc Relais » occupé).
- API : `npm run typecheck` OK, `npm test -- --runInBand` 35 suites, 250/250, `npm run build` OK, `npm run test:e2e`
  16 suites, 203 tests OK (suite S3 ignorée faute de MinIO local, exigée en CI).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm run build` OK, `npm test` 441/441, dont
  trois nouveaux cas de `NewAppointmentDialog.test.tsx` (créneaux de l'API seulement, journée complète, 409 → rechargement).
- Navigateur : `npx playwright test --project chromium` 41/41.
- Non joué : projets WebKit (démon Docker indisponible), guides et recette sur pile complète, recette sur appareil réel.

## 104. Paiement relancé pendant qu'un paiement est ouvert : faux « échec », bouton illisible, aucune vérification chez FedaPay — 12 décembre 2026

**Origine.** Capture de l'équipe en recette sandbox (12/12) : paiement MTN avec le numéro de succès `0166000001`.
La fenêtre affichait « Le paiement a échoué ou a été annulé » et un toast rouge « Paiement déjà en cours… patienter
1 minute(s) », avec un bouton « Annuler et réessayer » blanc sur blanc. Ce n'était pas un refus de FedaPay : l'API
avait répondu 409 `PAYMENT_IN_PROGRESS` à une seconde tentative, lancée moins de 2 minutes
(`PAYMENT_PENDING_TIMEOUT_MINUTES`) après la première, sans consulter FedaPay.

**Défauts corrigés.**
1. API (`PaymentsService.create`) : un paiement ouvert de moins de 2 min était refusé sans regarder FedaPay. Un patient
   qui avait validé sur son téléphone (webhook pas encore reçu) se voyait répondre « paiement en cours » ; un paiement déjà
   refusé ou annulé chez FedaPay le faisait attendre. Désormais FedaPay est interrogé d'abord, quel que soit l'âge :
   approuvé → paiement `paid`, rendez-vous confirmé, 409 `ALREADY_PAID` (l'écran affiche « Rendez-vous déjà payé ») ;
   refusé, expiré ou annulé → l'ancien est annulé et le nouveau paiement est créé sans attente ; toujours en attente →
   409 `PAYMENT_IN_PROGRESS` comme avant (aucun double encaissement possible). Format de réponse inchangé.
2. Front (`FedaPayWidget`) : le 409 `PAYMENT_IN_PROGRESS` n'est plus affiché comme un échec. La fenêtre passe à l'état
   « Un paiement est déjà ouvert pour ce rendez-vous », avec le message du serveur et deux boutons dans la fenêtre :
   « Vérifier le paiement » (`POST /payments/:id/sync` : payé → confirmé et fermeture ; refusé ou annulé → retour au
   formulaire ; en attente → message) et « Annuler et réessayer » (`POST /payments/:id/cancel`, retour au formulaire
   prérempli, sans rechargement de la page). Le bouton illisible du toast est supprimé.
3. Front : après une fenêtre FedaPay fermée, l'état « échec » n'avait plus aucune action (formulaire masqué) ; un bouton
   « Réessayer » rouvre le formulaire.

**Ce qui reste à confirmer sur la recette.** La première tentative de la capture n'a pas pu être relue d'ici (pas
d'accès à la base de recette). Après déploiement en recette : refaire le parcours MTN `0166000001` ; en cas de 409,
« Vérifier le paiement » doit confirmer un paiement validé. Côté VPS, `deploy/vps/fedapay-observe.sh` montre le statut
FedaPay et les webhooks reçus : un paiement approuvé chez FedaPay mais resté `pending` en base signale un webhook qui
n'arrive pas (webhook sandbox n° 1471, document 16 §2.4).

**Preuves** (12/12/2026, Node 22, PostgreSQL 16 local).
- `api/test/appointments-payments.e2e-spec.ts`, « nouvelle tentative juste après la première… » : FedaPay `declined` →
  201 immédiat et ancien paiement `canceled` ; FedaPay `approved` → 409 `ALREADY_PAID`, rendez-vous `confirmed` ;
  FedaPay `pending` → 409 `PAYMENT_IN_PROGRESS`. Sur le code de `main`, ce test échoue (409 au lieu de 201).
- `src/components/__tests__/FedaPayWidget.test.tsx` : 409 sans affichage d'échec, vérification payée → confirmé et
  fermeture, vérification en attente, annulation puis nouveau paiement, « Réessayer » après fermeture du widget.
- `tests/browser/compatibility.spec.ts` : fenêtre « paiement déjà ouvert » à 320 et 390 px, boutons lisibles, sans débordement.
- API : `npm run typecheck` OK, `npm test -- --runInBand` 250/250, `npm run build` OK, `npm run test:e2e` 16 suites,
  204 tests OK (suite S3 ignorée faute de MinIO local).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 444/444, `npm run build` OK,
  `npx playwright test --project chromium` 42/42.
- Non joué : WebKit local (Docker indisponible), paiement réel en recette (clé sandbox non fournie à cette session).

## 105. Logos MTN et Moov Money à la place des émojis dans les écrans de paiement — 12 décembre 2026

**Demande.** Les moyens de paiement s'affichaient avec des émojis (📱 pour MTN, 💰 pour Moov) : l'équipe veut les logos des
deux réseaux.

**Fichiers.** Aucun logo n'était joignable depuis la session (sites MTN, Moov et FedaPay bloqués, absents de npm) ; avec
l'accord de l'équipe, ils sont repris de Wikimedia Commons : logo MTN actuel (fond jaune, ovale noir, domaine public) et
logo Moov Money (losange orange, CC BY-SA 4.0). Réduits à 160 px dans `src/assets/operators/` (≈ 10 Ko chacun, intégrés
au build). Provenance, licences et procédure de remplacement par les fichiers d'un kit de marque officiel :
`src/assets/operators/SOURCES.md`.

**Écrans.** `src/lib/operator-logos.ts` (liste et type), `src/components/OperatorLogo.tsx` (image avec texte
alternatif « MTN » / « Moov Money »).
- Choix du moyen de paiement : `FedaPayWidget` (rendez-vous), `GroupSessionPaymentWidget` et
  `RetryGroupSessionPaymentWidget` (séances de groupe) ; `MOBILE_MONEY_PROVIDERS` perd son champ `icon`,
  `MOBILE_MONEY_PROVIDER_LIST` donne l'ordre d'affichage avec l'identifiant.
- Patient, « Mes moyens de paiement » (`PaymentsSection`) : logo devant chaque numéro enregistré et dans la liste
  « Opérateur ».
- Praticien et coach, informations de reversement (`PaymentInfoSection`) : logo à la place de l'icône téléphone pour MTN
  et Moov ; le compte bancaire garde son icône.

**Preuves** (12/12/2026). `FedaPayWidget.test.tsx` : logos présents (« MTN », « Moov Money »), plus d'émoji ;
`tests/browser/compatibility.spec.ts` : logos visibles et chargés (`naturalWidth` > 0) dans la fenêtre de paiement à 320
et 390 px, sans débordement. Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 445/445,
`npm run build` OK, `npx playwright test --project chromium` 42/42. Non joué : WebKit local (Docker indisponible).

## 106. Formulaire FedaPay intégré resté gris et relecture de la documentation sandbox — 12 décembre 2026

**Constat.** En recette, la zone du formulaire FedaPay intégré reste grise (icône de nuage) après « Payer ». L'équipe
demande aussi si la documentation du sandbox FedaPay a changé.

**Documentation FedaPay relue le 12/12/2026** (`docs.fedapay.com`, journal des modifications et page « Envoi de
requêtes »).
- 7 novembre 2025 : `momo_test` devient l'**unique** mode Mobile Money du sandbox. Il remplace les anciens
  environnements de test opérateurs (MTN, Moov…), qui sont retirés.
- Numéros de test : succès avec **64000001** et **66000001** uniquement ; tout autre numéro simule un échec.
- Les autres entrées (solde consolidé, compte Tap & Go et KYC, champ description des reversements) ne touchent pas
  l'intégration Domicares.
- Ces règles rejoignent les constats déjà notés : document 09 §4 bis (`momo_test` seul ouvert) et document 16 §6, ligne
  8 (paiements `0166000001` et `0164000001` réussis depuis l'interface le 12/11, transactions créées avec `mtn_open` /
  `moov`).
- Le mode transmis à la création de la transaction reste donc inchangé. Un passage à `momo_test` côté API a été
  envisagé, puis écarté : il n'est pas vérifiable sans clé sandbox, et le parcours actuel a déjà abouti en recette.

**Cause probable de la zone grise.** Le formulaire intégré est une page de `sandbox-checkout.fedapay.com` chargée
dans un cadre. Depuis la session, ce domaine (autorisé) coupe la connexion TLS : réinitialisation avec curl, 502 dans
Chromium, à 15:20 et de nouveau à 15:26 UTC. Pendant ce temps, `checkout.fedapay.com` et `sandbox-api.fedapay.com`
répondent. Un cadre dont la page ne charge pas reste gris. L'incident vient du sandbox FedaPay, pas de Domicares. Le
navigateur de l'équipe n'a pas pu être observé directement.

**Corrections (front uniquement).**
- `FedaPayPageFallback` est affiché sous le formulaire intégré des trois widgets de paiement : `FedaPayWidget`,
  `GroupSessionPaymentWidget` et `RetryGroupSessionPaymentWidget`. Il propose : « Le formulaire ne s'affiche pas ?
  Ouvrir la page de paiement FedaPay ».
  - Le lien mène à la page FedaPay de la **même** transaction : l'URL `paymentUrl` renvoyée par l'API, déjà mémorisée
    (§56).
  - `fedapayPageUrl` (`lib/fedapay-phone.ts`) ne retient que les URL HTTPS de `fedapay.com` et de ses sous-domaines.
  - Aucune nouvelle transaction n'est créée. La confirmation passe comme avant par le webhook et la vérification du
    statut.
- `FedaPaySandboxNumbers` (sandbox seulement) n'affiche plus de numéro par opérateur. Il indique : paiement réussi
  avec `+229 01 66 00 00 01` ou `+229 01 64 00 00 01`, MTN comme Moov ; échec simulé avec tout autre numéro.

**Preuves** (12/12/2026, Node 22).
- `FedaPayWidget.test.tsx` :
  - nouveaux numéros affichés ;
  - lien de repli présent avec une URL `https://sandbox-process.fedapay.com/…` ;
  - lien absent pour une URL qui n'est pas servie par FedaPay.
- Front :
  - `npx tsc --noEmit -p tsconfig.app.json` OK ;
  - `npm run lint` OK ;
  - `npm test` 447/447 ;
  - `npm run build` OK ;
  - `npx playwright test --project chromium` 42/42.
- API inchangée : `npm test -- --runInBand` 250/250. `npm run test:e2e` : 16 suites, 204 tests OK, la suite S3 étant
  ignorée.

**Non joué.**
- Paiement sandbox réel : clé non fournie à cette session.
- Ouverture de la page de repli : domaine `sandbox-process.fedapay.com` non autorisé depuis la session.
- WebKit local.

**À rejouer en recette après déploiement** :
- un paiement avec `0166000001` ;
- si le cadre reste gris, le lien de repli ;
- un relevé de la disponibilité de `sandbox-checkout.fedapay.com` depuis le poste.

**Recette (12/12/2026, signalé par l'équipe après déploiement)** : le formulaire intégré ne s'affichant pas, le paiement
sandbox **a abouti** par le lien « Ouvrir la page de paiement FedaPay ». Le repli fonctionne sur la même transaction.
Restent à relever :
- l'état du paiement et du rendez-vous dans Domicares (`paid` / `confirmed`) ;
- la disponibilité de `sandbox-checkout.fedapay.com` depuis un poste de l'équipe, pour savoir si le formulaire intégré
  revient de lui-même.

## 107. Nouveau logo DomiCares (recette et production) — 15 décembre 2026

**Demande.** L'équipe remplace le logo (stéthoscope et maison) par son nouveau logo : quatre cercles tangents (bleu
`#3A81BF`, blanc, vert `#65D895`, blanc) au-dessus du mot « DomiCares » argenté.

**Source et génération.**
- Fichier fourni : `scripts/brand/domicares-logo-source.jpg` (capture de 738 × 589 px).
- `scripts/brand/generate-logo.py` (Python 3 et Pillow) produit tous les fichiers :
  - l'emblème est redessiné d'après les mesures du fichier source (centre, rayons, couleurs moyennes) : il reste net à
    toutes les tailles ;
  - le mot « DomiCares » est repris tel quel du fichier, fond blanc rendu transparent.
- Pour un nouveau fichier source, remplacer l'image et ajuster les mesures en tête du script.

**Fichiers remplacés.**

| Usage | Fichier | Contenu |
|---|---|---|
| En-tête, pied de page, rapport de consultation PDF (nom écrit à côté) | `src/assets/logo.png` | emblème seul, fond transparent |
| Relevés de revenus PDF du praticien et du coach | `src/assets/logo-full.png` (nouveau) | emblème et mot |
| Onglet du navigateur | `public/favicon.png`, `public/favicon.ico` | emblème ; l'ICO devient un vrai fichier ICO 16 à 64 px |
| Application installée et notifications | `public/pwa/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `icon.svg` | emblème sur fond blanc |
| Icône masquable de la PWA | `public/pwa/icon-maskable.png` | emblème dans la zone sûre |

- Dans les relevés de revenus, le logo était étiré dans un cadre de 40 × 15 mm. Il garde désormais ses proportions dans
  ce cadre (`PayoutsSection`, `CoachPayoutsSection`).
- La couleur de thème (`#0284c7`) et les textes sont inchangés.
- La version du service worker inclut ces icônes (`vite.config.ts`) : les applications installées se voient proposer
  la mise à jour.

**Preuves** (15/12/2026, Node 22).
- Front : `npx tsc --noEmit -p tsconfig.app.json` OK, `npm run lint` OK, `npm test` 447/447, `npm run build` OK,
  `npx playwright test --project chromium` 42/42.
- Build servi en local : logo chargé (512 px naturels) dans l'en-tête et le pied de page, à 390 et 1 280 px, sans
  débordement.

**Non joué.**
- Génération d'un relevé PDF depuis l'interface.
- Icône de l'application déjà installée sur iPhone : iOS peut garder l'ancienne icône jusqu'à réinstallation.

**Mise en ligne.**
1. Fusion dans `main` : la recette se déploie automatiquement (`deploy-vps.yml`).
2. Après contrôle en recette, la production se lance par le déploiement manuel « production » (approbation requise).

## 108. Dépendances : avis de sécurité Vite (critique) et vulnérabilités modérées de l'API — 17 décembre 2026

**Constat.**
- La PR #258 restait rouge alors que son code passait. Le job « Typecheck, tests, build (Vite) » de Web CI s'arrêtait à
  `npm audit --audit-level=high` : l'avis critique GHSA-p4f5-76q4-ffq7 (serveur de développement Vite exposé au réseau,
  exécution de code à distance) touche Vite 7.0.0 à 7.3.7, et le lockfile verrouillait la 7.3.7. Toute PR touchant le
  front était bloquée de la même façon.
- `npm audit` dans `api/` signalait 14 vulnérabilités modérées, sous le seuil bloquant de la CI : `semver`, `fast-uri`
  (via Fastify), `glob` et `minimatch` (via Jest, `test-exclude` et `@fastify/static`).

**Correction du front** (commit `b9754b9`, poussé sur la branche de la PR #258).

| Paquet | Avant → après | Avis | Moyen |
|---|---|---|---|
| vite | 7.3.7 → 7.3.8 (`^7.3.8` dans `package.json`) | GHSA-p4f5-76q4-ffq7 (critique) | version corrigée |
| semver | 6.3.1 → 6.3.2 | GHSA-rfgr-cjwv-66j6 (modéré) | `npm audit fix` |

**Correction de l'API** (commit `7d9f88f`, PR #261).

| Paquet | Avant → après | Avis | Moyen |
|---|---|---|---|
| semver | 6.3.1 → 6.3.2, 7.8.5 → 7.8.6 | GHSA-rfgr-cjwv-66j6 | `npm audit fix` |
| fast-uri | 4.2.1 → 4.2.4 | GHSA-w74x-v6f9-j3xg, GHSA-xhq7-xmqj-769h, GHSA-wjr9-j795-jxcr, GHSA-333x-w4r6-6crp | nouvelle résolution dans la plage `^4.0.0` de Fastify, sans override |
| glob | 13.0.7 → 14.0.9 | GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g | override `"glob": "^14.0.9"` |
| minimatch | 10.2.6 → 11.0.13 | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | amené par glob 14 ; override sous `test-exclude` seulement |

- Pourquoi des overrides : Jest 30.5.2 (dernière version), `test-exclude` 8.0.0 et `@fastify/static` 10.1.3 demandent
  `glob ^13`, et la branche 13 n'a pas de version corrigée.
- Compatibilité vérifiée : ces paquets n'appellent que `glob()`, `glob.sync` et `minimatch()`, conservés en glob 14 et
  minimatch 11. Les changements de ces versions portent sur des API qu'ils n'utilisent pas (`makeRe`, `debug`,
  `Pattern#isRegExp`, streams).
- L'override de `minimatch` est limité à `test-exclude` : les autres paquets gardent leurs anciennes branches de
  minimatch, non concernées par les avis.
- Overrides de `api/package.json` après correction : `fastify`, `glob`, `js-yaml`, `test-exclude` (avec `minimatch`),
  `ws`. Aucun code applicatif modifié.

**Preuves** (17/12/2026, Node 22.23).
- Front, en local : `npm audit` 0 vulnérabilité, `npx tsc --noEmit -p tsconfig.app.json` OK, `npm test` 447/447,
  `npm run build` OK, `npm run lint` OK.
- PR #258 en CI sur `b9754b9` : Web CI et recette navigateur (Chromium et WebKit iPhone) réussies ; PR fusionnée.
- API, en local : `npm audit` 0 vulnérabilité, `npm run typecheck` OK, `npm test -- --runInBand` 35 suites et 251/251,
  `npm run build` OK.
- API, `npm run test:e2e` sur un cluster PostgreSQL 16 jetable (schéma natif chargé comme en CI) : 209 réussis,
  5 ignorés (suite S3, MinIO absent en local).
- PR #261 en CI sur `7d9f88f` : API CI (typecheck, build, e2e PostgreSQL 16 avec MinIO), Web CI et recette navigateur
  réussies ; PR fusionnée.

**Portée en production.**
- L'avis Vite vise le serveur de développement, que la production n'utilise pas : elle sert le build statique.
- `fast-uri` (Fastify) et `glob` (`@fastify/static`) font partie des dépendances d'exécution de l'API : la correction
  n'y prend effet qu'au prochain déploiement.

**Mise en ligne** (17/12/2026).
- Recette : correctif de l'API déployé à la fusion de #261 (`deploy-vps.yml` run 184), puis recette à `755352e`
  (run 186, `success`, santé OK). Le run 182, lancé par la fusion de #258, a échoué avant toute commande sur le VPS
  (connexion SSH expirée).
- Production : `755352e` déployé par le run 187 (`workflow_dispatch`, cible `production`, approbation de
  `malcomx2022`). Tentative 1 en échec sur la même expiration SSH, sans effet sur le serveur ; tentative 2 `success`
  à 15:15 UTC, « API disponible après déploiement de 755352e… ». Détail : document 16, §1, ligne « Mise en production
  du 17 décembre ».
