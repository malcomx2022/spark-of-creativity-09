import { appointmentResponse, isPractitionerLocationShared, practitionerStatusRank } from './appointment-response';

const base = {
  patient_id: 'patient',
  internal_notes: 'note interne',
  status: 'confirmed',
  practitioner_status: 'en_route',
  practitioner_latitude: '6.36',
  practitioner_longitude: '2.38',
  practitioner_last_location_update: new Date('2026-12-08T10:00:00Z'),
};

describe('appointmentResponse : position du praticien', () => {
  it('la partage pendant le trajet et masque les notes internes au patient', () => {
    expect(appointmentResponse(base, 'patient')).toMatchObject({ practitioner_latitude: '6.36', internal_notes: null });
    expect(appointmentResponse({ ...base, practitioner_status: 'arrived' }, 'patient').practitioner_longitude).toBe('2.38');
  });

  it.each([
    ['consultation commencée', { practitioner_status: 'in_progress' }],
    ['praticien pas encore parti', { practitioner_status: 'preparing' }],
    ['rendez-vous terminé', { status: 'completed' }],
    ['rendez-vous annulé', { status: 'cancelled' }],
  ])('la masque une fois le trajet hors période (%s), y compris pour le praticien', (_label, change) => {
    for (const viewer of ['patient', 'praticien']) {
      expect(appointmentResponse({ ...base, ...change }, viewer)).toMatchObject({ practitioner_latitude: null, practitioner_longitude: null, practitioner_last_location_update: null });
    }
  });

  it('n’ajoute pas de colonnes à une projection qui ne les contient pas', () => {
    expect(appointmentResponse({ patient_id: 'patient', internal_notes: null, status: 'completed' }, 'x')).not.toHaveProperty('practitioner_latitude');
  });

  it('ordonne la progression du praticien', () => {
    expect(practitionerStatusRank('in_progress')).toBeGreaterThan(practitionerStatusRank('en_route'));
    expect(practitionerStatusRank(null)).toBe(0);
    expect(isPractitionerLocationShared({ status: 'in-progress', practitioner_status: 'arrived' })).toBe(true);
  });
});
