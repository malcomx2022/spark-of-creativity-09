/**
 * Motif `ILIKE` « contient » pour un texte saisi : `\`, `%` et `_` y sont échappés et ne valent que pour
 * eux-mêmes (document 15 §94 et §96). Sans échappement, une recherche `%` renvoyait toute la table.
 */
export const containsPattern = (term: string) => `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
