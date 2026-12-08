import type { MouseEvent } from 'react';

/**
 * Document 15 §38 : lien d'évitement « Aller au contenu principal » (WCAG 2.4.1). Chaque page a un
 * seul `<main>` (§28) sans identifiant commun : le lien le cherche, le rend focalisable par script
 * (`tabindex="-1"`, hors de l'ordre de tabulation) et y place le focus. La tabulation suivante
 * part alors du contenu, après la navigation.
 */
export function focusMainContent(event?: MouseEvent<HTMLAnchorElement>) {
  const main = document.querySelector<HTMLElement>('main');
  if (!main) return;
  event?.preventDefault();
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  main.focus();
  main.scrollIntoView?.({ block: 'start' });
}
