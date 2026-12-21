# Guides utilisateurs DomiCares

Guides d'utilisation de la plateforme, par profil, illustrés de captures d'écran de l'application
réelle. État au 9 décembre 2026 (branche principale, après les correctifs du prix minimum, du calendrier et des notes de soin).
Captures régénérées le 21 décembre 2026 ; chaque capture est citée par un guide, sauf deux listes
de conversations sur bureau (voir ci-dessous).

| Guide | Public | Contenu |
|---|---|---|
| [01 — Premiers pas](01-PREMIERS-PAS.md) | tous | pages publiques, recherche, inscription, connexion, contact |
| [02 — Guide patient](02-GUIDE-PATIENT.md) | patients | rendez-vous, paiement Mobile Money, suivi, rapports, dossier médical, messagerie, notifications, support |
| [03 — Guide praticien](03-GUIDE-PRATICIEN.md) | professionnels de santé | validation du dossier, demandes, suivi de visite, disponibilités, revenus, rapports, notes de soin, Academy |
| [04 — Guide coach](04-GUIDE-COACH.md) | coachs sportifs | séances de groupe, rendez-vous individuels, revenus, disponibilité et tarifs |
| [05 — Guide administrateur](05-GUIDE-ADMINISTRATEUR.md) | équipe DomiCares | KYC, opérations, finance, support, conformité, audit, webhooks |

## Modules par espace

| Espace | Modules (onglet `?tab=`) |
|---|---|
| Patient `/dashboard/patient` | Rendez-vous (`appointments`), Séances de groupe (`group-sessions`), Évaluation santé (`triage`), Rapports (`reports`), Mon profil (`profile`), Dossier médical (`medical`), Paiements (`payments`), Messages (`messages`), Notifications (`notifications`), Avis (`reviews`), Support (`support`) |
| Praticien `/dashboard/practitioner` | RDV (`appointments`), Profil (`profile`), Disponibilités (`availability`), Coordonnées (`payment-info`), Revenus (`payouts`), Rapports (`reports`), Notes de soin (`care-notes`), Messages (`messages`), Avis (`reviews`), Notifications (`notifications`), Support (`support`), Academy (`academy`, si activée) |
| Coach `/dashboard/coach` | Séances (`sessions`), Rendez-vous (`appointments`), Revenus (`revenue`), Disponibilité (`availability`), Profil (`profile`), Notifications (`notifications`), Support (`support`), Messages (`messages`) |
| Administration `/admin` | Vue d'ensemble (`dashboard`), Admins (`admins`), KYC (`kyc`), Opérations (`operations`), Finance (`finance`), Support (`support`), OTP (`otp`), API (`api`), Conformité (`compliance`), Audit (`audit`), Webhooks (`webhooks`), Recherches (`search-activity`), Academy (`academy`) |

## Captures d'écran

Les captures se trouvent dans `captures/bureau/` (écran de 1 280 px) et `captures/mobile/`
(gabarit iPhone 13). Elles sont produites automatiquement sur une pile **locale** complète (API,
front et PostgreSQL), alimentée par un jeu de démonstration **fictif** : personnes, adresses,
numéros et données de santé sont inventés. Aucune donnée réelle ni aucun environnement de recette
ou de production n'est utilisé.

Particularités dues à l'environnement local, sans effet sur l'application publiée :

- la carte des praticiens affiche « Carte non disponible » (pas de clé de cartographie locale) ;
- les paiements passent par un FedaPay simulé ; l'encadré « Mode Test » n'apparaît qu'en sandbox ;
- les champs date et heure natifs suivent la langue du navigateur de l'utilisateur ; le navigateur
  de capture peut les afficher au format anglais (mm/dd/yyyy, AM/PM) ;
- le catalogue Academy est vide (client Akambi simulé).

`captures/bureau/patient-08-messages.png` et `captures/bureau/praticien-07-messages.png` ne sont pas
citées : l'en-tête fixe de la page apparaît au milieu de l'image. Les guides utilisent à leur place
les captures de conversation (`patient-08b-conversation`, `praticien-07b-conversation`).

### Régénérer les captures

Après une évolution de l'interface, régénérez les captures plutôt que de les retoucher :

```bash
export GUIDES_DATABASE_URL=postgresql://domicares_app:<mot de passe>@127.0.0.1:5432/domicares_guides
```

```bash
export GUIDES_ADMIN_URL=postgresql://postgres:<mot de passe>@127.0.0.1:5432/postgres
```

```bash
npm run guides:captures
```

La commande :

1. recrée la base locale `GUIDES_DATABASE_URL` et y charge le schéma natif
   (`scripts/guides/prepare-db.sh` ; refuse une base distante ou dont le nom ne contient pas
   « guides ») ;
2. compile et démarre l'API (fournisseurs factices) et le front, crée le jeu de démonstration par
   l'API (`tests/guides/global-setup.ts`) et prend les captures (`tests/guides/captures.spec.ts`,
   configuration `playwright.guides.config.ts`) ;
3. allège les images (`scripts/guides/optimize-captures.py`, Pillow requis).

Prérequis : Node 22.12+, `npm ci` à la racine et dans `api/`, PostgreSQL 16 local, Chromium de
Playwright, Python 3 avec Pillow. Pour itérer sur les captures avec une API et un front déjà
démarrés sur la même base : `GUIDES_REUSE_SERVERS=1` (la base doit tout de même être recréée avant
chaque exécution, le jeu de démonstration utilisant des adresses e-mail fixes).

Un nouveau module se documente en ajoutant son onglet à la liste correspondante de
`tests/guides/captures.spec.ts`, puis une section au guide concerné.
