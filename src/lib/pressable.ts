import type { KeyboardEvent } from 'react';

/**
 * Document 15 §36 : une zone cliquable (`<div onClick>`) n'est atteignable ni par Tab ni par Entrée :
 * un praticien au clavier ne pouvait pas choisir la consultation d'un rapport ou d'une note de soin
 * (WCAG 2.1.1, 4.1.2). Ces attributs en font un bouton : focalisable, annoncé comme tel, activé
 * par Entrée et Espace, comme les notifications cliquables de `NotificationsSection`.
 *
 * Réserver aux zones sans commande interactive à l'intérieur : sinon, nommer cette commande et
 * laisser le clic remonter (rôles imbriqués interdits). Ajouter `PRESSABLE_FOCUS` aux classes.
 */
export function pressableProps(
  onPress: () => void,
  { disabled = false, pressed }: { disabled?: boolean; pressed?: boolean } = {},
) {
  const activate = () => {
    if (!disabled) onPress();
  };
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-disabled': disabled || undefined,
    'aria-pressed': pressed,
    onClick: activate,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      // Une touche saisie dans un élément intérieur ne doit pas activer la zone.
      if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault(); // Espace ferait défiler la page.
      activate();
    },
  };
}

/** Anneau de focus visible au clavier seulement, comme les boutons de l'interface. */
export const PRESSABLE_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
