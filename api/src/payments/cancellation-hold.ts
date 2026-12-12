import { sql, type Transaction } from 'kysely';
import type { DB } from '../database/types';

/**
 * Document 15 §100 : un rendez-vous payé puis annulé attend une décision de remboursement de la finance.
 * Tant que son paiement est encore `paid` (aucun remboursement enregistré), les fonds restent retenus :
 * `funds.release` ne les libère pas et ils ne partent pas au reversement du praticien. Un remboursement
 * enregistré (total ou partiel) passe le paiement en `refunded` ou `partially_refunded` et lève ce blocage :
 * le restant d'un remboursement partiel suit alors le parcours habituel.
 */

/** Condition SQL : le paiement (alias) est encaissé, non remboursé, sur un rendez-vous annulé. */
export const paymentAwaitingCancellationRefund = (alias = 'payments') =>
  sql<boolean>`(${sql.ref(`${alias}.status`)} = 'paid' and exists (select 1 from public.appointments a where a.id = ${sql.ref(`${alias}.appointment_id`)} and a.status = 'cancelled'))`;

/**
 * À l'annulation : remet en retenue les fonds déjà disponibles (`ready`) des paiements encaissés du rendez-vous,
 * sauf ceux qu'un reversement en cours ou terminé a réservés (l'argent parti ne se reprend pas ici). Renvoie les
 * paiements remis en retenue et ceux déjà engagés dans un reversement ; le solde du praticien est à recalculer.
 */
export async function holdFundsForCancellation(trx: Transaction<DB>, appointmentId: string, cancelledBy: string): Promise<{ held: string[]; engaged: string[] }> {
  const reserved = sql<boolean>`exists (select 1 from public.payout_payments pp join public.practitioner_payouts po on po.id = pp.payout_id
      where pp.payment_id = payments.id and po.status in ('planned', 'sent', 'completed'))`;
  const rows = await trx
    .updateTable('payments')
    .set({ payout_status: 'held', updated_at: new Date() })
    .where('appointment_id', '=', appointmentId)
    .where('status', '=', 'paid')
    .where('payout_status', '=', 'ready')
    .where(({ not }) => not(reserved))
    .returning(['id', 'amount', 'net_amount'])
    .execute();
  for (const p of rows) {
    await trx.insertInto('payment_events').values({ payment_id: p.id, event_type: 'funds_held_cancellation', event_data: JSON.stringify({ old_status: 'ready', new_status: 'held', amount: p.net_amount ?? p.amount, cancelled_by: cancelledBy, held_at: new Date().toISOString() }) }).execute();
  }
  const engaged = await trx.selectFrom('payments').select('id').where('appointment_id', '=', appointmentId).where('status', '=', 'paid').where(reserved).execute();
  return { held: rows.map((r) => r.id), engaged: engaged.map((r) => r.id) };
}
