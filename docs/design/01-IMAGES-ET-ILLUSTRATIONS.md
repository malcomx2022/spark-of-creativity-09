# Images et illustrations : état des écrans et proposition (21 décembre 2026)

Objectif : rendre DomiCares plus vivant avec des images d'arrière-plan et des visuels placés à des
endroits précis, **sans changer les parcours, les routes ni les composants métier**, en respectant la
charte graphique et en évitant le rendu « image IA » (lumière orange, flou décoratif, peau lisse,
étalonnage cinéma). Le premier contrôle se fera en **préproduction**. Ce document ne vaut pas mise
en production.

## 1. Charte graphique de référence

Source : `src/index.css`, `tailwind.config.ts`, `src/assets/logo-full.png`.

| Rôle | Jeton | Valeur indicative | Usage dans les visuels |
|---|---|---|---|
| Bleu médical | `--primary` `200 98% 34%` | `#0172AB` | traits principaux, en-têtes de calendrier |
| Bleu profond | `--primary-deep` `205 92% 24%` | `#054A75` | accents sombres (poignées, loupe) |
| Bleu du logo | — | `#3A82C4` | traits secondaires (maison, dossiers) |
| Bleu pâle | `--primary-glow` à faible opacité | `#E3F1FA` / `#EEF7FC` | fonds, disques d'appui |
| Vert du logo | — | `#66D995` | point d'attention positif (porte, coche, repère) |
| Menthe | `--secondary` | `#BDEFD8` / `#E4F7EE` | remplissages doux |
| Vert profond | `--secondary-deep` `156 73% 26%` | `#12724F` | contours des éléments verts |
| Jaune | `--warning` à 55 % | `#F7C843` | soleil ou étincelle, très ponctuel |

Motif signature : **cercles décentrés emboîtés** du logo (grand anneau bleu, anneau vert, disque
blanc). Il sert de fond décoratif (`motif-cercles*.svg`) et de disque d'appui sous chaque illustration.

## 2. Direction artistique « pas trop IA »

1. **Deux familles seulement**, pour un rendu cohérent :
   - *Illustrations vectorielles* (SVG écrits à la main, palette exacte, trait arrondi de 3 px) pour
     les fonds, états vides, succès, attente, 404 et hors ligne.
   - *Scènes éditoriales* (illustration plate, aplats, peu de dégradés) pour les grands emplacements :
     accueil, connexion, services, contact.
2. Contexte réel des utilisateurs : intérieurs béninois simples, tissus wax, rue sablonneuse de
   Cotonou, plage de Fidjrossè ; personnes d'âges variés, gestes de soin plausibles, pas de pose.
3. Interdits : halo ou lumière orange, bulles de flou, reflets, néons, effets 3D brillants,
   hologrammes, texte incrusté ou faux logos, plaie ou sang visible, écran de téléphone lisible.
4. La photo actuelle `src/assets/hero-medical.jpg` (halo orange, flou marqué) est celle qui « fait
   le plus IA » : il est proposé de la remplacer par `accueil-soin-domicile`.
5. Toute scène générée est relue à 100 % (mains, doigts, objets médicaux, brassard, gants) avant
   intégration. Une scène qui présente un défaut est régénérée, pas retouchée au hasard.

## 3. État des écrans et emplacements proposés

Captures de référence : `docs/guides-utilisateurs/captures/bureau/` et `mobile/`.
Priorité **P1** = premier lot pour la préproduction ; **P2** = second lot ; **P3** = facultatif.

### 3.1 Pages publiques

