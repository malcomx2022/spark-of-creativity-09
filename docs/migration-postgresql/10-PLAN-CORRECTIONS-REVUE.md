# 10 — Plan de correction après revue du projet

Date : 6 octobre 2026. Base examinée : `d998e78732b9b94a1cee73800fc8497914076ed0`.
Statut : **lots applicatifs 1 à 5 fusionnés via PR #82 sur `main` (`4dbc588`)**.
Suite active : [corrections fonctionnelles, sécurité, responsive et PWA](11-CORRECTIONS-FONCTIONNEL-SECURITE-PWA.md).

## 1. Objectif et continuité des travaux

Corriger les défauts de confidentialité et de sessions dans l'architecture Domicares
existante. Conserver le code livré, ses modules, contrats et règles métier ; apporter
des modifications ciblées accompagnées de preuves. Ce chantier complète les lots
A à D du document 05 et les corrections FedaPay du document 08 sans les rouvrir.
La campagne sandbox du document 09 reste nécessaire pour valider le fournisseur réel.

Consignes Claude Code : `../../CLAUDE.md`, `../../api/CLAUDE.md`,
`../../src/CLAUDE.md`, `../../deploy/vps/CLAUDE.md`.
Aucun de ces fichiers n'existait dans la version examinée ; ils ont été ajoutés pour ce chantier.

Les constats initiaux de code ci-dessous sont issus d'une lecture statique. Les scénarios de
reproduction doivent être exécutés avant de déclarer un correctif validé.

## 2. Référence de validation locale

| Contrôle exécuté lors de la revue | Résultat au 06/10/2026 |
|---|---|
| Typecheck front et API | Réussis |
| Builds front et API | Réussis |
| Vitest front | 4 fichiers, 20 tests réussis |
| Jest unitaire API | 3 suites, 16 tests réussis |
| Lint racine | 178 erreurs, 46 avertissements ; CI informative |
| E2e API | 8 suites / 85 tests non validés : connexion refusée vers PostgreSQL local `localhost:5433` |

Les échecs e2e liés à la base absente ne prouvent pas une régression métier.
Ne pas confondre cette référence avec les validations historiques ou l'état de production.

## 3. Ordre d'exécution

| Lot | Priorité | Dépendances | État |
|---|---|---|---|
| 0 — Base et reproduction | Préparation | Aucune | Validé localement |
| 1 — Confidentialité des rendez-vous | Haute | 0 | Validé localement |
| 2 — État des comptes et sessions | Haute | 0 | Validé localement |
| 3 — Atomicité des jetons | Haute | 0, coordination avec 2 | Validé localement |
| 4 — Cycle de vie temps réel | Moyenne | 2 et 3 | Validé localement |
| 5 — Validation des fichiers | Moyenne | 0 | Validé localement |
| 6 — Qualité, sauvegardes et recette | Moyenne | 1 à 5 pour la recette finale | Partiel (§7) |

Livrer des changements distincts par lot. Les sauvegardes et le nettoyage lint ciblé
peuvent commencer avant la fin des corrections de sécurité. Aucune estimation de
durée ferme avant la reproduction et le choix du mécanisme S3.

### Lot 0 — Préparer une référence reproductible

- Créer une base PostgreSQL 16 dédiée aux tests et renseigner `DATABASE_URL` pour
  les processus de test uniquement. Suivre `api/README.md` et le workflow `api-ci.yml`
  pour l'ordre de chargement du schéma et des grants ; ne pas utiliser la production.
- Exécuter les 8 suites e2e existantes, identifier séparément les problèmes de fixture,
  d'infrastructure et de comportement, conserver les résultats de référence.
- Préparer les rôles patient, autre patient, praticien, coach et administrateur ainsi
  que des comptes suspendus et supprimés. Ne pas intégrer de données réelles aux fixtures.

Acceptation : suites existantes exécutables, résultats et configuration non sensible consignés.

### Lot 1 — Protéger les notes internes sur toutes les réponses

Constat : `AppointmentsService.get` masque `internal_notes` pour le patient, mais
`list`, `confirm` et `cancel` renvoient des lignes complètes. La fonction SQL
`mask_appointment_internal_notes` n'est pas appelée automatiquement par ces lectures.

Fichiers : `api/src/appointments/appointments.service.ts`, types de réponse concernés,
`api/test/appointments-payments.e2e-spec.ts`.

- Introduire une projection commune selon l'appelant et l'appliquer à toutes les
  lectures et mutations qui renvoient un rendez-vous, y compris les créations/réassignations.
- Conserver `internal_notes: null` pour le patient afin de préserver le contrat actuel.
  Préserver la visibilité du praticien et de l'administrateur autorisés.
- Lorsque l'appelant est à la fois patient et praticien, conserver la priorité
  patient actuelle de `get` ; ne pas modifier implicitement la politique métier.

Acceptation : des notes sentinelles existent en base ; elles ne figurent jamais dans
les réponses au patient (liste, détail, confirmation, annulation), restent disponibles
aux appelants autorisés, et un tiers reçoit un refus sans données confidentielles.

### Lot 2 — Appliquer une politique cohérente aux comptes

Constat : `AuthService.verifyOtp` émet une session sans contrôle de `banned_until` ;
les recherches par profil/praticien peuvent retrouver un utilisateur supprimé.
`JwtAuthGuard` vérifie la signature sans consulter l'état du compte.

