import { calculateTriageScore } from './triage';

// Document 15 §64 : le triage renvoyait vers le 15 (SAMU français) et SOS Médecins, injoignables au Bénin.
describe('calculateTriageScore : recommandations adaptées au Bénin', () => {
  const vital = { consciousness: 'unconscious', breathing: 'severe', 'chest-pain': 'severe', bleeding: 'major', 'pain-level': 'severe', symptoms: ['paralysis'] };
  const urgent = { consciousness: 'confused', breathing: 'mild', 'chest-pain': 'moderate', bleeding: 'none', 'pain-level': 'severe', symptoms: [] };

  it('urgence vitale : appeler le 112 (SAMU-Bénin)', () => {
    const r = calculateTriageScore(vital as never);
    expect(r.urgencyLevel).toBe('immediate');
    expect(r.recommendations[0]).toBe('Appeler le 112 (SAMU) immédiatement');
  });

  it('urgence : aucune référence à SOS Médecins', () => {
    const r = calculateTriageScore(urgent as never);
    expect(r.urgencyLevel).toBe('urgent');
    expect(r.recommendations).toContain('Se rendre au service des urgences le plus proche');
  });

  it('aucun niveau ne cite le 15 ni SOS Médecins', () => {
    for (const answers of [vital, urgent, { 'pain-level': 'mild' }]) {
      for (const rec of calculateTriageScore(answers as never).recommendations) {
        expect(rec).not.toMatch(/\b15\b|SOS Médecins/);
      }
    }
  });
});
