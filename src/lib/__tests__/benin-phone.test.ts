import { describe, expect, it } from 'vitest';
import { isValidBeninPhone, toBeninTenDigits } from '../benin-phone';

describe('benin-phone', () => {
  it('accepte uniquement le format à 10 chiffres (préfixe 01)', () => {
    expect(isValidBeninPhone('+2290197000000')).toBe(true);
    expect(isValidBeninPhone('+22997000000')).toBe(false);
    expect(isValidBeninPhone('+2299700000000')).toBe(false);
  });

  it('convertit un numéro enregistré à 8 chiffres et laisse les autres inchangés', () => {
    expect(toBeninTenDigits('+22997000000')).toBe('+2290197000000');
    expect(toBeninTenDigits('+229 97 00 00 00')).toBe('+2290197000000');
    expect(toBeninTenDigits('+2290197000000')).toBe('+2290197000000');
    expect(toBeninTenDigits('+33612345678')).toBe('+33612345678');
    expect(toBeninTenDigits(null)).toBe('');
  });
});
