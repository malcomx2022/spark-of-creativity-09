import { INTERVENTION_RADIUS_MESSAGE, YEARS_EXPERIENCE_MESSAGE, updatePractitionerSchema } from './practitioners.dto';

// Document 15 §69 : un champ numérique vidé arrivait en null et l'API répondait en anglais
// (« Invalid input: expected number, received null », « Too big: expected number to be <=100 »).
describe('updatePractitionerSchema : années d’expérience et rayon d’intervention', () => {
  const issue = (body: unknown) => {
    const r = updatePractitionerSchema.safeParse(body);
    return r.success ? null : r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  };

  it.each([null, -1, 71, 2.5, 'dix'])('yearsExperience %p refusé avec un message français', (value) => {
    expect(issue({ yearsExperience: value })).toEqual([{ path: 'yearsExperience', message: YEARS_EXPERIENCE_MESSAGE }]);
  });

  it.each([null, 0, 150, 12.5])('interventionRadius %p refusé avec un message français', (value) => {
    expect(issue({ interventionRadius: value })).toEqual([{ path: 'interventionRadius', message: INTERVENTION_RADIUS_MESSAGE }]);
  });

  it('valeurs valides et champs absents acceptés', () => {
    expect(issue({ yearsExperience: 0, interventionRadius: 1 })).toBeNull();
    expect(issue({ yearsExperience: 70, interventionRadius: 100 })).toBeNull();
    expect(issue({})).toBeNull();
  });
});
