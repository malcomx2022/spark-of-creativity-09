import { describe, expect, it } from 'vitest';
import { INTERVENTION_RADIUS_ERROR, YEARS_EXPERIENCE_ERROR, professionalNumbersError } from '@/lib/practitioner-validation';

// Document 15 §69.
describe('professionalNumbersError', () => {
  it.each(['', -1, 71, 2.5] as const)('années d’expérience %p refusées', (years) => {
    expect(professionalNumbersError({ yearsExperience: years, interventionRadius: 10 })).toBe(YEARS_EXPERIENCE_ERROR);
  });
  it.each(['', 0, 101, 12.5] as const)('rayon %p refusé', (radius) => {
    expect(professionalNumbersError({ yearsExperience: 3, interventionRadius: radius })).toBe(INTERVENTION_RADIUS_ERROR);
  });
  it('bornes acceptées', () => {
    expect(professionalNumbersError({ yearsExperience: 0, interventionRadius: 1 })).toBeNull();
    expect(professionalNumbersError({ yearsExperience: 70, interventionRadius: 100 })).toBeNull();
  });
});