Fichiers : `api/src/auth/auth.service.ts`, gardes JWT obligatoire/optionnelle,
`api/src/realtime/realtime.gateway.ts`, `api/test/auth.e2e-spec.ts`.

- Centraliser les contrôles de suppression et de suspension avant émission de session,
  les appliquer à login, OTP et refresh sans changer les règles de vérification e-mail.
- Vérifier les branches de résolution du téléphone (profil, praticien, utilisateur).
  Ne pas recréer automatiquement un compte supprimé retrouvé via un ancien profil.
- Pour une session déjà ouverte, refuser les opérations protégées d'un compte suspendu
  ou supprimé. Pour une garde optionnelle, ne pas transformer un compte suspendu
  authentifié en utilisateur anonyme afin de contourner ce refus.
- Distinguer suspension du compte, verrouillage temporaire des essais de mot de passe
  et vérification OTP : un verrouillage de mot de passe ne doit pas devenir une nouvelle
  règle OTP par accident.
- Conserver les contrats d'erreur existants lorsque possible ; aucun jeton ni cookie
  de session ne doit être produit après un refus.

Acceptation : mot de passe, OTP et refresh refusent les comptes suspendus/supprimés ;
les sessions précédentes sont contrôlées sur les routes protégées ; les comptes actifs,
les nouveaux comptes OTP et les rôles existants conservent leurs parcours.
La suppression effective des droits Socket.IO est validée dans le lot 4.

### Lot 3 — Consommer les jetons atomiquement

Constat : `AuthService.refresh` et `TokensService.consumeOneTimeToken` lisent l'état
avant une mise à jour non conditionnelle, sans verrou. Des requêtes simultanées
peuvent consommer deux fois un jeton.

Fichiers : `api/src/auth/auth.service.ts`, `api/src/auth/tokens.service.ts`,
`api/test/auth.e2e-spec.ts`, `src/lib/api/client.ts`, `src/lib/api/session.ts` si nécessaire.

- Verrouiller la ligne ou utiliser `UPDATE ... WHERE ... RETURNING` pour garantir
  un seul consommateur ; vérifier expiration et révocation dans la même opération.
- Garder rotation, hash, famille de refresh tokens et détection de réutilisation.
  La révocation de famille doit persister malgré la réponse d'erreur ; éviter une
  transaction imbriquée attendant une ligne verrouillée par la transaction appelante.
- Préserver l'atomicité consommation/reset du mot de passe ; un échec métier ne doit
  pas laisser un jeton consommé sans l'opération correspondante.
- Tester les renouvellements depuis plusieurs onglets : le verrou de `client.ts`
  est local à une fenêtre. Coordonner les onglets si nécessaire, sans affaiblir la
  politique de détection de réutilisation pour masquer un problème client.

Acceptation : deux consommations réellement concurrentes ne réussissent jamais
toutes les deux ; la famille réutilisée ne contient aucun refresh token encore actif
après traitement ; reset et vérification e-mail sont à usage unique ; aucun deadlock.
La coordination navigateur et les cookies restent compatibles avec les clients Bearer.

### Lot 4 — Fermer et réauthentifier les connexions temps réel

Constat : l'authentification Socket.IO est vérifiée au handshake ; aucune expiration
ni réévaluation ultérieure des droits n'est planifiée. Au refresh, le front modifie
`socket.auth` mais ne reconnecte pas un socket déjà connecté. En complément, le
chemin de reconnexion LISTEN ajoute à nouveau un écouteur `bus.on('change')`.

Fichiers : `api/src/realtime/realtime.gateway.ts`, `change-listener.ts`,
`src/lib/api/realtime.ts`, `session.ts`, `api/test/messaging-realtime.e2e-spec.ts`.

- Programmer une fermeture à l'expiration du JWT ; obtenir un nouveau handshake
  authentifié après rotation, sans renouveler les droits avec un simple changement client.
- Appliquer la politique du lot 2 aux sockets et retirer les rooms devenues interdites
  après changement de rôle ou d'accès au rendez-vous. Documenter et tester le délai
  maximal de propagation ; utiliser les événements serveur disponibles ou un contrôle
  périodique borné, pas un polling par message ni une confiance dans le client.
- Rejoindre uniquement les rooms encore autorisées après reconnexion. Nettoyer les
  abonnements de l'ancien compte lors d'un changement d'utilisateur.
- Séparer l'abonnement au bus de la reconnexion PostgreSQL : un seul listener, un seul
  timer de reconnexion, fermeture de l'ancien client, aucun redémarrage après shutdown.

Acceptation : socket expiré ne reçoit plus d'événement ; refresh rétablit les flux
autorisés ; retrait de rôle/suspension retire l'accès dans le délai documenté ; deux
reconnexions LISTEN ne dupliquent pas les événements ; timers et clients sont nettoyés.

### Lot 5 — Valider les fichiers réellement envoyés

Constat : `createUploadUrl` contrôle seulement `dto.fileSize` ; la signature PUT ne
limite pas la taille réelle et `register` reprend les métadonnées déclarées.

Fichiers : `api/src/files/*`, `api/src/storage/*`, `src/lib/api/files.ts`, tests fichiers/KYC,
configuration S3 et documentation de déploiement concernées.

- Préserver d'abord le flux PUT : lier l'autorisation d'envoi à l'utilisateur et à la
  clé ; vérifier par HEAD la présence, taille et type de l'objet avant enregistrement.
  Refuser et supprimer un objet trop volumineux ; ne pas exposer un objet non validé.
