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

  it('normalizeAccountPhone ajoute l’indicatif à une saisie locale béninoise (document 15 §53)', () => {
    expect(normalizeAccountPhone('0198722761')).toBe('+2290198722761');
    expect(normalizeAccountPhone('01 98 72 27 61')).toBe('+2290198722761');
    expect(normalizeAccountPhone('98 72 27 61')).toBe('+2290198722761');
    expect(isValidE164(normalizeAccountPhone('0198722761'))).toBe(true);
    // Une autre saisie sans indicatif n'est pas devinée : elle reste invalide et l'API la refuse.
    expect(isValidE164(normalizeAccountPhone('0298722761'))).toBe(false);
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
