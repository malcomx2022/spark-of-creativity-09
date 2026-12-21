# Premiers pas sur DomiCares

Ce guide présente les écrans accessibles sans compte, la création d'un compte et les différents
modes de connexion. Il concerne tous les utilisateurs ; chaque espace a ensuite son propre guide.

## Sommaire

1. [Accueil et services](#1-accueil-et-services)
2. [Découvrir l'offre sans compte](#2-découvrir-loffre-sans-compte)
3. [Créer un compte](#3-créer-un-compte)
4. [Se connecter](#4-se-connecter)
5. [Contact](#5-contact)
6. [Navigation générale](#6-navigation-générale)

## 1. Accueil et services

![Page d'accueil](captures/bureau/public-01-accueil.png)

La page d'accueil (`/`) présente DomiCares : soins à domicile par des professionnels vérifiés,
paiement Mobile Money et suivi en ligne. La page **Services** (`/services`) détaille les
catégories de praticiens et le déroulement d'une prise en charge.

![Services](captures/bureau/public-02-services.png)

## 2. Découvrir l'offre sans compte

Le menu **Recherche** de l'en-tête donne accès, sans compte, à trois outils.

**Évaluation de l'urgence** (`/triage`) : un questionnaire court qui indique s'il faut une
consultation rapide, dans les 24 heures ou de routine. Il ne remplace pas un avis médical.

![Évaluation de l'urgence](captures/bureau/public-03-triage.png)

**Trouver un praticien** (`/search-practitioners`) : liste des praticiens validés autour de vous
(bouton **Ma position**), recherche par nom, spécialité ou zone, filtre par catégorie et rayon.
Chaque fiche indique la note moyenne et la disponibilité ; **Demander un rendez-vous** ouvre la
demande (connexion requise).

![Trouver un praticien](captures/bureau/public-04-recherche-praticiens.png)

> La carte des praticiens s'affiche en production. Sur les captures, prises dans un environnement
> local sans clé de cartographie, elle indique « Carte non disponible ».

**Trouver un coach** (`/search-coaches`) : coachs sportifs et leurs séances de groupe à venir,
avec inscription et paiement en ligne.

![Trouver un coach](captures/bureau/public-05-recherche-coachs.png)

## 3. Créer un compte

**S'inscrire** (en-tête) ouvre le choix du type de compte.

![Choix du type de compte](captures/bureau/public-06-inscription-choix.png)

### Patient

`/signup/patient` : nom, coordonnées, mot de passe, acceptation des conditions. Le compte est
utilisable aussitôt l'inscription confirmée.

![Inscription patient](captures/bureau/public-07-inscription-patient.png)

### Praticien ou coach sportif

`/signup/practitioner` : candidature en quatre blocs.

1. **Informations personnelles** : prénom, nom, date de naissance, sexe, adresse (recherche
   d'adresse au Bénin), téléphone (10 chiffres, commençant par 01) et e-mail professionnel.
2. **Informations professionnelles** : profession (choisir **Coach sportif** pour un compte coach),
   spécialité, numéro d'inscription à l'Ordre, années d'expérience, structure d'exercice.
3. **Documents requis** : pièce d'identité et autorisation d'exercice obligatoires pour un
   professionnel de santé ; diplôme ou certification obligatoire pour un coach. Formats PDF, JPG ou
   PNG, 5 Mo maximum par fichier.
4. **Sécurité** : mot de passe (8 caractères minimum) et acceptation de la charte des praticiens
   et des CGU, puis **Soumettre ma candidature**.

![Inscription praticien](captures/bureau/public-08-inscription-praticien.png)

L'équipe DomiCares vérifie les documents (24 à 48 heures en général). En attendant, l'espace est
accessible mais le compte ne peut pas recevoir de demandes : voir le
[guide praticien](03-GUIDE-PRATICIEN.md#1-avant-la-validation-du-dossier).

## 4. Se connecter

**Connexion** (en-tête) propose l'espace patient ou praticien, par mot de passe ou par code SMS.

| Mode | Page | Usage |
|---|---|---|
| Code SMS (OTP) | `/login` | saisir son numéro (+229, 10 chiffres), recevoir un code, le saisir |
| Mot de passe patient | `/patient-login` | e-mail et mot de passe |
| Mot de passe praticien ou coach | `/practitioner-login` | e-mail et mot de passe ; un coach arrive sur l'espace coach |
| Administration | `/admin/login` | réservé à l'équipe DomiCares |

| Code SMS | Patient | Praticien |
|---|---|---|
| ![Connexion par SMS](captures/bureau/public-09-connexion-otp.png) | ![Connexion patient](captures/bureau/public-10-connexion-patient.png) | ![Connexion praticien](captures/bureau/public-11-connexion-praticien.png) |

**Mot de passe oublié ?** (`/forgot-password`) envoie un lien de réinitialisation par e-mail.

![Mot de passe oublié](captures/bureau/public-12-mot-de-passe-oublie.png)

Après connexion, DomiCares rouvre la page demandée avant la connexion (pendant 15 minutes), par
exemple le lien d'une notification. Utilisez **Déconnexion** sur un appareil partagé : les données
du compte sont alors effacées de l'appareil.

## 5. Contact

`/contact` permet d'écrire à l'équipe sans compte. Le message n'est confirmé qu'une fois
réellement transmis ; en cas d'erreur, les champs saisis sont conservés pour réessayer. Les
titulaires d'un compte utilisent de préférence le module **Support** de leur espace, qui garde
l'historique des échanges.

![Contact](captures/bureau/public-13-contact.png)

## 6. Navigation générale

- **Urgence 112** (en-tête, toujours visible) : appel des secours. DomiCares n'est pas un service
  d'urgence vitale.
- **Mon espace** (une fois connecté) : retour au tableau de bord de son rôle.
- Sur téléphone, le bouton ☰ ouvre le menu (navigation, connexion, déconnexion).

| Accueil sur téléphone | Menu de recherche |
|---|---|
| ![Accueil sur téléphone](captures/mobile/public-01-accueil.png) | ![Trouver un praticien sur téléphone](captures/mobile/public-04-recherche-praticiens.png) |

Les autres pages publiques sur téléphone :

| Services | Évaluation de l'urgence | Trouver un coach |
|---|---|---|
| ![Services sur téléphone](captures/mobile/public-02-services.png) | ![Évaluation de l'urgence sur téléphone](captures/mobile/public-03-triage.png) | ![Trouver un coach sur téléphone](captures/mobile/public-05-recherche-coachs.png) |

| Choix du type de compte | Inscription patient | Inscription praticien |
|---|---|---|
| ![Choix du type de compte sur téléphone](captures/mobile/public-06-inscription-choix.png) | ![Inscription patient sur téléphone](captures/mobile/public-07-inscription-patient.png) | ![Inscription praticien sur téléphone](captures/mobile/public-08-inscription-praticien.png) |

| Connexion par SMS | Connexion patient | Connexion praticien |
|---|---|---|
| ![Connexion par SMS sur téléphone](captures/mobile/public-09-connexion-otp.png) | ![Connexion patient sur téléphone](captures/mobile/public-10-connexion-patient.png) | ![Connexion praticien sur téléphone](captures/mobile/public-11-connexion-praticien.png) |

| Mot de passe oublié | Contact |
|---|---|
| ![Mot de passe oublié sur téléphone](captures/mobile/public-12-mot-de-passe-oublie.png) | ![Contact sur téléphone](captures/mobile/public-13-contact.png) |
