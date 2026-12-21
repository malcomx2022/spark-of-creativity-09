# Guide administrateur

Ce guide s'adresse à l'équipe DomiCares qui exploite la plateforme depuis le back-office
(`/admin`) : validation des praticiens, suivi des opérations, finance, support, conformité et
contrôles techniques.

> Toutes les personnes et données visibles sur les captures sont **fictives**. Le back-office
> donne accès à des données personnelles et de santé : ne l'ouvrez que sur un poste de confiance,
> et déconnectez-vous en fin de session.

## Sommaire

1. [Connexion](#1-connexion)
2. [Vue d'ensemble et utilisateurs](#2-vue-densemble-et-utilisateurs)
3. [Admins](#3-admins)
4. [KYC : valider les praticiens](#4-kyc--valider-les-praticiens)
5. [Opérations](#5-opérations)
6. [Finance](#6-finance)
7. [Support](#7-support)
8. [OTP](#8-otp)
9. [API](#9-api)
10. [Conformité](#10-conformité)
11. [Audit](#11-audit)
12. [Webhooks](#12-webhooks)
13. [Recherches](#13-recherches)
14. [Academy](#14-academy)
15. [Bonnes pratiques](#15-bonnes-pratiques)

## 1. Connexion

Connectez-vous par `/admin/login` avec un compte doté d'un rôle d'administration (les rôles sont
attribués côté serveur, jamais par l'interface d'inscription). Une page demandée avant la
connexion, par exemple `/admin?tab=kyc` depuis une notification, est rouverte après celle-ci.

![Connexion administrateur](captures/bureau/public-14-connexion-admin.png)

## 2. Vue d'ensemble et utilisateurs

![Tableau de bord administrateur](captures/bureau/admin-00-accueil.png)

Quatre compteurs : **patients**, **praticiens**, **rendez-vous** et **revenus**. L'onglet **Vue
d'ensemble** liste les patients et les praticiens (recherche par nom, pagination) ; une ligne
ouvre la fiche détaillée de l'utilisateur.

![Liste des utilisateurs](captures/bureau/admin-01-vue-ensemble.png)

Le bouton **Nettoyer les comptes non-test** supprime définitivement les comptes qui ne sont pas des
comptes de test : il est réservé aux environnements de recette et **refusé par le serveur en
production**. Ne l'utilisez jamais sans décision de l'équipe.

Chaque onglet a sa propre adresse (`/admin?tab=…`), utilisable en favori.

## 3. Admins

![Administrateurs](captures/bureau/admin-02-administrateurs.png)

Liste des administrateurs et de leurs rôles ; création d'un administrateur et réinitialisation de
mot de passe. Toute modification doit être décidée par l'équipe : elle est journalisée dans
**Audit**.

## 4. KYC : valider les praticiens

![File d'attente KYC](captures/bureau/admin-03-kyc.png)

La **file d'attente KYC** liste les praticiens et coachs en attente de vérification.

1. **Voir** ouvre les pièces fournies (pièce d'identité, autorisation d'exercice ou diplôme).
2. Décidez :
   - **Approuver** : le praticien peut recevoir des demandes ;
   - **Incomplet** : il doit fournir ou remplacer des pièces ;
   - **Refuser** : dossier rejeté.
   Indiquez un commentaire clair : le praticien le lit dans son profil (statut d'agrément).
3. Le praticien est notifié ; ses nouveaux droits s'appliquent à sa prochaine connexion.

L'**Historique des validations** garde toutes les décisions (date, commentaire) ; **Historique**
détaille les étapes d'un dossier.

## 5. Opérations

![Opérations](captures/bureau/admin-04-operations.png)

- **RDV en temps réel** : rendez-vous du jour et leur avancement (filtre par statut).
- **Modération avis** : avis en attente, à publier ou masquer (contenu injurieux, données
  personnelles, hors sujet).
- **Litiges** : réclamations ouvertes entre patients et praticiens ; échanger avec les parties
  et suivre la résolution.

## 6. Finance

![Finance](captures/bureau/admin-05-finance.png)

Les indicateurs du haut : **revenus totaux**, **commission plateforme**, **fonds en rétention**,
**prêt à reverser**, **paiements en cours** et **paiements réussis**. Le bandeau rappelle le
circuit d'un paiement :

**1. Patient paie → 2. Fonds retenus (48 h) → 3. Libération automatique → 4. Création d'un lot →
5. Exécution du reversement.**

| Sous-onglet | Usage |
|---|---|
| Flux temps réel | soldes en attente, en rétention et disponibles ; dernières transactions FedaPay |
| Paiements | recherche et détail des paiements (statut, montant, commission, part du praticien) |
| Reversements | reversements individuels aux praticiens et coachs |
| Lots de versement | regroupement des reversements disponibles, puis exécution |
| Release Fonds | libération des fonds dont la rétention est échue (le job horaire le fait aussi) |
| Remboursements | remboursements des paiements (annulation d'un rendez-vous payé, séance annulée) |
| Réconciliation | comparaison avec FedaPay et signalement des écarts |
| Événements | historique des événements de paiement |

La libération n'agit que sur les fonds dont la date de fin de rétention est passée (2 jours par
défaut). Un reversement exige des coordonnées vérifiées chez le bénéficiaire. Respectez les
procédures FedaPay de l'équipe avant toute opération sur des fonds réels.

## 7. Support

![Support](captures/bureau/admin-06-support.png)

- **Tickets** : demandes des patients, praticiens et coachs, filtrables par statut et priorité.
  **Gérer** ouvre le ticket : réponse, statut (Ouvert, En cours, Résolu, Fermé), priorité,
  assignation. Le demandeur reçoit la réponse en notification.
- **Base de connaissances** : questions fréquentes publiées par catégorie (paiements,
  rendez-vous, compte…) et par public (tous, patients, praticiens).

## 8. OTP

![OTP](captures/bureau/admin-07-otp.png)

Statistiques des codes de connexion par SMS (envois du jour et de la semaine, taux de succès,
numéros bloqués) et historique des tentatives. Un numéro bloqué après trop d'échecs peut être
débloqué à la demande vérifiée de son titulaire.

## 9. API

![API](captures/bureau/admin-08-api.png)

État des services externes : **FedaPay** (environnement sandbox ou live), **Twilio** (SMS) et
**stockage** des fichiers, avec les volumes du jour et la configuration FedaPay.

## 10. Conformité

![Conformité](captures/bureau/admin-09-conformite.png)

- **Consentements** : versions des CGU, de la charte des praticiens, du partage de données et du
  marketing, avec leur taux d'acceptation. **Nouvelle version** prépare un texte, à activer une fois
  validé.
- **Configuration système** : paramètres de la plateforme (par exemple le taux de commission et
  les frais de paiement). Une modification a un effet immédiat sur les nouveaux paiements.

## 11. Audit

![Audit](captures/bureau/admin-10-audit.png)

Journal des actions sensibles : décisions KYC, réponses du support, changements de configuration,
opérations financières, avec l'auteur et l'heure. C'est la référence en cas de contrôle.

## 12. Webhooks

![Webhooks](captures/bureau/admin-11-webhooks.png)

Configuration du webhook FedaPay (adresse à déclarer chez FedaPay), historique des notifications
reçues (paiements, transferts) et leur traitement. Un événement en échec peut être rejoué ; un échec
inexpliqué doit être signalé à l'équipe technique. En environnement de test (sandbox), un outil
permet aussi de simuler un paiement.

## 13. Recherches

![Recherches](captures/bureau/admin-12-recherches.png)

Activité des pages de recherche de praticiens et de coachs : actions totales, visiteurs connectés
ou anonymes, clics vers une demande de rendez-vous ou un contact et taux de conversion, sur
24 heures ou 7 jours. Utile pour mesurer l'intérêt par catégorie et repérer les zones où l'offre
manque.

## 14. Academy

![Academy](captures/bureau/admin-13-academy.png)

Suivi de DomiCares Academy (formations Akambi) : indicateurs, synchronisations avec Akambi et
inscriptions des praticiens.

## 15. Bonnes pratiques

- Ouvrir les pièces KYC avant toute décision ; motiver chaque refus ou dossier incomplet.
- Ne jamais copier de données de santé hors du back-office (messagerie, captures, e-mails).
- Toute opération financière manuelle (libération, remboursement, lot) se fait selon la procédure
  de l'équipe et se vérifie ensuite dans **Audit** et **Webhooks**.
- Se déconnecter (**Se déconnecter**, en haut du tableau de bord) en quittant le poste.

Sur téléphone, les onglets défilent horizontalement ; le back-office reste plus confortable sur
ordinateur.

| Vue d'ensemble | KYC |
|---|---|
| ![Vue d'ensemble sur téléphone](captures/mobile/admin-00-accueil.png) | ![KYC sur téléphone](captures/mobile/admin-03-kyc.png) |

Les autres onglets sur téléphone :

| Connexion | Liste des utilisateurs | Admins |
|---|---|---|
| ![Connexion sur téléphone](captures/mobile/public-14-connexion-admin.png) | ![Liste des utilisateurs sur téléphone](captures/mobile/admin-01-vue-ensemble.png) | ![Admins sur téléphone](captures/mobile/admin-02-administrateurs.png) |

| Opérations | Finance | Support |
|---|---|---|
| ![Opérations sur téléphone](captures/mobile/admin-04-operations.png) | ![Finance sur téléphone](captures/mobile/admin-05-finance.png) | ![Support sur téléphone](captures/mobile/admin-06-support.png) |

| OTP | API | Conformité |
|---|---|---|
| ![OTP sur téléphone](captures/mobile/admin-07-otp.png) | ![API sur téléphone](captures/mobile/admin-08-api.png) | ![Conformité sur téléphone](captures/mobile/admin-09-conformite.png) |

| Audit | Webhooks | Recherches |
|---|---|---|
| ![Audit sur téléphone](captures/mobile/admin-10-audit.png) | ![Webhooks sur téléphone](captures/mobile/admin-11-webhooks.png) | ![Recherches sur téléphone](captures/mobile/admin-12-recherches.png) |

| Academy |
|---|
| ![Academy sur téléphone](captures/mobile/admin-13-academy.png) |
