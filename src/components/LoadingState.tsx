import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LoadingStateProps {
  /** Texte annoncé, et affiché sauf si `visibleLabel` vaut `false`. */
  label: string;
  visibleLabel?: boolean;
  className?: string;
  iconClassName?: string;
}

/**
 * Document 15 §35 : zone de chargement annoncée aux lecteurs d'écran (`role="status"`, WCAG 4.1.3).
 * L'icône tournante est décorative ; le texte porte l'information, visible ou réservé aux lecteurs d'écran.
 */
export function LoadingState({ label, visibleLabel = true, className, iconClassName }: LoadingStateProps) {
  return (
    <div role="status" className={cn('flex flex-col items-center justify-center gap-2', className)}>
      <Loader2 aria-hidden="true" className={cn('h-8 w-8 animate-spin text-muted-foreground', iconClassName)} />
      <span className={visibleLabel ? 'text-sm text-muted-foreground' : 'sr-only'}>{label}</span>
    </div>
  );
}
