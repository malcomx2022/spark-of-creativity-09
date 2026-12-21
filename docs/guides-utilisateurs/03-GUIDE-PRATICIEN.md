# Guide praticien

Ce guide accompagne le professionnel de santé (médecin, infirmier, kinésithérapeute…) dans son
espace (`/dashboard/practitioner`) : validation du dossier, traitement des demandes, suivi de
visite, rapports, revenus et reversements. Les coachs sportifs ont un
[guide dédié](04-GUIDE-COACH.md).

> Toutes les personnes, adresses et données de santé visibles sur les captures sont **fictives**.

## Sommaire

1. [Avant la validation du dossier](#1-avant-la-validation-du-dossier)
2. [Le tableau de bord](#2-le-tableau-de-bord)
3. [RDV : traiter les demandes](#3-rdv--traiter-les-demandes)
4. [Le déroulement d'une visite](#4-le-déroulement-dune-visite)
5. [Profil et documents](#5-profil-et-documents)
6. [Disponibilités](#6-disponibilités)
7. [Coordonnées de reversement](#7-coordonnées-de-reversement)
8. [Revenus et reversements](#8-revenus-et-reversements)
9. [Rapports de consultation](#9-rapports-de-consultation)
10. [Notes de soin](#10-notes-de-soin)
11. [Messages](#11-messages)
12. [Avis](#12-avis)
13. [Notifications](#13-notifications)
14. [Support](#14-support)
15. [DomiCares Academy](#15-domicares-academy)
16. [Sur téléphone](#16-sur-téléphone)

## 1. Avant la validation du dossier

Après l'[inscription](01-PREMIERS-PAS.md#praticien-ou-coach-sportif), l'espace s'ouvre avec le
bandeau **Compte non opérationnel** : l'équipe vérifie vos documents (24 à 48 heures en général).
Vous ne pouvez ni accepter ni refuser de consultation, mais vous pouvez compléter votre profil,
vos disponibilités et vos coordonnées de reversement. Vous êtes prévenu par e-mail et SMS de la
décision ; en cas de dossier incomplet ou refusé, le motif apparaît dans **Profil** (statut
d'agrément) et vous pouvez remplacer les pièces demandées.

![Compte en attente de validation](captures/bureau/praticien-00b-attente-kyc.png)

## 2. Le tableau de bord

![Tableau de bord praticien](captures/bureau/praticien-00-accueil.png)

Quatre compteurs : demandes **à traiter**, rendez-vous **confirmés** à venir, consultations
**terminées** et **temps total** du mois. Les onglets donnent accès aux modules ; l'adresse de la
page suit l'onglet ouvert (`?tab=…`), ce qui permet aux notifications d'ouvrir directement le bon
écran.

## 3. RDV : traiter les demandes

![Onglet RDV](captures/bureau/praticien-01-rendez-vous.png)

L'onglet **RDV** classe vos rendez-vous en quatre sous-onglets :

| Sous-onglet | Contenu | Actions |
|---|---|---|
| À traiter | nouvelles demandes (patient, date, heure, adresse, motif, urgence) | **Accepter**, **Refuser**, **Contacter** |
| 💳 Paiement | demandes acceptées en attente du paiement du patient | attendre, ou contacter le patient |
| Confirmés | rendez-vous payés à honorer | suivi de visite, **Terminer**, annuler |
| Terminés | consultations closes | relire, rédiger le rapport |

- **Accepter** envoie au patient la demande de paiement (Mobile Money) ; le rendez-vous passe dans
  **Paiement**, puis dans **Confirmés** dès que le paiement est reçu.
- **Refuser** libère la demande : DomiCares la propose à un autre praticien disponible.
- Une nouvelle demande vous est signalée par notification et par SMS : répondez vite, le patient attend.

## 4. Le déroulement d'une visite

Sur un rendez-vous confirmé, le bloc **Suivi de visite** indique au patient où vous en êtes :
**En préparation → En route → Arrivé → Consultation en cours**. Chaque étape envoie une
notification au patient (la position est partagée pendant le trajet si vous l'autorisez).

En fin de visite, **Terminer** ouvre le formulaire de fin de consultation : type de consultation,
gravité, constat clinique, diagnostic, traitement, suivi recommandé, et option de partage au
médecin traitant du patient. À l'enregistrement, le rendez-vous passe en attente de confirmation
par le patient (confirmation automatique au bout de 24 heures), puis dans **Terminés**.

## 5. Profil et documents

![Profil professionnel](captures/bureau/praticien-02-profil.png)

- **Complétion du profil** : un profil complet est mieux placé dans la recherche.
- **Statut d'agrément** : état de la validation (en attente, validé, incomplet, refusé) et
  commentaire de l'administrateur. Une fois le dossier validé, les documents ne sont plus
  modifiables, seulement consultables.
- **Profil professionnel** : biographie, diplômes, langues, expérience, numéro d'agrément, rayon
  d'intervention et communes desservies.
- **Zone d'intervention** et **Localisation** : adresse de base et coordonnées GPS utilisées pour
  le calcul des distances ; **Modifier ma localisation** pour les changer.
- **Documents KYC** : pièces fournies et manquantes (photo, pièce d'identité, autorisation
  d'exercice, assurance RCP), avec **Voir** et téléchargement.

## 6. Disponibilités

![Disponibilités](captures/bureau/praticien-03-disponibilites.png)

- **Statut de disponibilité** : l'interrupteur **En ligne / Hors ligne**. Hors ligne, vous ne
  recevez plus de nouvelles demandes.
- **Planning hebdomadaire** : créneaux répétés chaque semaine. **Ajouter un créneau** (jour, heure
  de début, heure de fin) ; la corbeille supprime un créneau. Les patients ne se voient proposer
  que ces créneaux.
- **Exceptions et congés** : calendrier du mois et **Ajouter une exception** (date, indisponible
  ou disponible, motif). Le motif reste privé : les patients voient seulement le jour fermé.
  **Exporter ICS** ajoute vos exceptions à votre agenda personnel.

![Ajouter un créneau](captures/bureau/praticien-03b-ajout-creneau.png)

## 7. Coordonnées de reversement

![Coordonnées bancaires](captures/bureau/praticien-04-coordonnees.png)

Indiquez où recevoir vos revenus : **MTN Mobile Money**, **Moov Money** ou virement bancaire.
Renseignez le nom du titulaire exactement comme chez l'opérateur ou la banque et le numéro
(+229 suivi de 10 chiffres), puis **Vérifier les informations** et **Enregistrer**. Sans
coordonnées vérifiées, aucun reversement ne peut vous être fait.

## 8. Revenus et reversements

![Revenus et reversements](captures/bureau/praticien-05-revenus.png)

| Indicateur | Signification |
|---|---|
| Solde disponible | montant prêt à vous être reversé |
| En attente | paiements de consultations pas encore terminées |
| En rétention | consultations terminées, dans le délai de garantie (2 jours par défaut) |
| Total revenus nets | cumul de vos gains après commission et frais |
| Dernier versement | date et montant du dernier reversement reçu |

Le tableau **Historique des paiements** détaille, pour chaque consultation, le montant payé, la
**commission** DomiCares, les **frais** de la passerelle de paiement et votre **net**. L'onglet
**Reversements** liste les virements reçus. **Exporter PDF** produit un relevé ; les filtres de
période (3, 6, 12 mois) s'appliquent aux graphiques et aux tableaux.

Les reversements sont préparés et exécutés par l'équipe DomiCares sur vos coordonnées vérifiées,
une fois le solde disponible.

## 9. Rapports de consultation

![Rapports de consultation](captures/bureau/praticien-06-rapports.png)

La liste de vos rapports, classés par gravité, avec recherche par patient ou diagnostic.
**Nouveau rapport** permet d'en rédiger un pour une consultation existante (si vous ne l'avez pas
fait au moment de **Terminer**) ; l'œil ouvre un rapport pour le relire ou le compléter. Le patient
est notifié et retrouve le rapport dans son module **Rapports**.

## 10. Notes de soin

![Note de soin au format SOAP](captures/bureau/praticien-06c-note-soin.png)

L'onglet **Notes de soin** sert aux notes cliniques courtes de suivi, au format SOAP ; le compte
rendu formel reste dans **Rapports**.

1. Dans **Rendez-vous récents**, cliquez sur une consultation terminée. Le badge indique si elle a
   déjà une note (**Note complétée**) ou non (**Sans note**).
2. Renseignez **Subjectif (S)** (ce que rapporte le patient), **Objectif (O)** (vos constats et
   mesures), **Analyse (A)** et **Plan (P)**. Le point d'interrogation rappelle quand utiliser ce
   format.
3. **Sauvegarder** enregistre la note ; tant que **Partager avec le patient** reste désactivé,
   elle n'est visible que par vous et vous pouvez la reprendre plus tard.
4. Pour la partager, activez **Partager avec le patient**, puis cliquez sur **Partager** (ou
   **Sauvegarder**) : une confirmation est toujours demandée. Le patient est alors notifié et
   retrouve la note dans son module **Rapports** ; le formulaire indique ensuite qu'elle est
   partagée.

**Notes de soin enregistrées** liste vos notes (badge **Partagé** le cas échéant) ; l'œil ouvre le
détail et permet de la télécharger.

## 11. Messages

![Liste des conversations](captures/bureau/praticien-07-messages.png)

En haut du module, trois compteurs portent sur les conversations chargées dans la liste :

| Compteur | Signification |
|---|---|
| Conversations | nombre de conversations |
| Non lus | nombre total de messages non lus |
| Avec non lus | nombre de conversations contenant au moins un message non lu |

La recherche porte sur le nom du patient et sur le dernier message ; le filtre **Toutes / Non
lues** limite la liste aux conversations qui contiennent des messages non lus.

![Messagerie praticien](captures/bureau/praticien-07b-conversation.png)

Une conversation par rendez-vous ; les messages arrivent en temps réel. **Entrée** envoie,
**Maj+Entrée** passe à la ligne, le trombone joint une image ou un PDF (5 Mo maximum). Restez
factuel : la messagerie sert à organiser la visite, pas à remplacer la consultation.

## 12. Avis

![Avis](captures/bureau/praticien-08-avis.png)

Les évaluations laissées par vos patients après les consultations : note moyenne, répartition
des notes et commentaires. La note moyenne apparaît dans la recherche de praticiens.

## 13. Notifications

![Notifications](captures/bureau/praticien-09-notifications.png)

Nouvelles demandes, paiements reçus, messages, décisions de validation… Un clic ouvre l'écran
concerné. Réglez vos canaux (e-mail, SMS, push) et activez les notifications push sur votre
téléphone pour ne manquer aucune demande.

## 14. Support

![Support](captures/bureau/praticien-10-support.png)

**Nouveau ticket** pour toute question (zone d'intervention, paiement, compte…) ; la réponse de
l'équipe arrive en notification et sur le ticket.

## 15. DomiCares Academy

![DomiCares Academy](captures/bureau/praticien-11-academy.png)

Formations proposées avec Akambi Consulting, visibles pour les praticiens dont le dossier est
validé. Choisissez une formation dans le **Catalogue**, inscrivez-vous : le cours se déroule sur
la plateforme Akambi et l'attestation se télécharge depuis DomiCares à la fin. Le catalogue est
vide tant qu'aucune formation n'est publiée.

## 16. Sur téléphone

Les onglets défilent horizontalement sous les compteurs ; chaque module garde ses fonctions.

| RDV | Disponibilités | Revenus |
|---|---|---|
| ![RDV sur téléphone](captures/mobile/praticien-01-rendez-vous.png) | ![Disponibilités sur téléphone](captures/mobile/praticien-03-disponibilites.png) | ![Revenus sur téléphone](captures/mobile/praticien-05-revenus.png) |

Les autres modules sur téléphone :

| Compte en attente de validation | Tableau de bord | Profil |
|---|---|---|
| ![Compte en attente de validation sur téléphone](captures/mobile/praticien-00b-attente-kyc.png) | ![Tableau de bord sur téléphone](captures/mobile/praticien-00-accueil.png) | ![Profil sur téléphone](captures/mobile/praticien-02-profil.png) |

| Ajouter un créneau | Coordonnées | Rapports |
|---|---|---|
| ![Ajouter un créneau sur téléphone](captures/mobile/praticien-03b-ajout-creneau.png) | ![Coordonnées sur téléphone](captures/mobile/praticien-04-coordonnees.png) | ![Rapports sur téléphone](captures/mobile/praticien-06-rapports.png) |

| Note de soin | Liste des conversations | Conversation |
|---|---|---|
| ![Note de soin sur téléphone](captures/mobile/praticien-06c-note-soin.png) | ![Liste des conversations sur téléphone](captures/mobile/praticien-07-messages.png) | ![Conversation sur téléphone](captures/mobile/praticien-07b-conversation.png) |

| Avis | Notifications | Support |
|---|---|---|
| ![Avis sur téléphone](captures/mobile/praticien-08-avis.png) | ![Notifications sur téléphone](captures/mobile/praticien-09-notifications.png) | ![Support sur téléphone](captures/mobile/praticien-10-support.png) |

| Academy |
|---|
| ![Academy sur téléphone](captures/mobile/praticien-11-academy.png) |
