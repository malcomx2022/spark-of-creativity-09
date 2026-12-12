/**
 * Document 15 §97 : statuts d'un paiement encaissé pour un rendez-vous. Ce sont ceux que l'API refuse de
 * repayer (409 `ALREADY_PAID`) : un paiement remboursé en partie reste encaissé (`partially_refunded`).
 */
export const SETTLED_PAYMENT_STATUSES = ['authorized', 'paid', 'partially_refunded'] as const;

/** Filtre `status` de `GET /payments` pour ne lire que les paiements encaissés. */
export const SETTLED_PAYMENT_STATUS_QUERY = SETTLED_PAYMENT_STATUSES.join(',');

interface PaymentLike {
  appointment_id: string;
  status: string;
  payout_status?: string | null;
}

/** Vrai si le rendez-vous a déjà un paiement encaissé (ou dont les fonds sont prêts ou versés). */
export function hasSettledPayment(payments: readonly PaymentLike[] | undefined, appointmentId: string): boolean {
  return !!payments?.some((p) =>
    p.appointment_id === appointmentId &&
    ((SETTLED_PAYMENT_STATUSES as readonly string[]).includes(p.status) || p.payout_status === 'paid' || p.payout_status === 'ready'),
  );
}
