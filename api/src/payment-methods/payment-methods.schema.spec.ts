import { savePaymentMethodSchema } from './payment-methods.service';

// Document 15 §67 : un moyen de paiement enregistré suit la règle des paiements Mobile Money (`payments.dto.ts`).
// Avant, toute chaîne de 8 à 20 caractères passait : « 0166000001 » était enregistré « +0166000001 ».
describe('savePaymentMethodSchema : numéro Mobile Money béninois', () => {
  const parse = (phoneNumber: string) => savePaymentMethodSchema.safeParse({ provider: 'mtn', phoneNumber });

  it.each(['+2290166000001', '+229 01 66 00 00 01', '+22961234567', '+229 61 23 45 67'])('accepte %s', (phone) => {
    expect(parse(phone).success).toBe(true);
  });

  it.each(['0166000001', '0123456789', '+22912345', '+33612345678', '+229010166000001'])('refuse %s avec le message des paiements', (phone) => {
    const result = parse(phone);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toEqual(['Le numéro doit être au format béninois : +229XXXXXXXX ou +22901XXXXXXXX']);
  });
});
