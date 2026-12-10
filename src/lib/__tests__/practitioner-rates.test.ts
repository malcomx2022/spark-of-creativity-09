import { describe, expect, it } from 'vitest';
import { RATE_PRICE_ERROR, ratePriceError } from '../practitioner-rates';

describe('ratePriceError', () => {
  it.each(['1000', '25000', ' 1000000 '])('accepte %s XOF', (value) => {
    expect(ratePriceError(value)).toBeNull();
  });

  it.each(['', '0', '999', '1000001', '1500.5', '-2000', 'abc'])('refuse « %s »', (value) => {
    expect(ratePriceError(value)).toBe(RATE_PRICE_ERROR);
  });
});
