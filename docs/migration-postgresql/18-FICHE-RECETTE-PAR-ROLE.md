# 18 — Fiche de recette par rôle — 30 novembre 2026

Fiche d'exécution du bloc « Parcours par rôle » du document 16 § 4 (tâche 8 du § 6), sur
`https://staging.domicares.life`. Elle déroule un parcours complet entre un patient, un praticien,
un coach et un administrateur, puis les contrôles propres à chaque rôle et les cas d'isolement.
Chaque cas a un identifiant, une action et un **attendu** : consigner `ok`, `ko` (avec l'écart
observé) ou `non joué` (avec le motif) dans le tableau du § 9.

Références : document 07 § 9 (recette fonctionnelle), document 14 § 4 (parcours corrigés),
document 09 (paiements sandbox), document 17 § 8 (contrôles techniques). Déjà validé le 12/11 et
**non rejoué ici** : paiements MTN et Moov, reprise après abandon (#141), réception du contact.

Conventions :

- **[P]** patient, **[T]** praticien (« thérapeute »), **[C]** coach, **[A]** administrateur,
  **[VPS recette]** : `ssh` en `deploy`, puis `cd ~/domicares-recette/deploy/vps`.
- Un rôle par **profil de navigateur** (ou une fenêtre privée par rôle) : deux comptes dans le même
  profil se remplacent l'un l'autre, ce qui fausse les cas de notification et de messagerie.
- Ne jamais saisir de données de santé réelles : noms, symptômes et pièces sont fictifs.
- Les SMS d'OTP partent réellement (Twilio) vers les numéros de l'équipe : limiter les
  connexions par OTP aux cas qui le demandent.

## 0. Préparation

**[VPS recette]** version et état :

```bash
git log --oneline -1 && docker compose ps --format 'table {{.Service}}\t{{.Status}}'
```

```bash
curl -s https://staging.domicares.life/api/health; echo; curl -s https://staging.domicares.life/api/payments/config; echo
```

Attendu : le SHA candidat à la production (consigner : c'est celui que la recette valide), tous
les services `Up`, `"status":"ok"`, `"database":"ok"`, `"environment":"sandbox"`.

Repère pour le contrôle de fin de séance (§ 8) :

```bash
date -u +%Y-%m-%dT%H:%M:%SZ
```

## 1. Comptes de recette

| Rôle | Compte | Prérequis |
|---|---|---|
| Patient A | existant (paiements du 12/11) ou créé en P1 | numéro de l'équipe pour l'OTP |
| Patient B | créé pour les cas d'isolement (§ 7) | autre numéro ou adresse de l'équipe |
| Praticien | existant, KYC `approved` | numéro de reversement renseigné |
| Praticien neuf | créé en T1 | sert au parcours KYC |
| Coach | existant ou créé en C1 (« Coach sportif » à l'inscription praticien) | KYC `approved` |
| Administrateur | `super_admin` de la recette | connexion par `/admin/login` |

L'écran `/create-test-accounts` n'existe qu'en développement : les comptes de recette se créent par
les vraies pages d'inscription. Noter dans le tableau du § 9 quel compte joue chaque rôle (libellé,
jamais le mot de passe).

## 2. Parcours principal (patient → praticien → administrateur)

| # | Rôle | Action | Attendu |
|---|---|---|---|
| P1 | [P] | Patient A : inscription par `/signup/patient` **ou** connexion par OTP (`/login`) | code SMS reçu, tableau de bord patient ouvert (`/dashboard/patient`) |
| P2 | [P] | Déconnexion puis reconnexion par mot de passe (`/patient-login`) | session rétablie, mêmes données |
| P3 | [P] | Triage (`/triage`) avec des symptômes fictifs, puis recherche de praticiens (`/search-practitioners`) | orientation affichée ; carte et liste des praticiens, avatars chargés (MinIO) |
| P4 | [P] | Demander un rendez-vous au praticien de recette | demande visible dans l'onglet **RDV** du patient |
| T2 | [T] | Onglet **RDV** → **À traiter** : accepter la demande | le rendez-vous passe dans **Paiement** ; le patient est notifié |
| P5 | [P] | Ouvrir la notification reçue | elle ouvre `/dashboard/patient` sur le bon rendez-vous (document 14 § 2) |
| P6 | [P] | Payer depuis l'interface : MTN, numéro `0166000001` | paiement `paid`, rendez-vous confirmé ; il apparaît dans **Paiements** |
| T3 | [T] | Onglet **RDV** → **Confirmés** | le rendez-vous y figure ; **Revenus** affiche le montant en attente (retenue) |
| M1 | [P]+[T] | Onglet **Messages** des deux côtés : échanger deux messages | réception en temps réel sans recharger la page, dans les deux sens |
| M2 | [P] | Envoyer une pièce jointe fictive (image ou PDF) dans la conversation | le praticien l'ouvre ; un fichier trop lourd ou d'un type refusé est rejeté avec un message |
| T4 | [T] | Terminer le rendez-vous, puis rédiger la note de soin (**Rapports**) | rendez-vous dans **Terminés** ; le patient est notifié |
| P7 | [P] | Onglet **Rapports**, puis **Avis** : lire la note, laisser un avis | note lisible par le patient ; avis visible dans **Avis** du praticien |
| A1 | [A] | Onglet **Finance** : retrouver le paiement de P6 | montant, commission et part du praticien cohérents avec **Revenus** (T3) |
| A2 | [A] | **Finance** → libération des fonds retenus | le paiement de P6 apparaît « retenu » jusqu'à sa date de fin de retenue (`PAYMENT_HOLD_PERIOD_DAYS`, 2 jours par défaut) ; la libération (job `funds.release` horaire, ou bouton de libération manuelle) n'agit qu'après cette date : `non joué` le jour même, à revérifier à J+2 dans **Finance** et dans **Revenus** du praticien |

## 3. Patient : compléments

| # | Action | Attendu |
|---|---|---|
| P8 | **Profil** et **Médical** : modifier un champ, recharger | valeur conservée |
| P9 | **Notifications** : activer le push dans ce navigateur, puis « Envoyer une notification de test » | notification reçue ; le clic ouvre la page notifiée (iPhone : tâche 9 du document 16) |
| P10 | **Support** : ouvrir une demande | demande créée, visible côté administrateur (A6) |
| P11 | `/contact` déconnecté : envoyer le formulaire | message de succès ; « Répondre » dans la boîte de recette vise l'adresse du visiteur (dernier point ouvert du contact) |

## 4. Praticien : compléments

| # | Action | Attendu |
|---|---|---|
| T1 | Praticien neuf : inscription par `/signup/practitioner`, dépôt d'une pièce justificative fictive | inscription acceptée ; compte en attente de KYC, sans accès aux fonctions réservées |
| T5 | **Disponibilités** : ajouter un créneau et une exception avec un motif | le patient voit le créneau ; le motif de l'exception n'est visible que du praticien |
| T6 | **Coordonnées** : afficher le numéro de reversement | numéro affiché ; saisie limitée à 8 chiffres (décision en attente, document 16 § 7) |
| T7 | **Revenus** : demander un reversement | `non joué` si le compte sandbox refuse les dépôts (S7, tâche 12) ; sinon demande enregistrée et suivie |
| T8 | **Academy** | onglet visible pour un praticien KYC approuvé ; catalogue vide tant qu'Akambi n'a rien publié (document 04 de l'Academy) |
| T9 | **Support** : ouvrir une demande | visible côté administrateur (A6) |

## 5. Coach

| # | Action | Attendu |
|---|---|---|
| C1 | Inscription « Coach sportif » (ou compte existant) | arrivée sur `/dashboard/coach` ; pas d'onglet Academy (règle actuelle, arbitrage D1) |
| C2 | **Séances** : créer une séance de groupe | séance visible du patient dans son onglet **Séances** |
| C3 | [P] Patient A : s'inscrire à la séance et payer (`0166000001`) | inscription payée ; **Revenus** du coach mis à jour |
| C4 | **Disponibilités** et **Profil** : modifier, recharger | valeurs conservées ; le profil apparaît dans `/search-coaches` |
| C5 | Rendez-vous individuel avec le patient, puis **Messages** | échange en temps réel, comme M1 |

## 6. Administrateur

| # | Onglet | Action | Attendu |
|---|---|---|---|
| A3 | **KYC** | approuver le praticien neuf de T1 après avoir ouvert sa pièce | pièce lisible (MinIO) ; le praticien accède à ses fonctions après reconnexion |
| A4 | **KYC** | refuser un second dossier fictif, avec un motif | le praticien voit le refus et son motif |
| A5 | **Vue d'ensemble** et **Opérations** | relever les compteurs | cohérents avec les cas joués (patients, praticiens, rendez-vous, revenus) |
| A6 | **Support** | traiter les demandes de P10 et T9 | réponse visible par le demandeur |
| A7 | **Webhooks** | événements FedaPay de P6 et C3 | statut `success` (ou équivalent), aucun en échec inexpliqué |
| A8 | **Audit** | actions de A3, A4 et A6 | journalisées avec l'administrateur et l'heure |
| A9 | **Admins** | lecture seule | liste des administrateurs ; ne rien modifier sans décision de l'équipe |
| A10 | **Conformité**, **OTP**, **API**, **Recherches** | ouvrir chaque onglet | chargement sans erreur |

## 7. Isolement et changements de compte

| # | Action | Attendu |
|---|---|---|
| X1 | Même profil de navigateur : Patient A se déconnecte, Patient B se connecte | aucune donnée de A visible (rendez-vous, paiement en cours, messages) — document 14 § 1 |
| X2 | Patient B colle l'URL d'une conversation de A (`/dashboard/patient?tab=messages&appointment=<id>`) | accès refusé, aucune autre conversation ouverte à la place |
| X3 | Patient B tente d'ouvrir `/admin` et `/dashboard/practitioner` | redirection ou refus, aucune donnée affichée |
| X4 | Praticien : ouvrir une ancienne notification (`/dashboard`) | redirection vers `/dashboard/practitioner` avec le bon onglet |
| X5 | Mobile (largeur de téléphone, outils de développement) : P4 à M1 côté patient | chat ouvert directement sur le bon rendez-vous ; pas de débordement horizontal |

## 8. Contrôles en fin de séance

**[VPS recette]** erreurs serveur depuis le repère du § 0 :

```bash
docker compose logs --since '<repère du § 0>' api worker | grep -E ' 5[0-9]{2} |ERROR' | grep -v 'INVALID_SIGNATURE' | tail -20
```

Attendu : aucune ligne, ou seulement des erreurs expliquées par un cas `ko` noté au § 9.

```bash
./fedapay-observe.sh
```

Attendu : les paiements de P6 et C3 en `paid`, leurs webhooks reçus, aucune anomalie de
réconciliation. Le grand livre reste équilibré (contrôle croisé du document 10 § 9).

## 9. Résultats

Version recettée : `<SHA du § 0>` ; date : `<jour>` ; joué par : `<équipe>`.

| Bloc | Cas | Résultat |
|---|---|---|
| Parcours principal | P1 à P7, T2 à T4, M1, M2, A1, A2 | |
| Patient | P8 à P11 | |
| Praticien | T1, T5 à T9 | |
| Coach | C1 à C5 | |
| Administrateur | A3 à A10 | |
| Isolement | X1 à X5 | |
| Fin de séance | § 8 | |

**Décision** : la version peut partir en production (tâche 10 du document 16 § 6) quand tous les
cas sont `ok`, ou `non joué` avec un motif extérieur à la version (A2, T7). Tout `ko` ouvre une
correction dans le lot concerné, puis on rejoue les cas touchés sur la nouvelle version.

Les résultats sont reportés au document 16 § 6 (tâche 8) et au document 10 § 9, avec la version.
