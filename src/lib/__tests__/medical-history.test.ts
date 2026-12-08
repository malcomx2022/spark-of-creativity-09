import { describe, expect, it } from 'vitest';
import { buildMedicalHistory } from '../medical-history';

describe('buildMedicalHistory', () => {
  it('remplace « Autre » par sa précision', () => {
    expect(buildMedicalHistory(['Asthme', 'Autre'], '  Drépanocytose ')).toEqual(['Asthme', 'Autre : Drépanocytose']);
  });

  it('laisse les autres antécédents inchangés', () => {
    expect(buildMedicalHistory(['Hypertension', 'Diabète'], 'ignoré')).toEqual(['Hypertension', 'Diabète']);
  });

  it('n\'enregistre pas « Autre » sans précision', () => {
    expect(buildMedicalHistory(['Autre'], '   ')).toEqual([]);
  });
});
