import { ForbiddenException } from '@nestjs/common';
import type { Transaction } from 'kysely';
import type { DB } from '../database/types';

export const PHOTO_LOCKED_MESSAGE = 'Photo verrouillée : elle a été validée avec votre dossier KYC. Contactez le support pour la modifier.';
export const QUALIFICATIONS_LOCKED_MESSAGE =
  'Information vérifiée lors de la validation de votre dossier KYC. Contactez le support pour la modifier avec un nouveau justificatif.';

/** Champs contrôlés par l'équipe lors de la validation du KYC (document 15 §101 et §102). */
export interface KycCheckedFields {
  image?: string | null;
  specialty?: string;
  licenseNumber?: string | null;
  diplomas?: string[];
  certifications?: string[];
}

const list = (value: readonly string[] | null | undefined) => (value ?? []).map((item) => item.trim()).filter(Boolean).join('\u0000');
const text = (value: string | null | undefined) => (value ?? '').trim();

/**
 * Après validation du KYC (`kyc_status = 'approved'`), l'identité et les qualifications vérifiées
 * ne changent plus sans nouvelle vérification :
 * - la photo (`practitioners.image`, recopiée depuis `profiles.avatar_url`, §101) ;
 * - la spécialité, le numéro d'agrément, les diplômes et les certifications (§102).
 * Renvoyer la valeur actuelle reste accepté (formulaire qui renvoie l'état courant). Pour changer
 * une qualification, le praticien passe par le support : un nouveau justificatif (`updateDocuments`)
 * repasse le dossier en `pending`, ce qui rouvre ces champs jusqu'à la décision suivante. L'espace
 * praticien ne propose pas ce remplacement lui-même : en `pending`, la fiche sort de la recherche.
 * Les informations d'exercice (présentation, langues, expérience déclarée, zone, disponibilité)
 * restent modifiables.
 */
export async function assertKycCheckedFieldsUnchanged(trx: Transaction<DB>, userId: string, next: KycCheckedFields): Promise<void> {
  const keys = Object.entries(next).filter(([, value]) => value !== undefined).map(([key]) => key);
  if (keys.length === 0) return;
  const p = await trx
    .selectFrom('practitioners')
    .select(['kyc_status', 'image', 'specialty', 'license_number', 'diplomas', 'certifications'])
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!p || p.kyc_status !== 'approved') return;
  if (next.image !== undefined && (p.image ?? null) !== (next.image ?? null)) throw new ForbiddenException(PHOTO_LOCKED_MESSAGE);
  const changed =
    (next.specialty !== undefined && text(next.specialty) !== text(p.specialty)) ||
    (next.licenseNumber !== undefined && text(next.licenseNumber) !== text(p.license_number)) ||
    (next.diplomas !== undefined && list(next.diplomas) !== list(p.diplomas)) ||
    (next.certifications !== undefined && list(next.certifications) !== list(p.certifications));
  if (changed) throw new ForbiddenException(QUALIFICATIONS_LOCKED_MESSAGE);
}

/** Photo seule (`PATCH /profile`, §101). */
export function assertPhotoUnlocked(trx: Transaction<DB>, userId: string, nextImage: string | null): Promise<void> {
  return assertKycCheckedFieldsUnchanged(trx, userId, { image: nextImage });
}
