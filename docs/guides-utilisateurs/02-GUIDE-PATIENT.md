# Guide patient

Ce guide accompagne le patient dans son espace DomiCares (`/dashboard/patient`) : demander un
soignant à domicile, payer par Mobile Money, échanger avec le praticien, consulter ses comptes
rendus et gérer son dossier médical.

> Toutes les personnes, adresses et données de santé visibles sur les captures sont **fictives**
> (jeu de démonstration, voir le [sommaire](README.md#captures-décran)).

## Sommaire

1. [Créer son compte et se connecter](#1-créer-son-compte-et-se-connecter)
2. [Le tableau de bord](#2-le-tableau-de-bord)
3. [Rendez-vous](#3-rendez-vous)
4. [Payer un rendez-vous](#4-payer-un-rendez-vous)
5. [Le jour de la consultation](#5-le-jour-de-la-consultation)
6. [Séances de groupe](#6-séances-de-groupe)
7. [Évaluation santé (triage)](#7-évaluation-santé-triage)
8. [Rapports et notes de soin](#8-rapports-et-notes-de-soin)
9. [Mon profil](#9-mon-profil)
10. [Dossier médical](#10-dossier-médical)
11. [Paiements](#11-paiements)
12. [Messages](#12-messages)
13. [Notifications](#13-notifications)
14. [Avis](#14-avis)
15. [Support](#15-support)
16. [Sur téléphone](#16-sur-téléphone)

## 1. Créer son compte et se connecter

Les écrans d'inscription et de connexion sont décrits dans
[Premiers pas](01-PREMIERS-PAS.md#3-créer-un-compte) : inscription par `/signup/patient`, puis
connexion par mot de passe (`/patient-login`) ou par code SMS (`/login`).

## 2. Le tableau de bord

![Tableau de bord patient](captures/bureau/patient-00-accueil.png)

En haut, trois compteurs : **rendez-vous à venir**, **en attente** (demandes sans réponse ou à payer)
et **consultations totales**. En dessous, une carte par module ; un clic ouvre le module sous les
cartes. L'adresse de la page reflète le module ouvert (`?tab=…`) : elle peut être mise en favori.

| Carte | Contenu |
|---|---|
| Rendez-vous | demandes, paiements à faire, rendez-vous à venir et historique |
| Séances de groupe | inscriptions aux séances des coachs |
| Évaluation santé | questionnaire d'orientation et historique |
| Rapports | comptes rendus de consultation et notes de soin |
| Messages | conversations avec les praticiens |
| Mon profil | identité, contacts d'urgence, adresses |
| Dossier médical | groupe sanguin, allergies, traitements, médecin traitant |
| Paiements | historique, reçus, moyens de paiement |
| Notifications | alertes et préférences (e-mail, SMS, push) |
| Avis | évaluations laissées aux praticiens |
| Support | demandes d'aide, documents légaux, export des données |

Le bouton rouge **Urgence 112** de l'en-tête reste visible partout. DomiCares ne remplace pas les
secours : en cas de détresse vitale, appelez le 112.

## 3. Rendez-vous

![Module Rendez-vous](captures/bureau/patient-01-rendez-vous.png)

Le module affiche :

- un encadré rouge **Paiement requis** dès qu'un praticien a accepté une demande ;
- les compteurs **Total, Confirmés, En attente, Terminés, Annulés** ;
- la liste **À venir** / **Historique**, avec filtre par statut et tri ;
- le **suivi du praticien** pour un rendez-vous confirmé (« en route », « arrivé »).

### Demander un rendez-vous

1. Cliquez sur **Nouveau rendez-vous**.
2. Indiquez le lieu : **Géolocalisation automatique** (autorisez la localisation dans le
   navigateur ; le système cherche un praticien disponible dans un rayon de 100 km) ou
   **Saisir l'adresse manuellement**.
3. Choisissez la **catégorie de praticien**, la **date** et un **créneau** proposé.
4. Précisez le **niveau d'urgence** et le **motif** (quelques mots suffisent), puis envoyez.

![Demander un rendez-vous](captures/bureau/patient-01b-nouveau-rendez-vous.png)

Vous pouvez aussi choisir un praticien précis depuis la
[recherche de praticiens](01-PREMIERS-PAS.md#2-découvrir-loffre-sans-compte).

### Statuts d'un rendez-vous

| Statut affiché | Signification | Votre action |
|---|---|---|
| En attente praticien | la demande est transmise au praticien | attendre sa réponse (notification) |
| 💳 Paiement requis | le praticien a accepté | **Payer maintenant** |
| Confirmé | paiement reçu, rendez-vous réservé | se rendre disponible ; **Contacter** ou écrire au praticien |
| En cours | le praticien est sur place | — |
| Terminé | consultation close | lire le compte rendu, laisser un avis |
| Refusé / Annulé | demande refusée ou annulée | refaire une demande si besoin |

Si le praticien refuse, DomiCares cherche un autre praticien disponible. **Annuler** reste possible
tant que le rendez-vous n'est pas terminé ; un rendez-vous déjà payé et annulé donne lieu à un
remboursement traité par le support.

## 4. Payer un rendez-vous

1. Cliquez sur **Payer maintenant** (encadré rouge ou carte du rendez-vous).
2. Choisissez **MTN Mobile Money** ou **Moov Money**.
3. Vérifiez le **nom** du titulaire du compte Mobile Money, l'**e-mail** (facultatif, pour recevoir la
   confirmation) et le **numéro** (+229 suivi de 8 ou 10 chiffres).
4. Validez, puis confirmez le paiement sur votre téléphone (message de l'opérateur).

![Paiement sécurisé](captures/bureau/patient-01c-paiement.png)

Le rendez-vous passe en **Confirmé** dès que FedaPay confirme le paiement ; une notification le
signale. Si vous fermez la fenêtre en cours de route, le paiement reprend depuis le module
**Paiements** (bouton **Continuer sur FedaPay**).

> L'encadré « Mode Test » et ses numéros n'apparaissent qu'en environnement de test (sandbox
> FedaPay) : en production, utilisez votre vrai numéro Mobile Money.

## 5. Le jour de la consultation

- Le praticien signale son départ puis son arrivée : la carte **Suivi de votre praticien** et les
  notifications « Praticien en route » / « Praticien arrivé » vous tiennent informé.
- En fin de visite, le praticien clôt la consultation. Vous recevez « Consultation terminée » :
  **confirmez-la** depuis la carte du rendez-vous. Sans réponse sous 24 h, elle est confirmée
  automatiquement.
- Le compte rendu et la note de soin partagés arrivent dans **Rapports**.

## 6. Séances de groupe

![Séances de groupe](captures/bureau/patient-02-seances.png)

Vos inscriptions aux séances collectives des coachs sportifs : compteurs (inscriptions, payées,
en attente, total payé), puis les **séances à venir** avec coach, lieu, horaire, nombre de
participants et statut de paiement. Pour s'inscrire, passez par la
[recherche de coachs](01-PREMIERS-PAS.md#2-découvrir-loffre-sans-compte) : le paiement suit le même
principe que pour un rendez-vous. Une séance n'a lieu que si le coach la **confirme** (nombre
minimum de participants atteint) ; vous en êtes notifié.

## 7. Évaluation santé (triage)

![Évaluation d'urgence médicale](captures/bureau/patient-03-triage.png)

Répondez aux questions (conscience, respiration, douleur thoracique, saignement, douleur,
symptômes associés) puis **Calculer le niveau d'urgence**. Le résultat donne l'un de trois
niveaux : **urgence** (consultation rapide nécessaire ; en cas de détresse vitale, appelez le 112),
**semi-urgent** (consultation dans les 24 h recommandée) ou **non urgent** (consultation de routine). **Voir l'historique des
évaluations** retrouve les résultats précédents. Ce questionnaire est une aide à l'orientation,
pas un diagnostic.

## 8. Rapports et notes de soin

![Rapports de consultation](captures/bureau/patient-04-rapports.png)

- **Mes rapports de consultation** : un rapport par consultation rédigé par le praticien (type,
  motif, constat clinique, diagnostic, traitement, suivi recommandé), classé par gravité
  (urgent, modéré, léger). Recherche, filtre et tri en haut à droite.
- **Mes notes de soin** : notes cliniques au format SOAP partagées par vos praticiens ; cliquez sur
  une note (icône œil) pour la lire et la télécharger.

## 9. Mon profil

![Mon profil](captures/bureau/patient-05-profil.png)

- **Photo de profil** : bouton appareil photo.
- **Informations personnelles** : nom, téléphone, sexe, date de naissance, puis **Enregistrer**.
- **Contacts d'urgence** : **Ajouter un contact** (nom, téléphone, lien) ; crayon pour modifier,
  corbeille pour supprimer.
- **Adresses** : **Ajouter une adresse** ; l'adresse **Par défaut** sert aux demandes de
  rendez-vous quand la géolocalisation n'est pas disponible.

## 10. Dossier médical

![Dossier médical](captures/bureau/patient-06-dossier-medical.png)

Résumé en haut (groupe sanguin, complétion, médecin traitant, partage), puis le formulaire :
groupe sanguin, allergies, maladies chroniques, médicaments en cours, notes. Cliquez sur
**Enregistrer les informations médicales** après modification.

- **Partager avec les praticiens** : autorise les praticiens de vos rendez-vous à consulter ces
  informations. Désactivé, elles restent visibles de vous seul.
- **Médecin traitant** : choisissez un praticien de la plateforme ou saisissez ses coordonnées ;
  il pourra recevoir les rapports de consultation que le praticien choisit de lui partager.

## 11. Paiements

![Paiements](captures/bureau/patient-07-paiements.png)

- Compteurs : **total payé**, **en attente**, **réussis**, **échoués**.
- **Historique des paiements** : montant, statut (Payé, Initialisé, Échoué…), opérateur, date et
  identifiant de transaction (copiable). Un paiement inachevé propose **Continuer sur FedaPay**.
- **Reçu** télécharge le justificatif ; **Exporter tous les paiements (CSV)** produit un fichier
  pour votre comptabilité.
- **Moyens de paiement** : enregistrez votre numéro Mobile Money pour aller plus vite.

La mention « Versement : En rétention » concerne la part du praticien : elle lui est reversée
après le délai de garantie (2 jours par défaut) ; elle n'appelle aucune action de votre part.

## 12. Messages

![Messagerie](captures/bureau/patient-08b-conversation.png)

Une conversation par rendez-vous, à gauche ; les messages arrivent en temps réel, sans recharger
la page. Écrivez dans le champ du bas (**Entrée** pour envoyer, **Maj+Entrée** pour une nouvelle
ligne) ; le trombone joint une image ou un PDF (5 Mo au maximum). Le badge rouge compte les
messages non lus ; la recherche filtre par nom de praticien.

En haut du module, trois compteurs portent sur les conversations chargées dans la liste :

| Compteur | Signification |
|---|---|
| Conversations | nombre de conversations |
| Non lus | nombre total de messages non lus |
| Avec non lus | nombre de conversations contenant au moins un message non lu |

## 13. Notifications

![Notifications](captures/bureau/patient-09-notifications.png)

Toutes les alertes : acceptation, paiement, arrivée du praticien, compte rendu, message, réponse du
support… Un clic ouvre directement l'écran concerné. **Tout marquer comme lu** et le filtre en
haut de la liste aident au tri.

**Préférences de notification** : choisissez les canaux (e-mail, SMS, WhatsApp, push). **Activer les
notifications push** autorise ce navigateur ou ce téléphone à recevoir des alertes même
application fermée ; un bouton d'envoi de test permet de vérifier la réception. Sur iPhone,
installez d'abord DomiCares sur l'écran d'accueil (voir [§ 16](#16-sur-téléphone)). Les
notifications push restent génériques : aucune donnée médicale n'y figure.

## 14. Avis

![Mes évaluations](captures/bureau/patient-10-avis.png)

Après une consultation terminée, notez le praticien de 1 à 5 étoiles et ajoutez un commentaire
(un avis par rendez-vous). Ce module récapitule vos avis : nombre, note moyenne et répartition.

## 15. Support

![Support](captures/bureau/patient-11-support.png)

- **Nouveau ticket** : sujet, description, priorité. La réponse de l'équipe arrive en notification
  et sur le ticket (statuts Ouvert, En cours, Résolu). **Fermer le ticket** quand le problème est
  réglé.
- **Conformité & données** : conditions générales, politique de confidentialité et **Exporter mes
  données (RGPD)**, qui télécharge l'ensemble de vos informations.

Pour une question sans compte, utilisez le [formulaire de contact](01-PREMIERS-PAS.md#5-contact).

## 16. Sur téléphone

Sur mobile, les cartes de modules s'empilent et le menu de l'en-tête (☰) regroupe la navigation
et la déconnexion. Les écrans gardent les mêmes fonctions :

| Rendez-vous | Messages | Dossier médical |
|---|---|---|
| ![Rendez-vous sur téléphone](captures/mobile/patient-01-rendez-vous.png) | ![Messages sur téléphone](captures/mobile/patient-08b-conversation.png) | ![Dossier médical sur téléphone](captures/mobile/patient-06-dossier-medical.png) |

Les autres modules sur téléphone :

| Tableau de bord | Demander un rendez-vous | Paiement sécurisé |
|---|---|---|
| ![Tableau de bord sur téléphone](captures/mobile/patient-00-accueil.png) | ![Demander un rendez-vous sur téléphone](captures/mobile/patient-01b-nouveau-rendez-vous.png) | ![Paiement sécurisé sur téléphone](captures/mobile/patient-01c-paiement.png) |

| Séances de groupe | Évaluation santé | Rapports |
|---|---|---|
| ![Séances de groupe sur téléphone](captures/mobile/patient-02-seances.png) | ![Évaluation santé sur téléphone](captures/mobile/patient-03-triage.png) | ![Rapports sur téléphone](captures/mobile/patient-04-rapports.png) |

| Mon profil | Paiements | Liste des conversations |
|---|---|---|
| ![Mon profil sur téléphone](captures/mobile/patient-05-profil.png) | ![Paiements sur téléphone](captures/mobile/patient-07-paiements.png) | ![Liste des conversations sur téléphone](captures/mobile/patient-08-messages.png) |

| Notifications | Avis | Support |
|---|---|---|
| ![Notifications sur téléphone](captures/mobile/patient-09-notifications.png) | ![Avis sur téléphone](captures/mobile/patient-10-avis.png) | ![Support sur téléphone](captures/mobile/patient-11-support.png) |

Pour installer DomiCares comme une application : sur iPhone ou iPad, **Partager → Sur l'écran
d'accueil** (le bandeau du bas de l'écran le rappelle) ; sur Android, menu du navigateur →
**Installer l'application**. Les données médicales et les paiements ne sont jamais conservés hors
ligne : une connexion internet reste nécessaire.
