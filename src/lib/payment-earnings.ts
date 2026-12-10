/**
 * Revenus d'un praticien ou d'un coach (document 15 §91).
 *
 * Un paiement remboursé en partie (`partially_refunded`) reste dû au praticien pour sa part non remboursée :
 * le solde de l'API (BalancesService) le compte. Les onglets de revenus ne demandaient que `paid` et l'omettaient.
 */
export const EARNED_PAYMENT_STATUSES = 'paid,partially_refunded';

type EarnedPayment = {
  amount: number;
  commission_amount: number | null;
  net_amount: number | null;
  /** Total des remboursements confirmés (GET /payments). */
  refunded_amount?: number | null;
  /** Part nette reprise au praticien, calculée par l'API comme pour le solde. */
  net_refunded?: number | null;
};

/** Montants après déduction des remboursements confirmés (commission reprise au prorata). */
export function withoutRefunds<T extends EarnedPayment>(payment: T): T {
  const refunded = payment.refunded_amount ?? 0;
  if (refunded <= 0 || !payment.amount) return payment;
  const commission = payment.commission_amount ?? 0;
  return {
    ...payment,
    amount: payment.amount - refunded,
    commission_amount: commission - Math.round((commission * refunded) / payment.amount),
    net_amount: (payment.net_amount ?? 0) - (payment.net_refunded ?? 0),
  };
}
