# 05 — Fiche d'activation de l'Academy en production — 24 décembre 2026

Fiche d'exécution du § 7 du document 02 (passage en production), sur le modèle de la fiche de
recette `04-FICHE-ACTIVATION-RECETTE.md`. Chaque étape donne **où** la lancer, la commande, le
**résultat attendu** et quoi consigner. Cette fiche **n'autorise pas** l'activation à elle seule :
on ne la déroule qu'une fois toutes les conditions du § 0 remplies et la date convenue avec Akambi.

Conventions :

- **[VPS production]** : `ssh` en `deploy`, puis `cd ~/domicares/deploy/vps`. **Jamais**
  `~/domicares-recette` : ce clone est celui de la recette.
- **[navigateur]** : `https://domicares.life` avec un compte administrateur `super_admin` ou `ops`.
- Ne jamais coller la clé, le secret ou le `whsec_…` dans un ticket, une PR, un e-mail ou une
  conversation. Consigner seulement les résultats (✔, ✖, codes, nombres).
- **Jamais les identifiants de préproduction en production**, ni l'inverse.
- Aucun compte fictif, aucune campagne automatisée en production : `npm run campaign:akambi` crée et
  supprime des données et reste réservé à la préproduction (document 02, § 4).

État de départ (24/12/2026, d'après les documents de suivi, non revérifié sur le VPS) :

| Élément | État | Source |
|---|---|---|
| Code de production | `ec75b4b` (12/12), qui contient tout le code Academy ; `main` en avance sans changement Academy (`150_session_limits.sql`) | document 10, § 10 |
| Tables `academy_*` en production | 6 tables et droits, `140_academy.sql` du 9/12 (contrôle de format du type) appliqué le 12/12 | document 10, § 10 |
| Academy en production | désactivée (`ACADEMY_ENABLED=false`) | `.env.example` ; à confirmer à l'étape 0 |
| Recette | phase A faite (12/11) ; phase B, campagne `preprod` et parcours R0 à R12 à faire | document 04, document 02 § 8 |

## 0. Conditions préalables (décision d'activer)

Toutes les lignes doivent être cochées, avec leur preuve, **avant** l'étape 1. Une seule ligne
manquante : ne pas activer.

| # | Condition | Qui | Preuve attendue | ✔ |
|---|---|---|---|---|
| C1 | Recette signée par DomiCares et Akambi : R0 à R10 `ok` (R2b et R9 `n/a` admis avec motif), R11 et R12 `ok`, aucun événement `failed` inexpliqué | les deux | document 02, § 5 et § 8 remplis ; accord écrit d'Akambi | |
| C2 | Arbitrages D1 à D9 tranchés, ou comportement actuel du code accepté par écrit | Gaillardo, Fawaz | document 03, § 5 (colonnes « Décision » et « Date ») ; une décision qui change le code a sa PR fusionnée et passée en recette | |
| C3 | Indicateurs de reporting validés (affichés comme provisoires jusque-là) | Gaillardo, Fawaz | décision D3 | |
| C4 | Convention signée ou clauses minimales convenues : départ d'un praticien, conservation, attestations délivrées (D7), contacts d'incident et d'urgence | les deux | référence de la convention | |
| C5 | Formations DomiCares publiées dans le catalogue de **production** d'Akambi (sinon l'onglet s'ouvre vide pour tous les praticiens) | Akambi | confirmation d'Akambi ; vérifiée à l'étape 6 (`akambi-ping` : catalogue non vide) | |
| C6 | Identifiants de production reçus : clé par e-mail, secret par le lien de dépôt fourni par DomiCares | Akambi | longueurs seules consignées (clé 40, secret 64 caractères en préproduction) | |
| C7 | URL `https://domicares.life/api/webhooks/akambi` déclarée chez Akambi et `whsec_…` de production reçu (sinon activer en phase A seule, § 8) | Akambi | date de réception | |
| C8 | Code de production passé par la recette puis par le workflow `deploy-vps.yml` (le déploiement du 12/12 a été fait à la main) ; connexion réelle et un écran par rôle vérifiés en production | DomiCares | run du workflow `success`, SHA ; document 10 | |
| C9 | Créneau convenu avec Akambi (joignable pendant l'activation pour le `webhook.test`) et praticiens prévenus si une annonce est prévue | les deux | date et heure UTC | |

## 1. Préparation

**[VPS production]**

```bash
cd ~/domicares/deploy/vps && pwd && git log --oneline -1
```

Attendu : `/home/deploy/domicares/deploy/vps` (sans `-recette`) et le SHA de la condition C8. Si le
chemin contient `domicares-recette` : **arrêter**.

```bash
grep -E '^(COMPOSE_PROJECT_NAME|COMPOSE_FILE|DOMAIN|ACADEMY_ENABLED)=' .env
```

Attendu : `DOMAIN=domicares.life`, `ACADEMY_ENABLED=false`, **aucune** ligne `COMPOSE_PROJECT_NAME`
ni `COMPOSE_FILE` (elles feraient repartir la production sur des volumes vides, document 16, § 2.6).

```bash
timedatectl show -p NTPSynchronized --value
```

Attendu : `yes` (Akambi refuse les requêtes décalées de plus de 5 minutes).

## 2. Sauvegarde de la base de production

```bash
docker compose exec backup sh /backup.sh && ls -lt backups | head -5
```

Attendu : une nouvelle archive datée d'aujourd'hui en tête de liste. Consigner son nom et vérifier la
copie hors site comme pour toute livraison.

## 3. Tables `academy_*`

Déjà appliquées le 12/12 : vérifier seulement.

```bash
docker compose exec -T postgres sh -c 'psql -U postgres -d "$POSTGRES_DB" -Atc "select count(*) from information_schema.tables where table_schema = '\''public'\'' and table_name like '\''academy\_%'\''"'
```

```bash
docker compose exec -T postgres sh -c 'psql -U postgres -d "$POSTGRES_DB" -Atc "select pg_get_constraintdef(oid) from pg_constraint where conname = '\''academy_courses_type_check'\''"'
```

Attendu : `6`, puis `CHECK ((type ~ '^[A-Z][A-Z0-9_]{0,63}$'::text))`.

Si l'un des deux diffère (base restaurée depuis une sauvegarde antérieure au 12/12, par exemple),
appliquer les fichiers **lus sur l'hôte**, jamais par le chemin monté
`/docker-entrypoint-initdb.d/28_academy.sql` (document 04, § 2), puis refaire les deux contrôles :

```bash
docker compose exec -T postgres sh -c 'psql -U postgres -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q' < ../../db/native/140_academy.sql 2>&1 | grep -v "already exists, skipping"
```

```bash
docker compose exec -T postgres sh -c 'psql -U postgres -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q' < ../../db/native/020_grants.sql
```

Attendu : aucune ligne `ERROR`.

## 4. Variables du `.env` de production

Copie horodatée d'abord :

```bash
cp .env ".env.bak-$(date -u +%Y%m%dT%H%M%SZ)" && chmod 600 .env .env.bak-*
```

Chaque variable doit figurer **une seule fois** (un doublon a déjà causé l'incident FedaPay du
26/10) :

```bash
grep -nE '^(ACADEMY_ENABLED|AKAMBI_[A-Z_]+)=' .env
```

**Modifier les lignes existantes** (ne pas en ajouter à la fin si elles existent déjà) :

```bash
nano .env
```

```dotenv
ACADEMY_ENABLED=true
AKAMBI_PROVIDER=akambi
AKAMBI_BASE_URL=https://www.akambiconsulting.com
AKAMBI_API_KEY=<clé de production>
AKAMBI_API_SECRET=<secret de production>
AKAMBI_WEBHOOK_SECRETS=<whsec_… de production, ou vide en phase A seule>
```

Coller les valeurs sans espace ni guillemet. Une variable vide reste **seule sur sa ligne**, sans
commentaire après la valeur : Docker Compose transmettrait le commentaire comme valeur (incident de la
recette du 12/11, document 04, § 3). Ne toucher à aucune autre ligne, en particulier `FEDAPAY_MODE`.

Contrôle (valeurs secrètes non affichées) :

```bash
grep -E '^(ACADEMY_ENABLED|AKAMBI_[A-Z_]+)=' .env | sed -E 's/^(AKAMBI_(API_KEY|API_SECRET|WEBHOOK_SECRETS))=.+/\1=(renseigné)/'
```

Attendu : 6 lignes, `ACADEMY_ENABLED=true`, `AKAMBI_PROVIDER=akambi`,
`AKAMBI_BASE_URL=https://www.akambiconsulting.com` (**pas** `preprod`), clé et secret `(renseigné)`,
`AKAMBI_WEBHOOK_SECRETS=(renseigné)` (ou vide en phase A seule).

## 5. Contrôle avant redémarrage

```bash
./preflight.sh
```

Attendu, section Academy : ✔ `Academy activée, AKAMBI_PROVIDER=akambi`, ✔ `tables academy_*
présentes`, horloge synchronisée, ✔ `secret webhook Akambi renseigné` (ou ⚠ en phase A seule).
**Aucun** ⚠ `Akambi préproduction sur domicares.life` : `preflight.sh` ne fait qu'avertir dans ce
cas, il faut donc le traiter comme bloquant ici. Aucun ✖ ailleurs. En cas d'écart : ne pas
redémarrer, corriger le `.env` ou revenir à la copie de l'étape 4.

## 6. Prise en compte par l'API et le worker

Le code est déjà dans les images de production : pas de reconstruction. Un `restart` ne relit pas le
`.env`, d'où `up -d` :

```bash
docker compose up -d api worker && sleep 20 && docker compose ps api worker
```

Attendu : `api` et `worker` en `running` / `healthy`. Si l'API redémarre en boucle, lire
`docker compose logs --tail=50 api` puis appliquer le retour arrière (§ 10) avant d'analyser.

## 7. Vérifications

```bash
curl -s https://domicares.life/api/health
```

```bash
curl -s https://domicares.life/api/config/public | grep -o '"academyEnabled":[a-z]*'
```

Attendu : `{"status":"ok","database":"ok"}` puis `"academyEnabled":true`.

Webhook sans signature :

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Content-Type: application/json' -d '{}' https://domicares.life/api/webhooks/akambi
```

Attendu : `401` avec un secret (rien n'est écrit), `503` en phase A seule.

Identifiants, avec la configuration réelle du conteneur (lecture seule chez Akambi : ping, signature
volontairement fausse, catalogue) :

```bash
docker compose exec api node dist/academy/akambi-ping.js
```

Attendu : ✔ authentification (code partenaire de production noté), ✔ horloge, ✔ signature fausse
refusée, ✔ catalogue **non vide** (condition C5). Un catalogue vide : retour arrière (§ 10) tant
qu'Akambi n'a pas publié les formations, pour ne pas ouvrir un onglet vide aux praticiens. La ligne
`ERROR … 401 INVALID_SIGNATURE` du journal correspond au contrôle volontairement faux.

Paiements inchangés :

```bash
curl -s https://domicares.life/api/payments/config
```

Attendu : le même mode qu'avant l'activation (`sandbox` au 24/12).

## 8. Synchronisations et `webhook.test`

**[navigateur]** Onglet **Academy** du tableau de bord administrateur :

1. **Synchroniser le catalogue** : état « réussi », nombre de formations égal à celui annoncé par
   Akambi.
2. **Rapprocher les inscriptions** : état « réussi », 0 inscription.

Puis demander à Akambi un `webhook.test` de production. Il doit apparaître dans les événements
webhook avec le statut `ignored` et le message « événement de test ».

Phase A seule (secret pas encore reçu) : le suivi des inscriptions se fait par le rapprochement
horaire. À réception du `whsec_…`, reprendre le § 8 du document 04 sur le clone de production
(copie du `.env`, `AKAMBI_WEBHOOK_SECRETS=whsec_…`, `./preflight.sh && docker compose up -d api`,
401 sans signature, `webhook.test`).

Journal de l'API :

```bash
docker compose logs --since 15m api | grep -i akambi
```

Attendu : vide, ou des lignes avec méthode, chemin et code seulement (le client ne journalise que les
échecs) ; aucun e-mail, nom, lien ni clé.

**[navigateur]** Avec un compte praticien réel de l'équipe DomiCares (KYC validé), si l'équipe le
souhaite et en accord avec Akambi : onglet Academy visible, catalogue affiché. Ne s'inscrire à une
formation que si ce compte doit réellement la suivre : l'inscription crée un compte apprenant de
production chez Akambi.

## 9. Surveillance des premiers jours

| Quand | Contrôle | Attendu |
|---|---|---|
| J+1, puis chaque jour la première semaine | Onglet Academy admin : synchronisations et événements webhook | catalogue toutes les 6 h et rapprochement toutes les heures en « réussi » ; aucun événement `failed` inexpliqué |
| Première inscription réelle | Inscription visible en admin, progression reçue par webhook | statut confirmé, progression mise à jour |
| Premier achèvement | Notification au praticien, attestation | notification in-app, lien de vérification, PDF redemandé à chaque clic |
| En continu | `docker compose logs api \| grep -i akambi` | aucun `TIMESTAMP_OUT_OF_RANGE` (horloge), aucune donnée personnelle |

Incident côté Akambi : signaler avec environnement, heure UTC, méthode, route, code et identifiant
d'événement (document 03, § 4, point 8), au contact convenu dans la convention (C4).

## 10. Retour arrière

Mesure par défaut, données conservées :

```bash
sed -i 's/^ACADEMY_ENABLED=true$/ACADEMY_ENABLED=false/' .env && grep '^ACADEMY_ENABLED=' .env && docker compose up -d api worker
```

Attendu : `"academyEnabled":false` sur `/api/config/public`, onglets Academy masqués, routes en 503,
jobs sans effet, webhooks Akambi en 503 (Akambi les retente). Prévenir Akambi. La suppression des
tables (`db/native/rollback/140_academy.down.sql`) n'est **pas** une mesure de production : elle fait
perdre les correspondances avec les comptes et inscriptions réels d'Akambi, et ne s'envisage qu'après
sauvegarde et décision écrite (document 02, § 6).

## 11. À consigner

| Étape | Résultat | Où |
|---|---|---|
| 0 | conditions C1 à C9 avec preuves | ci-dessous |
| 2 | nom de l'archive de sauvegarde | ci-dessous |
| 3 | `6` tables, contrainte de format | ci-dessous |
| 5 | `preflight.sh` : ✔ Academy, aucun ⚠ préproduction | ci-dessous |
| 7 | `academyEnabled:true`, webhook 401, `akambi-ping` (nombre de formations), paiements inchangés | ci-dessous et document 02, § 8 |
| 8 | synchronisations, `webhook.test` reçu | document 02, § 8 |
| — | mise à jour du suivi | document 01, § 7 ; document 16, § 6 (ligne 13) ; document 10 |

### Suivi

| Date | Étape | Résultat | Preuve |
|---|---|---|---|
| — | 0, conditions préalables | à vérifier (au 24/12 : C1 à C9 ouvertes) | |
| — | 1 à 8, activation | à faire | |
