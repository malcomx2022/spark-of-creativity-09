/**
 * Document 15 §32 : relie le message d'erreur d'un champ à ce champ (WCAG 1.3.1, 3.3.1).
 * Sans `aria-describedby`, un lecteur d'écran annonce le champ sans son erreur, et la bordure rouge
 * reste la seule indication. Le message porte l'identifiant `fieldErrorId(id)`.
 */
export const fieldErrorId = (fieldId: string) => `${fieldId}-error`;

/** Attributs à poser sur le champ : rien tant qu'il n'y a pas d'erreur. */
export function fieldErrorProps(fieldId: string, error: unknown) {
  return error
    ? { 'aria-invalid': true as const, 'aria-describedby': fieldErrorId(fieldId) }
    : { 'aria-invalid': undefined, 'aria-describedby': undefined };
}
