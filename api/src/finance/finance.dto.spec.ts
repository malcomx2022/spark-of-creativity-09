import { adminPaymentsQuerySchema, payoutsQuerySchema } from './finance.dto';

// Document 15 §94 : filtre de statuts multiple et recherche de l'écran des remboursements.
describe('adminPaymentsQuerySchema', () => {
  it('accepte plusieurs statuts connus et une recherche', () => {
    expect(adminPaymentsQuerySchema.parse({ status: 'paid,partially_refunded', search: '  Awa  ' })).toMatchObject({
      status: ['paid', 'partially_refunded'], search: 'Awa', page: 0, limit: 20,
    });
  });

  it('refuse un statut inconnu et une recherche trop courte', () => {
    expect(adminPaymentsQuerySchema.safeParse({ status: 'cancelled' }).success).toBe(false);
    expect(adminPaymentsQuerySchema.safeParse({ status: 'paid,' }).success).toBe(false);
    expect(adminPaymentsQuerySchema.safeParse({ search: ' a ' }).success).toBe(false);
  });
});

// Document 15 §95 : reversements en cours (planifiés ou envoyés) filtrés par l'API.
describe('payoutsQuerySchema', () => {
  it('accepte plusieurs statuts de reversement connus', () => {
    expect(payoutsQuerySchema.parse({ status: 'planned,sent', limit: '25' })).toMatchObject({ status: ['planned', 'sent'], limit: 25, page: 0 });
  });

  it('refuse un statut inconnu', () => {
    expect(payoutsQuerySchema.safeParse({ status: 'processing' }).success).toBe(false);
    expect(payoutsQuerySchema.safeParse({ status: 'planned,queued' }).success).toBe(false);
  });
});
