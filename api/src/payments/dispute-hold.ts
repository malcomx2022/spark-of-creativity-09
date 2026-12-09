import { sql, type Transaction } from 'kysely';
import type { DB } from '../database/types';

/**
 * Document 15 §55 : tant qu'un litige est ouvert ou en cours d'examen sur un rendez-vous, les fonds de
 * ce rendez-vous restent retenus (`held`) et la consultation n'est pas confirmée automatiquement
 * (`auto_confirm_consultations()`, db/native/130_fixes_heritage.sql). À la résolution ou à la
 * fermeture du litige, le job `funds.release` les libère comme les autres, une fois `hold_until`
 * dépassé.
 */
export const ACTIVE_DISPUTE_STATUSES = ['open', 'investigating'] as const;

export function isActiveDisputeStatus(status: string | null | undefined): boolean {
  return (ACTIVE_DISPUTE_STATUSES as readonly string[]).includes(status ?? '');
}

/** Condition SQL : le paiement `p` (alias) porte sur un rendez-vous dont un litige est actif. */
export const paymentHasActiveDispute = (alias = 'payments') =>
  sql<boolean>`exists (select 1 from public.disputes d where d.appointment_id = ${sql.ref(`${alias}.appointment_id`)} and d.status in ('open', 'investigating'))`;

export async function appointmentHasActiveDispute(trx: Transaction<DB>, appointmentId: string): Promise<boolean> {
  const row = await trx.selectFrom('disputes').select('id').where('appointment_id', '=', appointmentId).where('status', 'in', [...ACTIVE_DISPUTE_STATUSES]).executeTakeFirst();
  return !!row;
}

/**
 * Remet en retenue les fonds déjà disponibles (`ready`) d'un rendez-vous, sauf ceux qu'un reversement
 * en cours a réservés (payout_payments) : l'argent parti ou en partance ne se reprend pas ici, il relève
 * d'un remboursement. Renvoie les paiements retenus ; le solde du praticien est à recalculer.
 */
export async function holdReadyFundsForDispute(trx: Transaction<DB>, appointmentId: string, disputeId: string): Promise<string[]> {
  const rows = await trx
    .updateTable('payments')
    .set({ payout_status: 'held', updated_at: new Date() })
    .where('appointment_id', '=', appointmentId)
    .where('payout_status', '=', 'ready')
    .where(sql<boolean>`not exists (select 1 from public.payout_payments pp join public.practitioner_payouts po on po.id = pp.payout_id
      where pp.payment_id = payments.id and po.status in ('planned', 'sent', 'completed'))`)
    .returning(['id', 'amount', 'net_amount'])
    .execute();
  for (const p of rows) {
    await trx.insertInto('payment_events').values({ payment_id: p.id, event_type: 'funds_held_dispute', event_data: JSON.stringify({ old_status: 'ready', new_status: 'held', amount: p.net_amount ?? p.amount, dispute_id: disputeId, held_at: new Date().toISOString() }) }).execute();
  }
  return rows.map((r) => r.id);
}
