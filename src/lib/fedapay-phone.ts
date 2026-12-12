/**
 * Numéros Mobile Money du Bénin acceptés par les paiements FedaPay.
 * Depuis le 30 novembre 2024, la numérotation béninoise compte 10 chiffres (préfixe 01) ;
 * les deux formats restent acceptés, comme côté API (`payments.dto.ts`, `group-sessions.dto.ts`).
 */
export const BENIN_MOBILE_MONEY_PATTERN = /^\+229(01)?\d{8}$/;

/** Longueurs locales acceptées après +229 : ancien format (8) et format à 10 chiffres (01…). */
export const BENIN_LOCAL_NUMBER_LENGTHS = [8, 10];

/**
 * Numéros de test du sandbox FedaPay. Depuis le 7 novembre 2025, le sandbox n'a plus qu'un mode Mobile Money,
 * `momo_test`, sans distinction d'opérateur : succès avec 66000001 et 64000001 uniquement, échec avec tout autre
 * numéro (documentation FedaPay « Envoi de requêtes », relue le 12/12/2026, document 15 §106). Au format à
 * 10 chiffres, 0166000001 et 0164000001 ont aussi abouti en recette (document 16, 12/11). Sans effet en live.
 */
export const FEDAPAY_SANDBOX_TEST_NUMBERS = {
  approved: ['+229 01 66 00 00 01', '+229 01 64 00 00 01'],
  declined: '+229 66 00 00 00',
} as const;

/** URL de la page de paiement FedaPay renvoyée par l'API, retenue seulement si elle est servie par FedaPay en HTTPS. */
export function fedapayPageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && (parsed.hostname === 'fedapay.com' || parsed.hostname.endsWith('.fedapay.com')) ? parsed.toString() : null;
  } catch {
    return null;
  }
}
