/**
 * Tarifs individuels d'un coach (`PractitionerRatesSection`).
 * Bornes et message identiques à l'API (`api/src/practitioners/practitioners.dto.ts`) : un tarif est payé
 * tel quel par Mobile Money, dans les limites du paiement d'un rendez-vous.
 */
export const MIN_RATE_PRICE = 1_000;
export const MAX_RATE_PRICE = 1_000_000;
export const RATE_PRICE_ERROR = 'Prix invalide (doit être un nombre entier entre 1 000 et 1 000 000 XOF)';

/** Type de tarif appliqué par l'API aux rendez-vous individuels réservés auprès d'un coach. */
export const COACH_INDIVIDUAL_RATE = 'coaching_individuel';

/** Message d'erreur du prix saisi, ou null s'il est valide. */
export function ratePriceError(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return RATE_PRICE_ERROR;
  const price = Number(trimmed);
  return price >= MIN_RATE_PRICE && price <= MAX_RATE_PRICE ? null : RATE_PRICE_ERROR;
}
