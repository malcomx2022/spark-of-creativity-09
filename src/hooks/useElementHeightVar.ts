import { useEffect, type RefObject } from 'react';

/**
 * Publie la hauteur d'un élément fixe dans une variable CSS de `<html>`, tenue à jour au
 * redimensionnement (retour à la ligne, menu déplié, zone sûre iOS), et la retire au démontage.
 * Document 15 §38 : l'en-tête fixe en a besoin pour réserver sa hauteur au défilement (`scroll-padding`).
 */
export function useElementHeightVar(ref: RefObject<HTMLElement | null>, variable: string) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty(variable, `${element.getBoundingClientRect().height}px`);
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(variable);
    };
  }, [ref, variable]);
}
