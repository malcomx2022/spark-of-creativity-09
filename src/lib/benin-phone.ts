/**
 * Plan de numérotation béninois (ARCEP Bénin) : depuis le 30 novembre 2024, tous les numéros
 * comptent 10 chiffres ; l'ancien numéro à 8 chiffres est précédé de « 01 »
 * (+229 97 00 00 00 → +229 01 97 00 00 00).
 *
 * S'applique aux numéros des comptes et contacts (inscription, connexion OTP, contacts d'urgence,
 * numéro de reversement). Les widgets de paiement FedaPay gardent `lib/fedapay-phone.ts`
 * (8 ou 10 chiffres, numéros de test sandbox à 8 chiffres).
 * L'API convertit de la même façon (`api/src/auth/phone.util.ts`, `normalizeAccountPhone`) et
 * retrouve les comptes enregistrés à 8 chiffres (`phoneLookupVariants`).
 */
export const BENIN_PHONE_PATTERN = /^\+22901\d{8}$/;

/** Nombre de chiffres saisis après +229. */
export const BENIN_PHONE_LENGTH = 10;

/** Indication affichée dans les champs (la saisie ne garde que les chiffres). */
export const BENIN_PHONE_PLACEHOLDER = '01 XX XX XX XX';

export const BENIN_PHONE_ERROR =
  'Le numéro doit compter 10 chiffres et commencer par 01 (ex. +229 01 97 00 00 00)';

/**
 * Convertit un numéro béninois enregistré à 8 chiffres au format à 10 chiffres ; sinon inchangé.
 * Une saisie locale enregistrée sans indicatif (« 0197000000 », ou « +0197000000 » avant le
 * document 15 §53) reçoit aussi l'indicatif +229.
 */
export function toBeninTenDigits(value: string | null | undefined): string {
  if (!value) return '';
  const compact = value.replace(/[\s.-]/g, '');
  const legacy = /^\+229(\d{8})$/.exec(compact) ?? /^\+?(?:01)?(\d{8})$/.exec(compact);
  return legacy ? `+22901${legacy[1]}` : value;
}

export function isValidBeninPhone(value: string): boolean {
  return BENIN_PHONE_PATTERN.test(value);
}
