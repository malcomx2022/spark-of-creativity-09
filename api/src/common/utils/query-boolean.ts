import { z } from 'zod';

/**
 * Booléen de chaîne de requête (document 15 §90) : seules « true » et « false » sont acceptées, lues littéralement.
 * `z.coerce.boolean()` lisait « false » comme vrai (toute chaîne non vide), donc `?onlineOnly=false` filtrait quand même.
 */
export const queryBoolean = () => z.enum(['true', 'false']).transform((v) => v === 'true');
