import { isValidE164, normalizeAccountPhone, normalizePhoneNumber, phoneLookupVariants } from './phone.util';

describe('phone.util — plan de numérotation béninois à 10 chiffres', () => {
  it('normalizePhoneNumber ne change pas les chiffres (paiements : deux formats acceptés)', () => {
    expect(normalizePhoneNumber('229 66 00 00 00')).toBe('+22966000000');
    expect(normalizePhoneNumber('+229 01 66 00 00 01')).toBe('+2290166000001');
  });

  it('normalizeAccountPhone convertit un numéro béninois à 8 chiffres (préfixe 01)', () => {
    expect(normalizeAccountPhone('+229 97 00 00 00')).toBe('+2290197000000');
    expect(normalizeAccountPhone('22997000000')).toBe('+2290197000000');
    expect(normalizeAccountPhone('+2290197000000')).toBe('+2290197000000');
    expect(isValidE164(normalizeAccountPhone('+22997000000'))).toBe(true);
  });

  it('normalizeAccountPhone laisse les autres pays inchangés', () => {
    expect(normalizeAccountPhone('+33612345678')).toBe('+33612345678');
    expect(normalizeAccountPhone('+2289000000')).toBe('+2289000000');
  });

  it('phoneLookupVariants ajoute la forme à 8 chiffres des comptes antérieurs', () => {
    expect(phoneLookupVariants('+2290197000000')).toEqual(['+2290197000000', '+22997000000']);
    expect(phoneLookupVariants('+33612345678')).toEqual(['+33612345678']);
  });
});
