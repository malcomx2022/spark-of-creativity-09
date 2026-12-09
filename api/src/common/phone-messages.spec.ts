import { createPaymentSchema } from '../payments/payments.dto';
import { registerSchema } from '../group-sessions/group-sessions.dto';
import { registerPractitionerSchema } from '../practitioners/practitioners.dto';

// Document 15 §63 : les messages de format de téléphone renvoyés à l'utilisateur (ZodValidationPipe → details,
// affichés par errorMessage côté front) donnent des exemples valides au format à 10 chiffres (§22).
const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }, field: string) =>
  (result.error?.issues ?? []).filter((i) => i.path.join('.') === field).map((i) => i.message);

describe('messages de format de téléphone', () => {
  it.each([
    ['paiement', createPaymentSchema, { appointmentId: '00000000-0000-4000-8000-000000000000', paymentMethod: 'mtn', phoneNumber: '+229123', payerName: 'Ada' }],
    ['séance de groupe', registerSchema, { paymentMethod: 'mtn', phoneNumber: '+229123' }],
  ])('%s : exemple +22901XXXXXXXX, et non +2290101…', (_label, schema, payload) => {
    const [message] = messages(schema.safeParse(payload), 'phoneNumber');
    expect(message).toBe('Le numéro doit être au format béninois : +229XXXXXXXX ou +22901XXXXXXXX');
    // Les deux exemples cités passent bien la règle qu'ils illustrent.
    for (const example of ['+22997000000', '+2290197000000']) expect(schema.safeParse({ ...payload, phoneNumber: example }).success).toBe(true);
    expect(schema.safeParse({ ...payload, phoneNumber: '+229010197000000' }).success).toBe(false);
  });

  it('inscription praticien : exemple au format à 10 chiffres', () => {
    const result = registerPractitionerSchema.safeParse({ profile: { fullName: 'Ada Lovelace', phone: '12' }, practitioner: { name: 'Ada Lovelace', phone: '12', specialty: 'Généraliste', practitionerType: 'medecin' }, documents: {} });
    expect(messages(result, 'profile.phone')).toEqual(['Numéro de téléphone invalide (format : +22901XXXXXXXX)']);
  });
});
