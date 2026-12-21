import { cn } from "@/lib/utils";

/*
 * Visuels décoratifs du redesign (docs/design/01-IMAGES-ET-ILLUSTRATIONS.md, lot P1).
 * Le texte voisin porte le sens : alt vide et aria-hidden, aucune information dans l'image.
 * Fichiers importés par Vite (hachés) : jamais ajoutés à la liste blanche de public/sw.js.
 */

interface IllustrationProps {
  src: string;
  className?: string;
  /** Dimensions intrinsèques du viewBox, pour réserver la place avant chargement. */
  width?: number;
  height?: number;
}

/** Illustration d'état vide, de succès ou d'attente (SVG de src/assets/illustrations). */
export function Illustration({ src, className, width = 240, height = 180 }: IllustrationProps) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("block mx-auto h-auto w-32 sm:w-40 select-none pointer-events-none", className)}
    />
  );
}

interface AuthIllustrationPanelProps {
  src: string;
  width: number;
  height: number;
}

/**
 * Scène affichée à gauche des formulaires de connexion, à partir de 1024 px seulement.
 * En dessous, l'élément est masqué : l'image différée n'est alors pas téléchargée.
 */
export function AuthIllustrationPanel({ src, width, height }: AuthIllustrationPanelProps) {
  return (
    <div className="hidden lg:block" aria-hidden="true">
      <img
        src={src}
        alt=""
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="w-full h-auto max-h-[calc(100dvh-8rem)] object-cover rounded-2xl shadow-medical select-none"
      />
    </div>
  );
}

/**
 * Fond décoratif (motif de cercles du logo) posé sous le contenu d'une page.
 * Le parent doit être `relative isolate` : le calque reste derrière, sans capter les clics.
 */
export function BackgroundMotif({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className="pointer-events-none select-none absolute inset-0 -z-10 h-full w-full object-cover"
    />
  );
}
