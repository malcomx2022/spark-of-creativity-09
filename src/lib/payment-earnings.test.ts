import { expect, it } from 'vitest';
import { withoutRefunds } from './payment-earnings';

// Document 15 §91 : la part remboursée d'un paiement est retirée des revenus du praticien.
it('retire la part remboursée du brut, de la commission et du net', () => {
  expect(withoutRefunds({ amount: 20000, commission_amount: 3000, net_amount: 17000, refunded_amount: 5000, net_refunded: 4250 }))
    .toMatchObject({ amount: 15000, commission_amount: 2250, net_amount: 12750 });
});

it('laisse inchangé un paiement sans remboursement', () => {
  const p = { amount: 10000, commission_amount: 1500, net_amount: 8500, refunded_amount: 0, net_refunded: 0 };
  expect(withoutRefunds(p)).toBe(p);
  const legacy = { amount: 10000, commission_amount: null, net_amount: null };
  expect(withoutRefunds(legacy)).toBe(legacy);
});
