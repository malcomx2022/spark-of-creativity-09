# Scènes éditoriales DomiCares

Générées le 21 décembre 2026 avec le générateur d'images de Figma (modèle `gpt-image-2.5-sunburst`,
fichier Figma « DomiCares — Visuels redesign (préprod) »), puis réduites à 1280 px de large au plus et
converties en WebP (qualité 80). Audit, emplacements et règles d'intégration :
`docs/design/01-IMAGES-ET-ILLUSTRATIONS.md`.

Le prompt demandait une photo documentaire. Le modèle a rendu une illustration éditoriale plate.
Ce style a été retenu : il est homogène sur les sept scènes, il s'accorde avec les illustrations
vectorielles de `../illustrations/` et il évite l'aspect « photo IA » (halo, flou, peau lissée).
Personnes fictives, sans ressemblance recherchée avec une personne réelle. Ni texte ni logo.

| Fichier | Taille | Scène | Relecture |
|---|---|---|---|
| `accueil-soin-domicile.webp` | 1280×853 | Infirmière prenant la tension d'une aînée, salon à Cotonou | 2ᵉ génération : la 1ʳᵉ montrait deux poires de gonflage |
| `connexion-patient.webp` | 960×1280 | Mère et enfant sur un canapé, réservation sur téléphone | Conforme |
| `connexion-praticien.webp` | 960×1280 | Infirmier en route dans une rue de Cotonou, sac de soins | Conforme |
| `service-soins-infirmiers.webp` | 1280×960 | Pansement à domicile, gants, plateau stérile | Conforme, aucune plaie visible |
| `service-kinesitherapie.webp` | 1280×960 | Rééducation du genou, kinésithérapeute à genoux | Conforme |
| `service-coach-plage.webp` | 1280×960 | Séance d'étirements en groupe, plage de Fidjrossè | Conforme |
| `contact-support.webp` | 1280×960 | Conseillère du support avec un casque | Conforme |

Pour remplacer une scène, garder le même nom de fichier, le même ratio et un poids ≤ 150 Ko, puis
mettre à jour cette table.
