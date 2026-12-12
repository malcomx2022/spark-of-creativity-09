import { useEffect, useRef, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { auth } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { IDLE_ACTIVITY_KEY, IDLE_HOLDS_EVENT, IDLE_HOLDS_KEY, idleHoldReference, lastActivity, recordActivity } from '@/lib/idle-activity';

const IDLE_TIMEOUT = 15 * 60 * 1000; // 15 minutes
const WARNING_BEFORE_TIMEOUT = 60 * 1000; // 1 minute warning
/** Une écriture partagée au plus toutes les 5 s (mousemove, scroll). */
const ACTIVITY_WRITE_INTERVAL = 5000;

/**
 * Déconnexion pour inactivité (document 15 §39).
 *
 * La session étant partagée entre les onglets, le délai part de la dernière activité de **tous**
 * les onglets (`idle-activity.ts`) : un onglet oublié ne déconnecte plus celui où l'on travaille.
 * L'avertissement reste affiché jusqu'à l'échéance et propose « Rester connecté » (WCAG 2.2.1).
 */
export function useIdleTimeout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warningDismissRef = useRef<(() => void) | null>(null);
  const scheduleRef = useRef<() => void>(() => {});
  const loggingOutRef = useRef(false);
  const [showWarning, setShowWarning] = useState(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const hideWarning = useCallback(() => {
    warningDismissRef.current?.();
    warningDismissRef.current = null;
    setShowWarning(false);
  }, []);

  const logout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    clearTimer();
    hideWarning();

    try {
      await auth.signOut();
    } catch (error) {
      console.error('Error signing out:', error);
    }

    // Clear all localStorage items related to auth
    localStorage.removeItem('user_type');
    localStorage.removeItem('practitioner_id');

    // Clear all React Query cache to reset app state
    queryClient.clear();

    toast({
      title: "Session expirée",
      description: "Vous avez été déconnecté pour inactivité.",
      variant: "destructive",
    });

    // Navigate to home page and force reload to reset all state
    navigate('/', { replace: true });
    setTimeout(() => {
      window.location.href = '/';
    }, 100);
  }, [hideWarning, navigate, queryClient]);

  /** Activité volontaire : enregistrée immédiatement pour tous les onglets. */
  const resetTimer = useCallback(() => {
    recordActivity(Date.now());
    scheduleRef.current();
  }, []);

  const showWarningMessage = useCallback(() => {
    setShowWarning(true);
    const { dismiss } = toast({
      title: "Avertissement",
      description: "Sans activité, vous serez déconnecté dans 1 minute.",
      variant: "destructive",
      duration: WARNING_BEFORE_TIMEOUT,
      action: <ToastAction altText="Rester connecté" onClick={resetTimer}>Rester connecté</ToastAction>,
    });
    warningDismissRef.current = dismiss;
  }, [resetTimer]);

  const schedule = useCallback(() => {
    if (loggingOutRef.current) return;
    clearTimer();
    const now = Date.now();
    // Document 15 §102 : une visite ou une attente en cours compte comme une activité (plafonnée).
    const idleFor = now - Math.max(lastActivity(), idleHoldReference(now));
    const untilLogout = IDLE_TIMEOUT - idleFor;
    if (untilLogout <= 0) {
      void logout();
      return;
    }
    const untilWarning = untilLogout - WARNING_BEFORE_TIMEOUT;
    if (untilWarning <= 0) {
      if (!warningDismissRef.current) showWarningMessage();
      timerRef.current = setTimeout(() => scheduleRef.current(), untilLogout);
      return;
    }
    if (warningDismissRef.current) hideWarning();
    timerRef.current = setTimeout(() => scheduleRef.current(), untilWarning);
  }, [hideWarning, logout, showWarningMessage]);

  useEffect(() => {
    scheduleRef.current = schedule;
  }, [schedule]);

  useEffect(() => {
    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];

    const handleActivity = () => {
      recordActivity(Date.now(), ACTIVITY_WRITE_INTERVAL);
      // Le minuteur relit la dernière activité à l'échéance ; seul l'avertissement affiché
      // doit disparaître tout de suite.
      if (warningDismissRef.current) scheduleRef.current();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === IDLE_ACTIVITY_KEY || event.key === IDLE_HOLDS_KEY) scheduleRef.current();
    };
    const handleHolds = () => scheduleRef.current();

    recordActivity(Date.now());
    scheduleRef.current();

    events.forEach(event => {
      document.addEventListener(event, handleActivity, { passive: true });
    });
    window.addEventListener('storage', handleStorage);
    window.addEventListener(IDLE_HOLDS_EVENT, handleHolds);

    return () => {
      events.forEach(event => {
        document.removeEventListener(event, handleActivity);
      });
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(IDLE_HOLDS_EVENT, handleHolds);
      clearTimer();
      warningDismissRef.current?.();
      warningDismissRef.current = null;
    };
  }, []);

  return { showWarning, resetTimer };
}
