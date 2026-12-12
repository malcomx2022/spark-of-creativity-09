import { ForbiddenException } from '@nestjs/common';
import type { Transaction } from 'kysely';
import type { DB } from '../database/types';

export const PHOTO_LOCKED_MESSAGE = 'Photo verrouillée : elle a été validée avec votre dossier KYC. Contactez le support pour la modifier.';

/**
 * Document 15 §101 : après validation du KYC, la photo de la fiche praticien/coach
 * (`practitioners.image`, recopiée depuis `profiles.avatar_url`) est celle que l'équipe a contrôlée.
 * L'interface la verrouillait déjà ; l'API refuse désormais tout changement. Renvoyer la même
 * valeur reste accepté (formulaire qui renvoie l'état courant).
 */
export async function assertPhotoUnlocked(trx: Transaction<DB>, userId: string, nextImage: string | null): Promise<void> {
  const p = await trx.selectFrom('practitioners').select(['kyc_status', 'image']).where('user_id', '=', userId).executeTakeFirst();
  if (!p || p.kyc_status !== 'approved') return;
  if ((p.image ?? null) === (nextImage ?? null)) return;
  throw new ForbiddenException(PHOTO_LOCKED_MESSAGE);
}
