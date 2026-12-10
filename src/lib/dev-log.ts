/**
 * Journal de mise au point, muet hors développement.
 * Les parcours de rendez-vous, de paiement et de push manipulent des données personnelles
 * (transaction FedaPay, abonnement push, identifiants) : elles ne doivent pas apparaître dans
 * la console du navigateur en production. `import.meta.env.DEV` vaut `false` au build, qui
 * retire le corps de la fonction. Les erreurs restent signalées par `console.error`.
 */
export function devLog(...args: unknown[]): void {
  if (import.meta.env.DEV) console.log(...args);
}
