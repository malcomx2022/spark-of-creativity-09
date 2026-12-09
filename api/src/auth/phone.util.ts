/**
 * Plan de numérotation béninois (ARCEP Bénin) : depuis le 30 novembre 2024, les numéros comptent
 * 10 chiffres ; l'ancien numéro à 8 chiffres est précédé de « 01 » (+229 97 00 00 00 → +229 01 97 00 00 00).
 */
const BENIN_LEGACY = /^\+229(\d{8})$/;
const BENIN_TEN_DIGITS = /^\+22901(\d{8})$/;

/**
 * Normalise au format E.164 sans changer les chiffres (paiements FedaPay : les deux formats
 * béninois restent acceptés, voir `payments.dto.ts`).
 */
export function normalizePhoneNumber(phone: string): string {
  let normalized = phone.replace(/[^\d+]/g, '');
  if (!normalized.startsWith('+')) normalized = '+' + normalized;
  return normalized;
}

/**
 * Numéro d'un compte (inscription, connexion OTP, profil, SMS) : E.164, et un numéro béninois à
 * 8 chiffres est converti au format à 10 chiffres, seul joignable depuis la migration.
 */
export function normalizeAccountPhone(phone: string): string {
  // Saisie locale béninoise, sans indicatif (« 01 97 00 00 00 » ou l'ancien « 97 00 00 00 ») :
  // sans ce cas, le « + » ajouté produisait un numéro invalide (+0197000000, document 15 §53).
  const local = /^(?:01)?(\d{8})$/.exec(phone.trim().startsWith('+') ? '' : phone.replace(/[\s.()-]/g, ''));
  if (local) return `+22901${local[1]}`;
  const normalized = normalizePhoneNumber(phone);
  const legacy = BENIN_LEGACY.exec(normalized);
  return legacy ? `+22901${legacy[1]}` : normalized;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{1,14}$/.test(phone);
}

/**
 * Formes sous lesquelles un numéro normalisé peut être enregistré : les comptes créés avant la
 * migration conservent leur numéro béninois à 8 chiffres. Sert à la recherche du compte (connexion
 * OTP) et aux contrôles d'unicité, sans migration des données enregistrées.
 */
export function phoneLookupVariants(normalizedPhone: string): string[] {
  const ten = BENIN_TEN_DIGITS.exec(normalizedPhone);
  return ten ? [normalizedPhone, `+229${ten[1]}`] : [normalizedPhone];
}
