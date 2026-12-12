import { describe, expect, it } from 'vitest';
import { hasSettledPayment, SETTLED_PAYMENT_STATUS_QUERY } from '../settled-payment';

// Document 15 §97 : un paiement remboursé en partie reste encaissé ; le rendez-vous n'est pas à repayer.
describe('hasSettledPayment', () => {
  it('compte payé, autorisé et remboursé en partie, ou des fonds prêts ou versés', () => {
    for (const status of ['paid', 'authorized', 'partially_refunded']) {
      expect(hasSettledPayment([{ appointment_id: 'a', status, payout_status: null }], 'a')).toBe(true);
    }
    expect(hasSettledPayment([{ appointment_id: 'a', status: 'refunded', payout_status: 'ready' }], 'a')).toBe(true);
  });

  it('ignore les paiements ouverts, échoués, annulés ou remboursés en totalité, et ceux d’un autre rendez-vous', () => {
    for (const status of ['initiated', 'pending', 'failed', 'canceled', 'refunded']) {
      expect(hasSettledPayment([{ appointment_id: 'a', status, payout_status: null }], 'a')).toBe(false);
    }
    expect(hasSettledPayment([{ appointment_id: 'b', status: 'paid' }], 'a')).toBe(false);
    expect(hasSettledPayment(undefined, 'a')).toBe(false);
  });

  it('le filtre envoyé à l’API reprend les mêmes statuts', () => {
    expect(SETTLED_PAYMENT_STATUS_QUERY).toBe('authorized,paid,partially_refunded');
  });
});
