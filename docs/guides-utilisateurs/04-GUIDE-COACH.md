# Guide coach sportif

Ce guide accompagne le coach sportif dans son espace (`/dashboard/coach`) : créer et animer des
séances de groupe, recevoir des rendez-vous individuels, suivre ses revenus.

> Toutes les personnes et adresses visibles sur les captures sont **fictives**.

## Sommaire

1. [Inscription et validation](#1-inscription-et-validation)
2. [Le tableau de bord](#2-le-tableau-de-bord)
3. [Séances de groupe](#3-séances-de-groupe)
4. [Rendez-vous individuels](#4-rendez-vous-individuels)
5. [Revenus et coordonnées de reversement](#5-revenus-et-coordonnées-de-reversement)
6. [Disponibilité et tarifs](#6-disponibilité-et-tarifs)
7. [Profil](#7-profil)
8. [Notifications, support et messages](#8-notifications-support-et-messages)
9. [Sur téléphone](#9-sur-téléphone)

## 1. Inscription et validation

Le coach s'inscrit par le formulaire praticien en choisissant la profession **Coach sportif**
([Premiers pas](01-PREMIERS-PAS.md#praticien-ou-coach-sportif)) : types de séances proposés, zone
et rayon d'intervention, et diplôme ou certification obligatoires. L'équipe DomiCares valide le
dossier comme pour un praticien ; ensuite, la connexion par `/practitioner-login` ouvre
directement l'espace coach. Le profil apparaît alors dans **Trouver un coach** (`/search-coaches`).

## 2. Le tableau de bord

![Tableau de bord coach](captures/bureau/coach-00-accueil.png)

Trois compteurs : **séances à venir** (séances de groupe et rendez-vous), **participants totaux**
et **revenus** nets récents. Les onglets : Séances, Rendez-vous, Revenus, Disponibilité, Profil,
Notifications, Support, Messages.

## 3. Séances de groupe

![Mes séances de groupe](captures/bureau/coach-01-seances.png)

Chaque carte indique le type (individuelle, duo, groupe), le statut, la date, l'horaire, le lieu,
le nombre d'inscrits (dont payés) et le prix par personne.

### Créer une séance

1. **Créer une séance de groupe**.
2. Renseignez le **nom**, le **type**, le **prix par personne** (10 000 FCFA minimum, 500 000 au
   maximum), le nombre de **participants maximum et minimum**, la **date** (dans le futur), les
   heures de **début et de fin**, le **lieu** (recherche d'adresse) et une **description**
   (objectifs, matériel à prévoir).
3. Validez : la séance est **Planifiée** et visible des patients.

![Créer une séance de groupe](captures/bureau/coach-01b-creation-seance.png)

### Cycle de vie d'une séance

| Statut | Signification | Actions du coach |
|---|---|---|
| Planifiée | ouverte aux inscriptions | **Modifier**, **Annuler** ; confirmer dès que le minimum de participants ayant payé est atteint |
| Confirmée | la séance aura lieu ; les participants sont prévenus | animer la séance, puis la terminer |
| Terminée | séance réalisée | — |
| Annulée | séance annulée | les inscrits sont prévenus ; les paiements reçus sont remboursés par l'équipe |

La mention **Min N participants requis** rappelle qu'une séance ne peut être confirmée qu'avec au
moins N participants ayant payé. Un changement de date ou d'horaire est notifié aux inscrits.

## 4. Rendez-vous individuels

![Rendez-vous du coach](captures/bureau/coach-02-rendez-vous.png)

Les demandes de séances individuelles se traitent comme celles d'un praticien : **Accepter**
déclenche la demande de paiement au patient, **Refuser** libère la demande ; le rendez-vous payé
passe en confirmé, puis en terminé à l'issue de la séance (voir le
[guide praticien, § 3 et 4](03-GUIDE-PRATICIEN.md#3-rdv--traiter-les-demandes)).

## 5. Revenus et coordonnées de reversement

![Revenus du coach](captures/bureau/coach-03-revenus.png)

- **Coordonnées bancaires** (haut de l'onglet) : MTN Mobile Money, Moov Money ou banque ; nom du
  titulaire et numéro exactement comme chez l'opérateur, puis **Vérifier les informations**.
- **Solde disponible**, **en rétention** (délai de garantie après la séance), **revenus
  séances** et **total net** (après commission).
- Graphiques d'évolution et de répartition (séances / rendez-vous), filtre de période et
  **Exporter en PDF**.
- Tableaux **Séances de groupe**, **Rendez-vous** et **Reversements** : montant, commission et net
  de chaque paiement.

Les reversements sont exécutés par l'équipe DomiCares sur les coordonnées vérifiées.

## 6. Disponibilité et tarifs

![Disponibilité du coach](captures/bureau/coach-04-disponibilites.png)

- **En ligne / Hors ligne** : recevoir ou non de nouvelles demandes.
- **Planning hebdomadaire** et **Exceptions et congés** : comme pour les praticiens
  ([guide praticien, § 6](03-GUIDE-PRATICIEN.md#6-disponibilités)).
- **Tarifs des services** : **Ajouter un tarif** (type de service, prix, durée) pour les séances
  individuelles ; sans tarif, vous ne recevez pas de rendez-vous individuels.

## 7. Profil

![Profil du coach](captures/bureau/coach-05-profil.png)

Biographie, types de séances, zone et rayon d'intervention, localisation et documents : ces
informations alimentent votre fiche dans la recherche de coachs.

## 8. Notifications, support et messages

| Notifications | Support | Messages |
|---|---|---|
| ![Notifications](captures/bureau/coach-06-notifications.png) | ![Support](captures/bureau/coach-07-support.png) | ![Messages](captures/bureau/coach-08-messages.png) |

- **Notifications** : inscriptions, paiements, messages ; réglage des canaux et du push.
- **Support** : **Nouveau ticket** pour toute question à l'équipe.
- **Messages** : conversations avec les patients de vos rendez-vous individuels, en temps réel ;
  mêmes compteurs (**Conversations**, **Non lus**, **Avec non lus**), recherche et filtre que
  l'espace praticien (voir le [guide praticien](03-GUIDE-PRATICIEN.md#11-messages)).

## 9. Sur téléphone

| Séances | Revenus |
|---|---|
| ![Séances sur téléphone](captures/mobile/coach-01-seances.png) | ![Revenus sur téléphone](captures/mobile/coach-03-revenus.png) |

Les autres modules sur téléphone :

| Tableau de bord | Créer une séance | Rendez-vous |
|---|---|---|
| ![Tableau de bord sur téléphone](captures/mobile/coach-00-accueil.png) | ![Créer une séance sur téléphone](captures/mobile/coach-01b-creation-seance.png) | ![Rendez-vous sur téléphone](captures/mobile/coach-02-rendez-vous.png) |

| Disponibilité et tarifs | Profil | Notifications |
|---|---|---|
| ![Disponibilité et tarifs sur téléphone](captures/mobile/coach-04-disponibilites.png) | ![Profil sur téléphone](captures/mobile/coach-05-profil.png) | ![Notifications sur téléphone](captures/mobile/coach-06-notifications.png) |

| Support | Messages |
|---|---|
| ![Support sur téléphone](captures/mobile/coach-07-support.png) | ![Messages sur téléphone](captures/mobile/coach-08-messages.png) |
