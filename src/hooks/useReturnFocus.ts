import { useCallback, useRef } from 'react';

type AutoFocusHandler = (event: Event) => void;

/**
 * Document 15 §30 : Radix rend le focus au `DialogTrigger` à la fermeture d'une fenêtre modale.
 * Les fenêtres ouvertes par un état (paiement, « Contacter », confirmations) n'ont pas de
 * déclencheur Radix : le focus tombait sur `<body>` et l'utilisateur au clavier repartait du haut
 * de la page. Ce hook mémorise l'élément actif à l'ouverture et le refocalise à la fermeture
 * s'il est toujours dans le document ; sinon, le comportement Radix d'origine s'applique.
 * Un gestionnaire fourni par l'appelant reste prioritaire (`preventDefault` respecté).
 */
export function useReturnFocus(onOpenAutoFocus?: AutoFocusHandler, onCloseAutoFocus?: AutoFocusHandler) {
  const openerRef = useRef<HTMLElement | null>(null);

  const handleOpenAutoFocus = useCallback((event: Event) => {
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    onOpenAutoFocus?.(event);
  }, [onOpenAutoFocus]);

  const handleCloseAutoFocus = useCallback((event: Event) => {
    onCloseAutoFocus?.(event);
    const opener = openerRef.current;
    openerRef.current = null;
    if (event.defaultPrevented || !opener?.isConnected) return;
    event.preventDefault();
    opener.focus();
  }, [onCloseAutoFocus]);

  return { onOpenAutoFocus: handleOpenAutoFocus, onCloseAutoFocus: handleCloseAutoFocus };
}
