import { useEffect } from 'react';

/**
 * Garde l'écran allumé tant que `active` est vrai (API Screen Wake Lock : Safari/iOS 16.4+,
 * Chrome Android). Le navigateur libère le verrou quand la page passe en arrière-plan : il est
 * redemandé au retour au premier plan. Sans prise en charge, le hook ne fait rien.
 */
export function useScreenWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;

    const acquire = async () => {
      if (disposed || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (disposed) void next.release();
        else sentinel = next;
      } catch {
        // Refus (économie d'énergie, page masquée) : le partage continue sans écran maintenu.
      }
    };
    const onVisibility = () => { void acquire(); };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel && !sentinel.released) void sentinel.release();
    };
  }, [active]);
}