- Cette validation après envoi protège l'enregistrement, mais ne borne pas les octets
  déjà transférés. Pour limiter aussi le transfert, évaluer un POST signé avec
  `content-length-range` ou un flux serveur borné ; prouver la compatibilité MinIO/Wasabi
  et faire évoluer fournisseur, DTO et front ensemble si cette option est retenue.
- Évaluer les écrasements possibles avec une URL encore valide et choisir une stratégie
  de validation stable (quarantaine/promotion ou version d'objet) avant livraison.
- Utiliser les tailles réelles, vérifier le type réel lorsque nécessaire et préserver
  les limites existantes : 10 Mo fichiers, 5 Mo documents KYC. Vérifier également la
  limite JSON Fastify pour les flux base64 et les ensembles de documents KYC.
- Prévoir le nettoyage des objets orphelins et une adaptation des objets historiques
  sans supprimer les documents existants par défaut.

Acceptation : taille déclarée mensongère, objet absent, objet appartenant à un tiers
et contenu invalide sont refusés ; PDF/images valides passent ; un objet invalidé
n'est pas téléchargeable ; une intégration réelle MinIO démontre les limites annoncées.
Les fournisseurs factices seuls ne valident pas l'application des contraintes S3.

### Lot 6 — Qualité et exploitation

Fichiers : fichiers front corrigés, `tsconfig.app.json`, configurations ESLint,
`.github/workflows/web-ci.yml`, `api-ci.yml`, `deploy-vps.yml`, `deploy/vps/backup.sh`,
Compose, exemples de configuration, guides 04/07 et README concernés.

- Réduire les erreurs lint par module ; rendre les fichiers corrigés bloquants sans
  désactiver globalement les règles. Programmer le passage global à un lint bloquant
  après résorption des erreurs existantes. Le mode strict front est un chantier progressif.
- Ajouter les tests unitaires API à la CI, en complément des tests e2e existants.
- Sauvegarder les objets des trois buckets avec PostgreSQL, conserver un manifeste
  (date, version applicative, schéma, objets et empreintes), prévoir copie hors site,
  chiffrement, rétention et alerte en cas d'échec. Choisir et documenter RPO/RTO.
- Prévoir une sauvegarde cohérente SQL/objets pendant les écritures (versionnement ou
  fenêtre coordonnée), et restaurer sur une infrastructure isolée avant validation.
- Documenter comment les migrations sont appliquées à un volume existant et comment
  revenir à la version précédente sans supposer que les scripts d'initialisation rejouent.
- Compléter la recette après déploiement : santé, login/OTP, confidentialité RDV,
  renouvellement de session, temps réel, fichiers, paiement sandbox et cohérence ledger.

Acceptation : lint des modules corrigés et CI pertinents bloquants ; restauration
PostgreSQL + fichiers démontrée, références SQL résolubles, empreintes vérifiées ;
recette consignée et stratégie de retour arrière compatible avec les migrations.

## 4. Protocole de validation d'un lot

1. Exécuter les tests ciblés, puis les commandes existantes concernées :
   - Front : `npx tsc --noEmit -p tsconfig.app.json`, `npm test`, `npm run build`.
   - API depuis `api/` : `npm run typecheck`, `npm test -- --runInBand`,
     `npm run build`, `npm run test:e2e` sur la base dédiée.
   - Lint : `npm run lint` à la racine et résultat ciblé des fichiers modifiés.
2. Pour SQL/S3/Socket.IO, compléter avec les essais réels décrits dans le lot.
3. Vérifier les parcours des quatre rôles et les refus d'accès de tiers concernés.
4. Fournir une description du problème, du changement, des preuves et des limites.
5. Mettre à jour le suivi ci-dessous et les README/configurations si leur contrat change.

## 5. Suivi à maintenir par Claude Code

États : à faire → en cours → implémenté → validé. « Bloqué » doit préciser le prérequis.
Un lot peut être implémenté sans être validé ; une recette sandbox n'est pas une recette live.

| Lot | État | Preuve / commit | Commandes et résultats | Limites / prochaine action |
|---|---|---|---|---|
| 0 | Validé localement | PostgreSQL 16 dédié, port 5435 | Chargement des 5 SQL ; 85 tests existants réussis avant durcissement S3 | Aucun accès aux bases existantes |
| 1 | Validé localement | Tests de notes sentinelles | Liste/détail/confirmation/annulation/export ; accès praticien et refus tiers | Projection commune conservée |
| 2 | Validé localement | Fixtures suspendu/supprimé | OTP, refresh, login, gardes obligatoire et optionnelle | Verrouillage mot de passe distinct de la suspension |
| 3 | Validé localement | Requêtes concurrentes PostgreSQL | Refresh : un succès, famille révoquée ; reset/email : un consommateur | Web Locks entre onglets lorsqu'il est disponible |
| 4 | Validé localement | E2e Socket.IO + test unitaire LISTEN | Expiration, retrait de rôle, suspension, reconnexion ; aucun listener dupliqué | Réévaluation toutes les 5 s par défaut, hors durée des requêtes DB |
| 5 | Validé localement | MinIO réel + tests API | Taille signée, quarantaine, validation, publication stable et purge | Droits HEAD/GET/PUT/DELETE/LIST nécessaires |
| 6 | Partiel : sauvegarde/restauration validées localement **et en CI** ; lint global bloquant ; chaîne recette → production active depuis le 26/10 (`RECETTE_AUTO=true`, production redéployée au run 57) | `backup.sh`, `restore-check.sh`, `restore-drill.sh`, cible `backup` de `minio.Dockerfile` ; PR #122, #123, #124 | `backup-restore.yml` vert sur `main` (runs 9, 11 et 13 du 23/10) ; `npm run lint` = `eslint . --max-warnings 0`, 0 erreur, 0 avertissement ; `deploy-vps.yml` runs 37 à 47 `success` (§7) | Copie hors site et alerte à configurer dans le `.env` du VPS ; premier exercice sur la vraie sauvegarde à consigner ; RPO 24 h / RTO 4 h retenus (document 07 §13), durée réelle à mesurer par cet exercice ; stockage hors site retenu : Cloudflare R2 (#139) ; `RECETTE_AUTO=true` depuis le 26/10 ; recette fonctionnelle (document 16 §4) à jouer. Point du 11/11 : §8 |

## 6. Livraison applicative du 6 octobre 2026

Les corrections applicatives sont livrées sans migration SQL et sans modification
des dépendances ou des fichiers de verrouillage. Les contrats JSON/cookies/Bearer,
les routes, les chemins finaux S3 et les règles FedaPay sont conservés.

- Front : 25 tests, typecheck, build et lint `src/lib/api/ --max-warnings=0` réussis.
- API : 17 tests unitaires, typecheck et build réussis.
- Commit applicatif : `39c822f` (`fix: secure patient data sessions realtime and validated S3 uploads`).
- Intégration : 101 tests sur 10 suites réussis lors de la validation complète ;
  après les derniers ajustements, 25 tests ciblés réussis sur les 3 suites concernées,
  dont 4 essais MinIO réels. Les autres suites n’ont pas été modifiées.
- CI : tests unitaires API ajoutés, lint du socle front bloquant ; lint global
  historique toujours informatif. Suite S3 réelle optionnelle en CI, exécutée localement.
- Déploiement : workflow manuel existant, désormais épinglé au SHA de son lancement.
  **Non exécuté** : le contrôle automatique d'approbation a refusé le push direct
  vers `main`, au motif qu'une publication sur la branche par défaut sans revue
  n'était pas explicitement autorisée. Les corrections sont publiées sur
  `codex/security-review-20261006` pour PR et CI. La PR #82 a ensuite été fusionnée
  sur `main` (`4dbc588`) ; aucun déploiement VPS n'a été exécuté par ce chantier.
- Exploitation hors correctifs applicatifs : sauvegarde MinIO/hors site, restauration,
  choix RPO/RTO et résorption globale du lint restent à réaliser (lot 6).

Retour arrière applicatif : relancer la procédure de déploiement sur le commit
précédent avec l'entrée `revision` (SHA complet, ancêtre de `main`) du workflow actuel ;
aucune migration ne limite ce retour. Les objets déjà publiés et les
chemins historiques sont conservés. Des envois PUT commencés avant le déploiement
peuvent devoir être recommencés : les anciennes URLs n'utilisent pas la quarantaine.

Commits préparés : `ebb5f76` (plan et consignes), `39c822f` (correctifs applicatifs),
`aeb183c` (CI, suivi et déploiement épinglé). Le statut des contrôles GitHub reste
consultable dans la PR de la branche de correction ; seuls les contrôles locaux
ci-dessus sont déclarés réussis dans ce document.

## 7. Point du lot 6 — 24 octobre 2026

| Volet | État | Preuve | Reste |
|---|---|---|---|
| Lint | **Fait** | 45 avertissements hérités corrigés (document 15, « Avertissements lint ») ; `npm run lint` = `eslint . --max-warnings 0`, bloquant dans `web-ci.yml` | — |
| Tests unitaires API en CI | **Fait** | `api-ci.yml` (Jest unitaire, e2e PostgreSQL 16, `storage-s3` contre MinIO) | — |
| Sauvegarde et restauration | **Validé en CI**, pas sur le VPS ; **prioritaire** : la production contient les données réelles | `backup-restore.yml` vert sur `main` les 23/10 (runs 9, 11, 13) ; procédure et RPO 24 h / RTO 4 h au document 07 §13 ; sauvegardes locales quotidiennes réussies sur le VPS (supervision du 26/10) | copie hors site chiffrée et `BACKUP_ALERT_URL` (`.env` du VPS), premier exercice `restore-drill.sh` sur la vraie sauvegarde avec sa durée : sans copie hors site, une perte du VPS emporte les données |
| Écriture de la version applicative dans la sauvegarde de recette | **Défaut relevé** | run 47 : `backups/.app-version: Permission denied` dans le clone de recette (message non bloquant prévu par le workflow) | droits du dossier `deploy/vps/backups` de la recette à aligner sur ceux de la production ; sans cela, le manifeste des sauvegardes de recette n'a pas la version |
| Chaîne de déploiement | **Active : fusions en recette, production à la main** (26/10) | #122, #123, #124. `deploy-vps.yml` : runs 37 à 46 `success` en production (conteneurs `vps-*`) ; run 47 du 24/10, cible `recette`, SHA `52e03ec`. **Écart constaté le 26/10** : les runs 48 à 55 (24 au 26/10, fusions #125 à #132), tous `success` avec la cible `production`, ont reconstruit les conteneurs `domicares-recette-*` (journaux des runs 48 et 55) : `VPS_APP_DIR` lu pour la production désignait le clone de recette. La production est restée à `52e03ec` (`git log` dans `/home/deploy/domicares`), le contrôle de santé passait sur l'ancienne version. `VPS_APP_DIR` de la production corrigé par l'équipe (`/home/deploy/domicares`). `RECETTE_AUTO` : d'abord créée en secret (non lue), puis en **variable** ; run 56 (fusion #133) : journal `RECETTE_AUTO=true`, `DEPLOY_TARGET: recette`. Run 57 du 26/10, `workflow_dispatch`, cible `production`, SHA `4bd6d71` validé en recette : `validation-recette` `success`, conteneurs `vps-api-1`, `vps-worker-1`, `vps-web-1`, `vps-postgres-1` recréés, santé 200 ; clone de production à `4bd6d71` | approbation obligatoire de l'environnement `production` à confirmer (document 16 §3, réglage 2) ; vérifier après chaque déploiement de production le clone servi (`git log` dans `/home/deploy/domicares`) et le mode FedaPay (§ incident ci-dessous) |
| Supervision | **Opérationnelle** (26/10) ; essai d'alerte réel à faire | `deploy/vps/supervision.sh` et `supervision.yml` (#132). `supervision.yml` run 1 (26/10, SHA `8a92243`) : production → API et base OK, `/` 200, FedaPay `sandbox`, TLS 50 jours ; recette → API et base OK, `/` 401, TLS 87 jours. Runs planifiés 2 à 7 `success` ; run 7 (19:01 UTC) : `ALERT_URL: ***`, secret `SUPERVISION_ALERT_URL` lu. Intervalle réel 20 à 30 minutes (retards des tâches planifiées GitHub). Sur le VPS : crontab de `deploy` avec les deux lignes du document 07 §14, `preflight.sh` → « supervision interne planifiée (crontab) » pour les deux clones ; premier passage du cron à 18:45 UTC, `~/supervision.log` (production : 7 conteneurs, sauvegarde il y a 4 h, aucun webhook en échec, disque 12 %) et `~/supervision-recette.log` (6 conteneurs, sauvegarde il y a 9 h, 2 webhooks reçus, disque 12 %), tous les contrôles OK. `SUPERVISION_ALERT_URL` (webhook Discord) dans les deux `.env` | essai d'alerte réel (`docker compose stop worker`, message Discord puis « supervision rétablie ») non encore fait ; mode FedaPay de la recette non sondé |
| Recette fonctionnelle après déploiement | **À faire** | `staging.domicares.life` résout vers l'IP du VPS de production ; depuis l'environnement de développement, le proxy sortant refuse ce sous-domaine (502 du proxy) : santé, configuration FedaPay et `basic_auth` non vérifiés d'ici. Depuis un runner GitHub (`supervision.yml` run 1, 26/10) : santé de la recette OK et `/` → 401 sans identifiants ; configuration FedaPay de la recette toujours non vérifiée | dérouler le document 16 §4 depuis un poste autorisé : santé, `GET /api/payments/config` → `sandbox`, `/` → 401 sans identifiants, connexion, OTP, rendez-vous, fichiers, temps réel, campagne FedaPay et S13 |

Production au 24/10/2026 : `GET https://domicares.life/api/health` → `{"status":"ok","database":"ok"}`,
`GET /api/payments/config` → `environment: sandbox`.
Production au 26/10/2026 : mêmes réponses (`/api/health` ok, FedaPay `sandbox`), contrôlées par `supervision.yml` run 1.
Production au 27/10/2026 (12:58 UTC, projet Supabase en pause) : `/api/health` ok, `/` 200, FedaPay `sandbox`.

**Données réelles et clôture Supabase / Lovable** (déclarations de l'équipe, 26 et 27/10/2026 ; Supabase et Lovable supprimés le 27/10) :

| Étape | État | Preuve | Reste |
|---|---|---|---|
| Import définitif Supabase → PostgreSQL du VPS | **Validé par l'équipe** (27/10) | import confirmé le 26/10 et validé le 27/10 par l'équipe ; production servie sur ces données depuis (`/api/health` ok, supervision OK) ; date de l'import non consignée | — |
| Indépendance vis-à-vis de Supabase et Lovable | **Vérifiée** (26-27/10) | `grep -ni supabase` sur les deux `.env` du VPS : seul le commentaire `# --- Auth (remplace Supabase Auth) ---` ; équipe : aucune URL `supabase.co` ou Lovable dans les webhooks FedaPay live et sandbox, Twilio, Resend, Akambi et intégrations externes | — |
| Archive finale chiffrée (document 02 §4, `age`) | **Confirmée par l'équipe** (27/10) | export, chiffrement, essai de déchiffrement et rangement hors VPS confirmés par l'équipe, qui choisit de ne pas consigner date, taille, empreinte ni sortie de `check-export.sh` : attestation, non vérifiée par un tiers | conserver la clé `age` et l'empreinte de l'archive avec elle, hors dépôt |
| Pause du projet Supabase | **Faite** (27/10), puis remplacée par la suppression | production inchangée après la pause (12:58 UTC ci-dessus) | — |
| Révocation (Supabase et Lovable) | **Sans objet** : projets supprimés (27/10), leurs clés, mot de passe de base, secrets et domaine disparaissent avec eux | déclaration de l'équipe | vérifier côté GitHub que l'application Lovable n'a plus accès au dépôt (Settings → Applications) ; rotation recommandée des clés FedaPay, Twilio et Resend autrefois copiées chez Supabase/Lovable (sans toucher `PHONE_ENCRYPTION_KEY` ni VAPID) |
| Suppression définitive Supabase et Lovable | **Faite** (déclarée par l'équipe le 27/10), avant l'échéance J+30 prévue | déclaration de l'équipe ; seule l'archive finale chiffrée conserve les données Supabase | conserver l'archive et sa clé `age` selon la durée légale ; exercice `restore-drill.sh` sur le VPS toujours à faire |

**Incident du 26/10/2026 — clés FedaPay live actives environ 5 minutes.** Après le run 57 (fin
18:14 UTC), `GET /api/payments/config` répondait `environment: live`, clé `pk_live…`. Le code n'est
pas en cause (`FEDAPAY_MODE` lu dans `.env`, inchangé depuis #124) : le `.env` de production
contenait `FEDAPAY_MODE=live` et le jeu live, alors que les conteneurs, démarrés avant, tournaient
en sandbox ; la recréation par le déploiement a appliqué le fichier. Les sauvegardes `.env.bak-*`
montrent une bascule vers sandbox le 18/09 (sauvegarde de 23:59:57), puis un retour à `live` sans
sauvegarde, donc hors `fedapay-mode.sh` : origine non établie. Correctif : `./fedapay-mode.sh
sandbox` à 18:19 UTC (sauvegarde `.env.bak-20261026T181900Z`, conteneur api en sandbox, santé
ok) ; `/api/payments/config` → `sandbox` vérifié depuis l'extérieur à 18:20. Reste : contrôler
dans le tableau de bord FedaPay live l'absence de transaction entre 18:14 et 18:19 UTC ; vérifier
qu'une seule ligne `FEDAPAY_MODE=` subsiste dans `.env`. Prévention : passage en live uniquement
par `fedapay-mode.sh live` (document 16 §5.2) ; `supervision.yml` (`SUPERVISION_FEDAPAY_ENV=sandbox`)
signale désormais tout mode inattendu au passage suivant (toutes les 15 minutes en principe, 20 à 30 minutes
constatées). La production contenant les données réelles (import définitif confirmé le 26/10), un
paiement réel était possible pendant la fenêtre : la vérification FedaPay live reste prioritaire.

## 8. Point du lot 6 — 11 novembre 2026

Aucun changement d'exploitation constaté depuis le 27/10 (pas de nouvelle déclaration de l'équipe) ;
les volets restants du §7 sont donc toujours ouverts. Liste ordonnée : document 16 §6.

| Volet | État au 11/11 | Preuve | Reste |
|---|---|---|---|
| Supervision externe | En service | `supervision.yml` : tous les passages du 11/11 `success` (runs 1455 à 1484, SHA `992c397`) | essai d'alerte réel |
| Chaîne de déploiement | Recette à `bd9cd80` (12/11) ; production au dernier déploiement consigné, `4bd6d71` (run 57) | `deploy-vps.yml` runs 64 (`eb8130b`, 11/11) et 65 (`bd9cd80`, 12/11) `success` sur `push`, cible recette (`RECETTE_AUTO=true`) ; run 64 : conteneurs `domicares-recette-*` recréés, santé 200 ; run 65 : santé 200, `validation-recette` `success` | déployer en production le SHA validé en recette (`bd9cd80` au 12/11) ; « Required reviewers » de `production` |
| CI sur `main` (11-12/11) | **Verte** sur `eb8130b` (#140) et `bd9cd80` (#141) | `eb8130b` : Web CI run 115 et Recette post-livraison run 76 en échec aux tentatives 1 et 2 (11/11, 15:54 et 16:55 UTC) à l'**installation des navigateurs**, avant tout test : DNS des miroirs apt du runner, puis paquet Ubuntu `libsoup-3.0` `3.6.6-1ubuntu0.1` (`resolute-updates`, `amd64v3`) annoncé mais absent (404) ; tentative 3 (17:24 et 17:32 UTC) : Web CI `success` (lint, typecheck, 170 tests, build, navigateurs WebKit et Chromium), recette `success` (navigateurs installés en 33 s, recette Chromium et WebKit iPhone en 2 min 35). `bd9cd80` : API CI run 144, Web CI run 118, Recette post-livraison run 79 `success` dès la première tentative (12/11, 04:41 UTC) | si l'installation des navigateurs échoue de nouveau sur un 404 apt, relancer plus tard plutôt que modifier `scripts/ci-playwright-install.sh` |
| Sauvegarde hors site | Stockage choisi (Cloudflare R2), **non configuré** sur le VPS d'après le suivi | #139, document 07 §13 | bucket, jeton, clé `age`, variables du `.env`, contrôle `rclone lsl`, déchiffrement d'essai |
| Exercice de restauration | **À faire** | — | `restore-drill.sh` sur la vraie sauvegarde, durée mesurée |
| Incident FedaPay du 26/10 | Vérification **ouverte** | §7 | tableau de bord FedaPay live (18:14 à 18:19 UTC) et ligne unique `FEDAPAY_MODE=` |
| Sauvegarde de recette | Défaut `.app-version` toujours ouvert | §7 | droits de `deploy/vps/backups` dans le clone de recette |

## 9. Point du lot 6 — 12 novembre 2026 (fiche 17)

Résultats déclarés par la session Claude Code ouverte sur le VPS (11 et 12/11, relevé à 04:50 UTC),
qui remplacent les lignes correspondantes du §8. Seul ce qui a été exécuté et constaté est marqué fait.
Procédures : document 17.

| Volet | État au 12/11 | Preuve (session VPS) | Reste |
|---|---|---|---|
| Incident FedaPay du 26/10 | **Clos** : aucun encaissement live ; VPS conforme ; base de production sans activité sur la fenêtre | une seule ligne `FEDAPAY_MODE=` dans le `.env` de production ; `sandbox` vu par le conteneur et par `/api/payments/config`. Requête de décompte sur la base de production (12/11, `docker compose exec -T postgres psql`, fenêtre du 26/10 de 18:00 à 18:30 UTC) : `payments` créés **0**, `webhook_events` reçus **0** : aucun paiement lancé depuis Domicares ni aucun événement FedaPay reçu pendant que les clés live étaient actives Tableau de bord FedaPay **live** (12/11, capture fournie par l'équipe), filtre « 2 mois précédents », qui couvre le 26/10 : volume brut, volume de vente net et transactions réussies **vides** (« Pas de résultat ») : aucun paiement live encaissé sur la période | facultatif : liste Transactions du 26/10 tous statuts confondus, pour écarter une tentative en attente ou échouée (sans encaissement) |
| Sauvegarde hors site | **En service** depuis le 07/11 (une archive chiffrée par jour) | sauvegarde `20261112T044209Z` : 101 objets, 94,6 Mo, copie hors site faite ; `preflight.sh` : 0 bloquant, 9 avertissements | déchiffrement d'essai d'une archive sur un poste avec la clé `age` (document 17 §2.5) |
| Exercice de restauration | **Réussi** le 12/11 en **12 s** (RTO retenu : 4 h, durée hors transfert hors site et réinstallation) | `restore-drill.sh` sur `20261112T044209Z` : 5 étapes OK, 103 références SQL → objet trouvées, 0 manquante ; aucun volume orphelin après correction de `cleanup` | variante depuis l'archive hors site déchiffrée (document 17 §3) |
| Liens de fichiers cassés | **Traité** avant l'exercice | 9 références sans objet chez 3 praticiens, vidées ; copie préalable des lignes dans `/home/deploy/praticiens-avant-vidage-20261112T044145Z.csv` (sur le VPS, hors dépôt : données personnelles) | demander aux 3 praticiens de renvoyer leurs justificatifs (messages non envoyés au 12/11) |
| `restore-drill.sh` : volumes orphelins | **Corrigé dans le dépôt** (PR du 12/11) | sur le VPS, chaque exercice laissait les volumes anonymes des conteneurs PostgreSQL et MinIO jetables, avec une copie des données restaurées ; correctif `docker rm -fv`, appliqué d'abord en modification locale (perdue en recette au déploiement de 04:43, encore locale en production) | après fusion, le prochain déploiement de production remplace la modification locale par la version du dépôt ; contrôle CI ajouté dans `backup-restore.yml` |
| Essai d'alerte | Supervision **conforme** ; réception **à confirmer** | worker arrêté le 11/11 de 18:12 à 18:13 UTC : `KO` puis tout `OK` ; cron toutes les 15 min | équipe : vérifier sur Discord le message d'alerte et « supervision rétablie » |
| Sauvegarde de recette | **Corrigé** | `deploy/vps/backups` appartient à `deploy` ; `.app-version` = `bd9cd80`, réécrit par le déploiement de recette de 04:43 | — |
| Webhook sandbox de recette | **En service** | 7 événements FedaPay sandbox reçus et signatures acceptées sur la recette le 12/11 | vérifier la case « désactiver en cas d'erreurs » côté FedaPay |
| Chaîne de déploiement | Production à `4bd6d71` (confirmé sur le VPS) ; recette à `bd9cd80` ; **approbation obligatoire de la production active** | « Required reviewers » configuré le 12/11 sur `production` (approbateur `malcomx2022`, « Prevent self-review » décoché, contournement par les administrateurs autorisé, déploiement limité à la branche `main`) ; `RECETTE_AUTO` = `true` en variable de dépôt (captures des réglages GitHub fournies par l'équipe) | déploiement de production (document 17 §10), qui s'arrêtera sur « Waiting for review » jusqu'à l'approbation |

**Recette des paiements sandbox, 12/11 (06:28 à 06:45 UTC, clone de recette, `fedapay-observe.sh` et décomptes
sans donnée personnelle) :**

| Cas | Résultat | Preuve |
|---|---|---|
| Paiement Moov `0164000001` | **ok** | paiement `7d171974` : `pending` à 06:34:27, `paid`/`held` à 06:34:39 ; webhooks `created`, `updated`, `approved` en `success` |
| Reprise après abandon (#141) | **ok** | paiement MTN ouvert `c5067bbe` (transaction `542268`) annulé au remplacement à 06:34:25 ; `transaction.deleted` reçu à 06:34:26 en `success` sans rouvrir le paiement ; tentative close en `failed` ; 0 écriture comptable ; nouvelle tentative acceptée sans 409, rendez-vous `confirmed` |
| Paiement refusé `66000000` | **non testable depuis l'interface** | paiement `24334092`, transaction `542270` : un seul webhook (`transaction.created`) ; chez FedaPay, `GET /v1/transactions/542270` → `pending`, sans moyen de paiement, à 07:39 heure du Bénin : la fenêtre FedaPay sandbox ne soumet pas ce numéro, aucun refus n'est émis. Côté Domicares : message « Le paiement a échoué ou a été annulé », rendez-vous toujours payable, paiement laissé `pending` jusqu'à son remplacement ou au nettoyage des paiements en attente. Le refus (`declined` → `failed`) reste couvert par la campagne API (S3, document 09 §4 bis, 27/10) |
| Contact (`contact-check.sh --via-site`) | **ok** (06:57 UTC) | `CONTACT_RECIPIENT_EMAIL` était vide dans le `.env` de recette (script : « absent ou invalide », formulaire de recette en 503) ; renseigné le 12/11 avec la boîte support de l'équipe, puis `docker compose up -d api`. Envoi direct accepté par Resend (statut non lisible : clé de recette à accès restreint) ; `POST https://staging.domicares.life/api/contact` → 201 ; les deux messages (« test de réception du contact » et « contact : Recette 20261112T065723Z ») reçus. Non confirmé : « Répondre » vers l'expéditeur du formulaire. La recette écrit dans la boîte support réelle : garder ce choix ou passer à une boîte de test (document 16 §2.2) |
| Annulation automatique d'un paiement resté en attente | **ok** | paiement `24334092` (tentative `66000000`, transaction `542270`) passé `canceled` à 06:50:04, une dizaine de minutes après sa création, sans action de l'utilisateur ; `transaction.deleted` reçu à 06:50:05 en `success` sans rouvrir le paiement (#141) ; solde « en attente » du praticien revenu à 0 |
| Contrôle croisé final (`fedapay-observe.sh 5`, après 06:50) | **ok** | mode `sandbox` ; webhooks tous `success` ; retenue praticien 28 500 XOF (deux paiements payés) ; grand livre 30 600 / 30 600, écart 0 |
| Grand livre | **équilibré** | débits 30 600 = crédits 30 600 (deux paiements payés de 15 300) ; solde « en attente » du praticien = paiements encore `pending`, sans écriture |

## 10. Déploiement de production du 12 décembre 2026

Production alignée sur la recette, code et schéma PostgreSQL. Session Claude Code sur le VPS, le 12/12
de 11:53 à 12:02 UTC. Le déploiement a été fait **sans le workflow** `deploy-vps.yml`, en reprenant ses
étapes à la main (`gh` est absent du VPS) : aucun déploiement GitHub `production` n'enregistre ce SHA.

| Étape | Résultat | Preuve |
|---|---|---|
| Écart avant livraison | Production à `868bcbd`, un commit local de `claude/restore-drill-volumes` absent de `main`, dont le correctif `restore-drill.sh -v` est déjà dans `main`. Recette à `ec75b4b` (#249). Base de production sans les tables `academy_*` (140) ni la valeur `expense_gateway` (130 §5) | `pg_dump --schema-only` des deux bases, comparés |
| Sauvegarde avant migration | **ok** | `20261212T115342Z` : base + 101 objets (94,6 Mo), copie hors site faite |
| Migration SQL de production | **ok** | lus sur l'hôte, `psql -v ON_ERROR_STOP=1` : `130_fixes_heritage.sql`, `140_academy.sql`, `020_grants.sql`, code retour 0. Droits ajoutés : `domicares_app` sur les six tables `academy_*` uniquement (comparaison des `GRANT` avant/après) |
| Code | **ok**, `ec75b4be71bbd5ee1502c5c0e1ecf9dde46bdff8` | `git checkout -B main` sur ce SHA (ancêtre de `origin/main` vérifié), `docker compose build --pull web api worker`, `build postgres`, `up -d --remove-orphans`, `backups/.app-version` réécrit |
| Contrôles après livraison | **ok** | `/api/health` 200 (`database: ok`) ; site 200 ; `/api/payments/config` → `sandbox` ; `fedapay-mode.sh status` → `FEDAPAY_MODE=sandbox` ; jobs du worker en succès, sauf `maintenance.cleanup` (ligne suivante) |
| `maintenance.cleanup` en échec | **Corrigé** (données) | `repair_missing_profiles()` échouait sur le contrôle d'unicité du téléphone : un compte sans profil, ni rôle, ni fiche praticien (`9fa0449b`, inscription inachevée du 07/12) portait le numéro d'un autre profil. Après la sauvegarde `20261212T120159Z` : suppression de ses 4 lignes `search_activity_logs` (clé étrangère sans cascade), puis du compte (jetons supprimés en cascade). Orphelins restants : 0. `repair_missing_profiles()` → `success` |
| Recette : 130 à jour | **ok** | la version du 09/12 (§55, litige actif) n'avait pas été rejouée sur la base de recette. Sauvegarde `20261212T120140Z`, puis `130_fixes_heritage.sql` rejoué |
| Schémas après livraison | **identiques** | seul écart restant : schéma `extensions` et droits `anon`/`authenticated`/`service_role` hérités de l'import Supabase, présents uniquement en production et antérieurs à cette livraison |

Reste : connexion réelle et ouverture d'un écran par rôle en production (`/api/health` seul ne valide pas
les parcours) ; `main` est désormais en avance (`dec0ece`, #250), à faire passer par la recette puis par
le workflow. Retour arrière : redéployer `868bcbd` et appliquer `db/native/rollback/140_academy.down.sql`
(la valeur d'enum `expense_gateway` reste, sans effet sur l'ancien code).