| Écran (fichier) | Constat actuel | Emplacement proposé | Visuel | Prio |
|---|---|---|---|---|
| Accueil, hero (`pages/Index.tsx` l. 193) | Photo à halo orange, aspect IA | Image du hero à droite, coins arrondis existants | `visuels/accueil-soin-domicile.webp` | P1 |
| Accueil, « Choisissez votre profil » (l. 291) | Deux cartes à icône seule | Fond de section en `motif-cercles.svg` (opacité pleine, déjà très clair) | SVG | P2 |
| Accueil, bandeau final `gradient-hero` (l. 502) | Dégradé uni | Superposer `motif-cercles-sombre.svg` (blanc 6–8 %) | SVG | P2 |
| Services (`pages/Services.tsx`) | 6 cartes texte + icône, page longue et uniforme | Bandeau de 3 scènes légendées (soins infirmiers, kinésithérapie, coaching sportif) entre l'introduction et les cartes. Les cartes restent intactes : des images sur 3 cartes sur 6 auraient déséquilibré la grille, et le coaching n'a pas de carte propre | `service-soins-infirmiers`, `service-kinesitherapie`, `service-coach-plage` | P1 |
| Triage (`pages/Triage.tsx`) | Formulaire seul | Aucun visuel dans le formulaire (contexte d'urgence) ; motif de fond seulement | SVG | P3 |
| Recherche praticiens / coachs | Carte « non disponible » vide si Mapbox absent ; aucun résultat sans visuel | État « aucun résultat » et carte indisponible | `vide-recherche.svg` | P2 |
| Inscription, choix du profil (`SignupPage.tsx`) | Fond dégradé, deux cartes | Fond `motif-cercles.svg` | SVG | P1 |
| Connexion patient (`PatientLogin.tsx`) | Carte centrée sur fond vide (bureau) | Panneau visuel à gauche à partir de `lg` (≥ 1024 px), masqué en mobile | `connexion-patient.webp` | P1 |
| Connexion praticien / coach (`PractitionerLogin.tsx`) | Idem | Panneau visuel à gauche à partir de `lg` | `connexion-praticien.webp` | P1 |
| Connexion OTP, mot de passe oublié, réinitialisation, vérification | Carte centrée | Fond `motif-cercles.svg` uniquement | SVG | P2 |
| Inscription terminée (`RegistrationSuccess.tsx`), e-mail confirmé | Texte et icône | Illustration au-dessus du titre | `succes-inscription.svg` | P1 |
| Contact (`Contact.tsx`) | Trois cartes et formulaire | Bandeau visuel au-dessus de « Envoyez-nous un message » ou à côté des horaires | `contact-support.webp` | P2 |
| 404 (`NotFound.tsx`) | Dégradé et texte | Illustration centrale | `page-introuvable.svg` | P1 |
| Hors ligne (`public/offline.html`) | Page minimale | Illustration **intégrée en ligne** dans le HTML (aucun nouveau fichier en cache) | `hors-ligne.svg` | P2 |
| Conditions, confidentialité | Texte long | Aucun visuel (lisibilité) | — | — |

### 3.2 Espaces connectés (patient, praticien, coach)

Règle : **aucune photo dans les espaces connectés** ; seulement des illustrations légères dans les
états vides, pour ne pas alourdir les tableaux de bord ni concurrencer les informations médicales et
financières.

| État vide (composant) | Visuel | Prio |
|---|---|---|
| Aucun rendez-vous (`dashboard/tabs/AppointmentsTab.tsx`, `coach/tabs/AppointmentsTab.tsx`) | `vide-rendez-vous.svg` | P1 |
| Aucun message (`messaging/ConversationsList.tsx`) | `vide-messages.svg` | P1 |
| Aucune notification (`dashboard/NotificationsSection.tsx`) | `vide-notifications.svg` | P2 |
| Aucun rapport, note de soin, document (`PatientConsultationReportsSection`, `PatientCareNotesSection`, `practitioner/DocumentsSection`, `ConsultationReportSection`) | `vide-documents.svg` | P2 |
| Aucun paiement, aucun versement (`PaymentsSection`, `PayoutsSection`, `CoachPayoutsSection`) | `vide-paiements.svg` | P2 |
| Aucune séance de groupe (`PatientGroupSessionsSection`, `coach/tabs/SessionsTab`) | `vide-seances.svg` | P2 |
| Praticien en attente de vérification KYC (capture `praticien-00b-attente-kyc`) | `verification-kyc.svg` | P1 |

### 3.3 Administration

Aucun visuel proposé : l'espace admin est un outil de travail dense. Au plus, `vide-recherche.svg`
pour les listes vides (P3).

## 4. Inventaire des fichiers produits

Illustrations vectorielles (`src/assets/illustrations/`, écrites à la main, aucune IA) :

| Fichier | viewBox | Usage |
|---|---|---|
| `motif-cercles.svg` | 1440×900 (`slice`) | fond clair des pages publiques et d'authentification |
| `motif-cercles-sombre.svg` | 1440×900 (`slice`) | surimpression des bandeaux `gradient-hero` / `gradient-primary` |
| `vide-rendez-vous.svg`, `vide-messages.svg`, `vide-notifications.svg`, `vide-documents.svg`, `vide-recherche.svg`, `vide-paiements.svg`, `vide-seances.svg` | 240×180 | états vides |
| `succes-inscription.svg`, `verification-kyc.svg`, `hors-ligne.svg` | 240×180 | succès, attente KYC, hors ligne |
| `page-introuvable.svg` | 320×220 | page 404 |

Scènes éditoriales (`src/assets/visuels/`, générées, voir `SOURCES.md`) :

| Fichier | Format | Emplacement |
|---|---|---|
| `accueil-soin-domicile.webp` | 3:2 | hero de l'accueil |
| `connexion-patient.webp` | 3:4 | panneau de connexion patient |
| `connexion-praticien.webp` | 3:4 | panneau de connexion praticien / coach |
| `service-soins-infirmiers.webp` | 4:3 | carte « Soins infirmiers » |
| `service-kinesitherapie.webp` | 4:3 | carte « Kinésithérapie à domicile » |
| `service-coach-plage.webp` | 4:3 | coaching sportif (services, recherche de coachs) |
| `contact-support.webp` | 4:3 | page Contact |

## 5. Règles d'intégration (à respecter au moment du code)

- **Accessibilité** : visuels décoratifs avec `alt=""` et `aria-hidden` ; le texte reste porteur du
  sens. Aucun texte posé sur une scène ; sur `motif-cercles.svg`, contraste AA vérifié (teintes
  ≤ 8 % de saturation visible). Les illustrations d'état vide ne remplacent pas le libellé existant.
- **Responsive** : panneaux de connexion masqués sous `lg` ; illustrations d'état vide à
  `w-32 sm:w-40` max ; vérifier 320 / 390 / 768 / 1280 px comme le demande `src/CLAUDE.md`.
- **Poids** : WebP ≤ 150 Ko par scène (largeur 1280 px max), `loading="lazy"` et `decoding="async"`
  sauf le hero (chargé normalement), `width`/`height` renseignés pour éviter les sauts de mise en page.
  SVG < 3 Ko chacun.
- **PWA** : les images passent par l'import Vite (fichiers hachés) ; ne pas les ajouter à la liste
  blanche de `public/sw.js`. `offline.html` reçoit le SVG en ligne, sans requête supplémentaire.
- **Thème sombre** : les SVG d'état vide gardent un disque d'appui clair ; si le thème sombre est
  activé sur un écran concerné, appliquer `dark:opacity-80` plutôt que dupliquer les fichiers.
- **Animations** : aucune animation nouvelle ; `animate-float` existant reste soumis à
  `prefers-reduced-motion`.
- Pas de nouvelle dépendance : `<img>` et `background-image` suffisent.

Aperçu des emplacements du lot P1 (maquette statique, pas une capture de l'application) :
`apercu-lot-p1.jpg`.

## 6. Plan de validation en préproduction

1. Lot P1 sur une branche dédiée : hero, connexion patient/praticien, services (3 vignettes),
   inscription (fond + succès), 404, états vides rendez-vous / messages, attente KYC.
2. Contrôles : `npx tsc --noEmit -p tsconfig.app.json`, `npm test`, `npm run lint`, `npm run build`,
   `npm run test:browser` ; captures `npm run guides:captures` avant / après.
3. Recette visuelle en préproduction par l'équipe (bureau + iPhone réel) : cohérence avec la charte,
   absence d'aspect « IA », lisibilité, temps de chargement en 4G.
4. Retours consignés ici (§7), puis lot P2.

## 7. Suivi

| Date | Étape | Résultat |
|---|---|---|
| 21/12/2026 | Audit des écrans, 13 illustrations SVG, 7 scènes éditoriales générées (hero régénéré après relecture), maquette `apercu-lot-p1.jpg` | Livré dans le dépôt, **non intégré au code** ; intégration du lot P1 puis validation préprod à faire |
| 21/12/2026 | Intégration du lot P1 : hero (`Index.tsx`), panneaux de connexion patient et praticien/coach (≥ 1024 px), bandeau de scènes (`Services.tsx`), fond de l'inscription (`SignupPage.tsx`), succès (`RegistrationSuccess.tsx`), 404 (`NotFound.tsx`), états vides rendez-vous patient/coach et conversations, attente KYC (`PractitionerDashboard.tsx`). Composants `Illustration`, `AuthIllustrationPanel`, `BackgroundMotif` (`src/components/Illustration.tsx`) | `npx tsc --noEmit -p tsconfig.app.json` OK ; `npm run lint` 0 erreur, 0 avertissement ; `npm test` 449/449 ; `npm run build` OK (WebP 46–100 Ko, SVG intégrés) ; `npx playwright test --project chromium` 42/42 ; captures 390 et 1280 px sans débordement horizontal. WebKit non lancé localement (CI). **Recette visuelle en préproduction à faire** (§6, étape 3) |
| 21/12/2026 | Intégration du lot P2 : accueil (fond de « Choisissez votre profil », cercles sur le bandeau final), fond des pages `/login`, `/login-email`, mot de passe oublié, réinitialisation, vérification OTP ; Contact (scène sous les horaires, ≥ 1024 px) ; recherche praticiens (aucun résultat, carte indisponible) et coachs (aucune séance, aucun coach) ; états vides notifications, rapports, notes de soin, documents, paiements, versements (praticien et coach), séances de groupe ; `public/offline.html` (SVG intégré, aucun fichier ajouté au cache). États d'erreur et graphiques vides laissés avec leur icône | `npx tsc` OK ; `npm run lint` 0 avertissement ; `npm test` 449/449 ; `npm run build` OK ; `npx playwright test --project chromium` 42/42 ; captures 390/1280 px des pages publiques sans débordement. États vides des tableaux de bord vérifiés par les tests seulement (compte connecté requis). **Recette visuelle en préproduction à faire** |
| 21/12/2026 | Intégration du lot P3 : motif de fond du triage (`Triage.tsx`, aucun visuel dans le formulaire) ; `vide-recherche.svg` réduit (`w-20 sm:w-24`) dans 21 listes vides de l'administration (`components/admin/*`, blocs « Aucun… » hors tableaux, chargements et erreurs exclus). Correctif : `Illustration` passe en `display: block`, sinon le texte voisin se plaçait à côté de l'image dans les blocs sans paragraphe (versements coach, lot P2) | `npx tsc` OK ; `npm run lint` 0 avertissement ; `npm test` 449/449 ; `npm run build` OK ; `npx playwright test --project chromium` 42/42 ; capture du triage 390/1280 px sans débordement. Listes vides de l'admin vérifiées par les tests seulement (compte admin requis). Hors périmètre, constaté : le titre du triage passe sous l'en-tête fixe (défaut antérieur, visible sur `captures/bureau/public-03-triage.png`) |
| 21/12/2026 | Correctif du triage : le titre passait sous l'en-tête fixe (`main` en `py-8`). `Triage.tsx` réserve désormais la hauteur de l'en-tête. À la fusion avec `main`, la version de la PR #266 (`pt-20 sm:pt-24`, alignée sur `Services`) est retenue à la place du `pt-24` de cette branche | `npx tsc` OK ; `npm run lint` 0 avertissement ; `npm test` 449/449 ; `npm run build` OK ; mesure Playwright Chromium à 320/390/1280 px : bas de l'en-tête 69 px, haut du titre 96 px, aucun débordement horizontal |
| 21/12/2026 | Correctif de la pastille de connexion patient, presque blanche : les classes `from-patient`, `to-patient-light`, `text-patient` et `border-patient/…` (`PatientLogin.tsx`, `LoginPage.tsx`) visaient une couleur `patient` absente du thème, donc sans règle générée (dégradé transparent sous l'icône blanche). `tailwind.config.ts` déclare `patient` comme alias de `--primary` / `--primary-light`, la teinte déjà utilisée par le bouton `variant="patient"` | `npx tsc` OK ; `npm run lint` 0 avertissement ; `npm test` 449/449 ; `npm run build` OK ; Playwright Chromium `/patient-login` à 390/1280 px : dégradé rgb(2,115,172) → rgb(5,121,179), liens en rgb(2,115,172), aucun débordement horizontal |
