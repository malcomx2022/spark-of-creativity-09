import { haversineKm, publicDistanceKm } from './practitioners.service';

describe('publicDistanceKm', () => {
  it('arrondit au demi-kilomètre avec un minimum de 0,5 km', () => {
    expect(publicDistanceKm(0.04)).toBe(0.5);
    expect(publicDistanceKm(1.24)).toBe(1);
    expect(publicDistanceKm(1.26)).toBe(1.5);
    expect(publicDistanceKm(12.74)).toBe(12.5);
  });

  it('ne permet pas de distinguer deux positions distantes de quelques centaines de mètres', () => {
    const near = haversineKm(6.37, 2.39, 6.3712, 2.3915);
    const shifted = haversineKm(6.37, 2.39, 6.3722, 2.393);
    expect(near).not.toBeCloseTo(shifted, 2);
    expect(publicDistanceKm(near)).toBe(publicDistanceKm(shifted));
  });
});
