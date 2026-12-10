import { api } from '@/lib/api';
import { devLog } from '@/lib/dev-log';

/** Clé publique VAPID fournie par l'API (`GET /api/push/vapid-public-key`), plus de clé en dur. */
async function getVapidPublicKey(): Promise<string> {
  const res = await api.get<{ publicKey: string | null }>('/push/vapid-public-key', { auth: false });
  if (!res.publicKey) throw new Error('Notifications push non configurées sur le serveur');
  return res.publicKey;
}

/**
 * Convert base64 VAPID key to Uint8Array
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray as Uint8Array;
}

/**
 * Check if push notifications are supported
 */
export function isPushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/**
 * Get current permission status
 */
export function getPermissionStatus(): NotificationPermission {
  if (!('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

/**
 * Request notification permission
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    throw new Error('Notifications not supported');
  }

  const permission = await Notification.requestPermission();
  devLog('Notification permission:', permission);
  return permission;
}

/**
 * Register service worker
 */
async function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Workers not supported');
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });
    devLog('Service Worker registered:', registration);
    
    // Wait for the service worker to be ready
    await navigator.serviceWorker.ready;
    
    return registration;
  } catch (error) {
    console.error('Service Worker registration failed:', error);
    throw error;
  }
}

/**
 * Subscribe to push notifications
 */
export async function subscribeToPush(userId: string): Promise<boolean> {
  try {
    // Check support
    if (!isPushSupported()) {
      throw new Error('Push notifications not supported');
    }

    // Request permission
    const permission = await requestNotificationPermission();
    if (permission !== 'granted') {
      devLog('Notification permission denied');
      return false;
    }

    // Register service worker
    const registration = await registerServiceWorker();

    // Subscribe to push
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(await getVapidPublicKey()) as unknown as BufferSource,
    });

    devLog('Push subscription:', subscription);

    // Save subscription via the API (table push_subscriptions, upsert user_id + endpoint)
    const subscriptionData = subscription.toJSON();
    void userId; // le propriétaire est déduit du jeton d'accès

    await api.post('/push/subscriptions', {
      endpoint: subscriptionData.endpoint!,
      keys: { p256dh: subscriptionData.keys!.p256dh, auth: subscriptionData.keys!.auth },
      userAgent: navigator.userAgent,
    });

    devLog('Push subscription saved successfully');
    return true;
  } catch (error) {
    console.error('Error subscribing to push:', error);
    throw error;
  }
}

/**
 * Unsubscribe from push notifications
 */
export async function unsubscribeFromPush(userId: string): Promise<void> {
  try {
    if (!('serviceWorker' in navigator)) {
      return;
    }

    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();

    if (subscription) {
      // Unsubscribe from push
      await subscription.unsubscribe();
      devLog('Unsubscribed from push');

      // Remove from database via the API
      void userId;
      try {
        await api.delete('/push/subscriptions', { endpoint: subscription.endpoint });
      } catch (error) {
        console.error('Error removing subscription:', error);
      }
    }
  } catch (error) {
    console.error('Error unsubscribing from push:', error);
    throw error;
  }
}

/**
 * Check if user is subscribed to push
 */
export async function isPushSubscribed(): Promise<boolean> {
  try {
    if (!('serviceWorker' in navigator)) {
      return false;
    }

    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();

    return !!subscription;
  } catch (error) {
    console.error('Error checking push subscription:', error);
    return false;
  }
}

/** iPhone/iPad hors application installée : Safari n'y propose le push qu'après « Sur l'écran d'accueil » (iOS 16.4+). */
export function isIosWithoutInstall(): boolean {
  if (typeof window === 'undefined') return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

export interface PushTestResult { attempted: boolean; success: boolean; sent: number; removed: number; error?: string; provider: 'webpush' | 'console' }

/** Push de test vers les appareils du compte connecté (recette sur téléphone réel). */
export function sendTestPush(): Promise<PushTestResult> {
  return api.post<PushTestResult>('/push/test', {});
}

/** Message affiché après un push de test, selon le résultat réel de l'envoi. */
export function describeTestPush(r: PushTestResult): { ok: boolean; message: string } {
  if (r.provider === 'console') return { ok: false, message: 'Serveur en mode console : aucun push réel n’est envoyé (PUSH_PROVIDER=webpush requis).' };
  if (r.error === 'vapid_mismatch') return { ok: false, message: 'Clés VAPID du serveur incohérentes : push désactivé côté serveur.' };
  if (r.error === 'no_subscription') return { ok: false, message: 'Aucun appareil abonné pour ce compte : réactivez les notifications push.' };
  if (r.sent > 0) return { ok: true, message: `Notification envoyée à ${r.sent} appareil(s). Elle doit apparaître sur le téléphone dans quelques secondes.${r.removed ? ` ${r.removed} abonnement(s) expiré(s) supprimé(s).` : ''}` };
  return { ok: false, message: r.removed ? 'Abonnements expirés supprimés : réactivez les notifications push sur cet appareil.' : 'Le service push n’a accepté aucun envoi.' };
}
