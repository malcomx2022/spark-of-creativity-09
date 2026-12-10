import { listPaymentsQuerySchema } from './payments.dto';

// Document 15 §91 : revenus d'un praticien = paiements `paid` et `partially_refunded` (statut auparavant refusé).
describe('listPaymentsQuerySchema.status', () => {
  it('accepte un ou plusieurs statuts, dont partially_refunded', () => {
    expect(listPaymentsQuerySchema.parse({ status: 'paid' }).status).toEqual(['paid']);
    expect(listPaymentsQuerySchema.parse({ status: 'paid,partially_refunded' }).status).toEqual(['paid', 'partially_refunded']);
    expect(listPaymentsQuerySchema.parse({}).status).toBeUndefined();
  });

  it('refuse un statut inconnu ou une liste mal formée', () => {
    expect(listPaymentsQuerySchema.safeParse({ status: 'paid,bogus' }).success).toBe(false);
    expect(listPaymentsQuerySchema.safeParse({ status: 'paid,' }).success).toBe(false);
  });
});
