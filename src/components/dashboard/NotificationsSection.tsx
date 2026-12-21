import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Bell, Mail, MessageSquare, Smartphone, Phone, BellRing,
  RefreshCw, Loader2, CheckCheck, Trash2, Calendar, AlertCircle,
  Info, CheckCircle, XCircle, Filter
} from 'lucide-react';
import {
  useNotifications,
  useNotificationPreferences,
  useMarkNotificationAsRead,
  useMarkAllNotificationsAsRead,
  useDeleteNotification,
  useUpdateNotificationPreferences,
  useUnreadNotificationsCount,
  useUnreadNotifications,
  useOlderNotifications,
  NOTIFICATIONS_PAGE_LIMIT,
  type NotificationPreferencesUpdate,
} from '@/hooks/useNotifications';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { describeTestPush, isIosWithoutInstall, sendTestPush } from '@/lib/push-notifications';
import { useAuthUser } from '@/hooks/useAuthUser';
import { errorMessage } from '@/lib/api';
import { notificationPath } from '@/lib/notification-link';
import { toast } from '@/hooks/use-toast';
import { format, formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Illustration } from '@/components/Illustration';
import emptyNotificationsIllustration from '@/assets/illustrations/vide-notifications.svg';

// Icônes par type de notification
const NOTIFICATION_ICONS: Record<string, React.ElementType> = {
  appointment: Calendar,
  message: MessageSquare,
  alert: AlertCircle,
  info: Info,
  success: CheckCircle,
  error: XCircle,
  default: Bell,
};

// Couleurs par type de notification
const NOTIFICATION_COLORS: Record<string, string> = {
  appointment: 'text-blue-500',
  message: 'text-green-500',
  alert: 'text-orange-500',
  info: 'text-sky-500',
  success: 'text-emerald-500',
  error: 'text-red-500',
  default: 'text-primary',
};

export function NotificationsSection() {
  const { data: user } = useAuthUser();
  const navigate = useNavigate();
  const { data: notifications = [], isLoading, isFetching, refetch } = useNotifications(user?.id);
  const { data: preferences } = useNotificationPreferences(user?.id);
  const markAsRead = useMarkNotificationAsRead();
  const markAllAsRead = useMarkAllNotificationsAsRead();
  const deleteNotification = useDeleteNotification();
  const { mutateAsync: savePreferences } = useUpdateNotificationPreferences();
  const { isSupported, isSubscribed, isLoading: isPushLoading, subscribe, unsubscribe } = usePushNotifications(user?.id);

  const [filterStatus, setFilterStatus] = useState<'all' | 'unread' | 'read'>('all');
  // Document 15 §87 : non lues comptées et listées par l'API sur toutes les notifications, pas seulement les 50 chargées.
  const { data: unreadTotal, refetch: refetchUnreadTotal } = useUnreadNotificationsCount(user?.id);
  const { data: unreadList = [], isLoading: isLoadingUnread, refetch: refetchUnreadList } = useUnreadNotifications(user?.id, filterStatus === 'unread');
  // Document 15 §88 : pages plus anciennes, demandées par « Afficher les notifications plus anciennes ».
  const [olderRequested, setOlderRequested] = useState(false);
  const older = useOlderNotifications(user?.id, filterStatus === 'unread', olderRequested);
  const refreshAll = () => {
    void refetch();
    void refetchUnreadTotal();
    if (filterStatus === 'unread') void refetchUnreadList();
  };
  const [isSendingTest, setIsSendingTest] = useState(false);
  const iosInstallHint = useMemo(() => !isSupported && isIosWithoutInstall(), [isSupported]);

  // Recette sur téléphone réel : le résultat affiché est celui de l'envoi serveur, jamais supposé.
  const handleTestPush = async () => {
    setIsSendingTest(true);
    try {
      const { ok, message } = describeTestPush(await sendTestPush());
      toast({ title: ok ? 'Notification de test envoyée' : 'Notification de test non envoyée', description: message, variant: ok ? 'default' : 'destructive' });
    } catch (error) {
      toast({ title: 'Notification de test non envoyée', description: errorMessage(error, 'Réessayez dans quelques minutes.'), variant: 'destructive' });
    } finally {
      setIsSendingTest(false);
    }
  };
  const [notificationToDelete, setNotificationToDelete] = useState<string | null>(null);

  const [localPrefs, setLocalPrefs] = useState({
    email: preferences?.email_enabled ?? true,
    sms: preferences?.sms_enabled ?? false,
    whatsapp: preferences?.whatsapp_enabled ?? false,
    push: preferences?.push_enabled ?? true,
  });

  const [isUpdating, setIsUpdating] = useState({
    email: false,
    sms: false,
    whatsapp: false,
    push: false,
  });

  const debounceTimers = useRef<{ [key: string]: NodeJS.Timeout }>({});

  // Filtrer les notifications
  const firstPage = filterStatus === 'unread' ? unreadList : notifications;
  const olderRows = useMemo(() => (olderRequested ? older.data?.pages.flat() ?? [] : []), [olderRequested, older.data]);
  const filteredNotifications = useMemo(() => {
    // Une notification arrivée entre deux lectures décale les pages : doublons écartés par identifiant.
    const seen = new Set<string>();
    const rows = [...firstPage, ...olderRows].filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
    return filterStatus === 'read' ? rows.filter(n => n.is_read) : rows;
  }, [firstPage, olderRows, filterStatus]);
  const canLoadOlder = olderRequested ? !!older.hasNextPage : firstPage.length >= NOTIFICATIONS_PAGE_LIMIT;
  const loadOlder = () => {
    if (!olderRequested) setOlderRequested(true);
    else void older.fetchNextPage();
  };
  const changeFilter = (value: 'all' | 'unread' | 'read') => {
    setFilterStatus(value);
    setOlderRequested(false);
  };

  // Statistiques
  const stats = useMemo(() => {
    const recentUnread = notifications.filter(n => !n.is_read).length;
    return {
      recent: notifications.length,
      // Total renvoyé par l'API ; en attendant sa réponse, au moins les non lues déjà chargées.
      unread: Math.max(unreadTotal ?? 0, recentUnread),
      recentRead: notifications.length - recentUnread,
    };
  }, [notifications, unreadTotal]);

  // Synchroniser localPrefs avec les préférences chargées
  useEffect(() => {
    if (preferences) {
      setLocalPrefs({
        email: preferences.email_enabled,
        sms: preferences.sms_enabled,
        whatsapp: preferences.whatsapp_enabled,
        push: preferences.push_enabled,
      });
    }
  }, [preferences]);

  const handlePreferenceChange = useCallback(async (key: keyof typeof localPrefs, value: boolean) => {
    if (!user?.id) return;

    // Optimistic update
    setLocalPrefs(prev => ({ ...prev, [key]: value }));

    // Annuler le timer précédent pour cette préférence
    if (debounceTimers.current[key]) {
      clearTimeout(debounceTimers.current[key]);
    }

    // Debounce de 300ms
    debounceTimers.current[key] = setTimeout(async () => {
      setIsUpdating(prev => ({ ...prev, [key]: true }));

      try {
        const fieldMap: Record<keyof typeof localPrefs, keyof NotificationPreferencesUpdate> = {
          email: 'emailEnabled',
          sms: 'smsEnabled',
          whatsapp: 'whatsappEnabled',
          push: 'pushEnabled',
        };

        // PUT /notifications/preferences (upsert côté API, utilisateur déduit du jeton)
        await savePreferences({ userId: user.id, data: { [fieldMap[key]]: value } });

        toast({
          title: 'Préférences mises à jour',
          description: 'Vos préférences de notification ont été enregistrées.'
        });
      } catch (error) {
        console.error('Error updating preferences:', error);
        toast({
          title: 'Erreur lors de la mise à jour',
          description: errorMessage(error, 'Impossible de mettre à jour vos préférences.'),
          variant: 'destructive'
        });
        // Revert optimistic update
        setLocalPrefs(prev => ({ ...prev, [key]: !value }));
      } finally {
        setIsUpdating(prev => ({ ...prev, [key]: false }));
      }
    }, 300);
  }, [user?.id, savePreferences]);

  // Nettoyer les timers au démontage
  useEffect(() => {
    // Même objet que le ref (seules ses clés changent) : capturé pour le nettoyage.
    const timers = debounceTimers.current;
    return () => {
      Object.values(timers).forEach(timer => clearTimeout(timer));
    };
  }, []);

  const handleNotificationClick = (notificationId: string, isRead: boolean, link?: string | null) => {
    if (!isRead && user?.id) {
      markAsRead.mutate({ notificationId, userId: user.id });
    }
    // Ouvre la conversation ou l'onglet ciblé (liens /dashboard/<rôle>?tab=… du document 14).
    const path = notificationPath(link);
    if (path) navigate(path);
  };

  const handleMarkAllAsRead = () => {
    if (user?.id && stats.unread > 0) {
      markAllAsRead.mutate(user.id);
    }
  };

  const handleDeleteNotification = () => {
    if (notificationToDelete && user?.id) {
      deleteNotification.mutate({ notificationId: notificationToDelete, userId: user.id });
      setNotificationToDelete(null);
    }
  };

  const getNotificationIcon = (type?: string) => {
    const Icon = NOTIFICATION_ICONS[type || 'default'] || NOTIFICATION_ICONS.default;
    const colorClass = NOTIFICATION_COLORS[type || 'default'] || NOTIFICATION_COLORS.default;
    return <Icon className={`h-5 w-5 ${colorClass}`} />;
  };

  const formatNotificationDate = (dateString: string) => {
    const date = new Date(dateString);
    return formatDistanceToNow(date, { addSuffix: true, locale: fr });
  };

  const formatFullDate = (dateString: string) => {
    return format(new Date(dateString), "EEEE d MMMM yyyy 'à' HH:mm", { locale: fr });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        {/* Skeleton en-tête */}
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-28" />
        </div>

        {/* Skeleton statistiques */}
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-4 w-20 mb-2" />
                <Skeleton className="h-6 w-12" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Skeleton notifications */}
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-4 border rounded-lg">
                <div className="flex items-start gap-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-48 mb-2" />
                    <Skeleton className="h-3 w-full mb-2" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Skeleton préférences */}
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-3 border rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-5 w-5" />
                    <div>
                      <Skeleton className="h-4 w-20 mb-1" />
                      <Skeleton className="h-3 w-40" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-10" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* En-tête avec refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold flex flex-wrap items-center gap-2">
            <Bell className="h-6 w-6" />
            Notifications
            {stats.unread > 0 && (
              <Badge variant="destructive">{stats.unread}</Badge>
            )}
          </h2>
          <p className="text-muted-foreground">
            Gérez vos notifications et préférences
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={refreshAll}
          disabled={isFetching}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
          Actualiser
        </Button>
      </div>

      {/* Statistiques */}
      {/* 320 px : marges et libellés réduits, retour à la ligne permis (§87, libellés plus longs). */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card>
          <CardContent className="p-3 sm:p-4 min-w-0">
            <div className="flex flex-wrap items-center gap-1 sm:gap-2 text-xs sm:text-sm text-muted-foreground mb-1 break-words">
              <Bell className="h-4 w-4" />
              Récentes
            </div>
            <p className="text-2xl font-bold">{stats.recent}</p>
            <p className="text-xs text-muted-foreground">{NOTIFICATIONS_PAGE_LIMIT} dernières au plus</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4 min-w-0">
            <div className="flex flex-wrap items-center gap-1 sm:gap-2 text-xs sm:text-sm text-muted-foreground mb-1 break-words">
              <Mail className="h-4 w-4" />
              Non lues
            </div>
            <p className="text-2xl font-bold text-destructive">{stats.unread}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4 min-w-0">
            <div className="flex flex-wrap items-center gap-1 sm:gap-2 text-xs sm:text-sm text-muted-foreground mb-1 break-words">
              <CheckCheck className="h-4 w-4" />
              Lues
            </div>
            <p className="text-2xl font-bold text-muted-foreground">{stats.recentRead}</p>
            <p className="text-xs text-muted-foreground">parmi les récentes</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          {/* Titre et filtres empilés sur mobile : en ligne, le filtre sortait de l'écran (390 px). */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex min-w-0 flex-wrap items-center gap-2">
              <Bell className="h-5 w-5" />
              Notifications récentes
              <Badge variant="secondary">{filteredNotifications.length}</Badge>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filterStatus} onValueChange={(v) => changeFilter(v as 'all' | 'unread' | 'read')}>
                <SelectTrigger aria-label="Filtrer les notifications par statut" className="w-[140px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-background">
                  <SelectItem value="all">Toutes</SelectItem>
                  <SelectItem value="unread">Non lues</SelectItem>
                  <SelectItem value="read">Lues</SelectItem>
                </SelectContent>
              </Select>
              {stats.unread > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleMarkAllAsRead}
                  disabled={markAllAsRead.isPending}
                >
                  {markAllAsRead.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <CheckCheck className="h-4 w-4 mr-2" />
                  )}
                  Tout marquer comme lu
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filterStatus === 'unread' && isLoadingUnread ? (
            <div role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
              <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
              Chargement des notifications non lues…
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="text-center py-12">
              <Illustration src={emptyNotificationsIllustration} className="mb-4" />
              {filterStatus !== 'all' ? (
                <>
                  <p className="text-muted-foreground">
                    Aucune notification {filterStatus === 'unread' ? 'non lue' : 'lue'}
                  </p>
                  <Button
                    variant="link"
                    onClick={() => changeFilter('all')}
                    className="mt-2"
                  >
                    Voir toutes les notifications
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-muted-foreground">Aucune notification</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    Vous recevrez des notifications pour vos rendez-vous et messages
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((notification) => {
                const isNew = 'isNew' in notification && notification.isNew === true;
                const opensLink = notificationPath(notification.link) !== null;
                return (
                  <div
                    key={notification.id}
                    {...(opensLink ? { role: 'link', tabIndex: 0, 'aria-label': `${notification.title} : ouvrir` } : {})}
                    onKeyDown={(e) => {
                      if (opensLink && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleNotificationClick(notification.id, notification.is_read, notification.link);
                      }
                    }}
                    className={`p-4 border rounded-lg cursor-pointer transition-all duration-300 group ${
                      !notification.is_read ? 'bg-primary/5 border-primary/20' : ''
                    } ${
                      isNew ? 'animate-scale-in shadow-lg ring-2 ring-primary/50' : ''
                    }`}
                    onClick={() => handleNotificationClick(notification.id, notification.is_read, notification.link)}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 mt-1">
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start mb-1">
                          <p className="font-medium">{notification.title}</p>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {!notification.is_read && (
                              <Badge
                                variant="default"
                                className={`${isNew ? 'animate-pulse' : ''}`}
                              >
                                Nouveau
                              </Badge>
                            )}
                            <Button aria-label={`Supprimer la notification « ${notification.title} »`}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                setNotificationToDelete(notification.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground mb-2">
                          {notification.message}
                        </p>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="text-xs text-muted-foreground cursor-help">
                                {formatNotificationDate(notification.created_at)}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>{formatFullDate(notification.created_at)}</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </div>
                  </div>
                );
              })}
              {(canLoadOlder || older.isFetching) && (
                <div className="flex flex-col items-center gap-2 pt-2">
                  <Button variant="outline" onClick={loadOlder} disabled={older.isFetching}>
                    {older.isFetching ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin mr-2" /> : null}
                    Afficher les notifications plus anciennes
                  </Button>
                </div>
              )}
              {older.isError && (
                <p role="alert" className="text-center text-sm text-destructive">
                  Impossible de charger les notifications plus anciennes. Réessayez.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Préférences de notification</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div className="flex items-center gap-3">
              <Mail className="h-5 w-5 text-muted-foreground" />
              <div>
                <Label htmlFor="notif-email">Email</Label>
                <p className="text-sm text-muted-foreground">
                  Recevoir les notifications par email
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={localPrefs.email ? 'default' : 'secondary'} className="text-xs">
                {localPrefs.email ? 'Activé' : 'Désactivé'}
              </Badge>
              <div className="relative">
                <Switch
                  id="notif-email"
                  checked={localPrefs.email}
                  onCheckedChange={(v) => handlePreferenceChange('email', v)}
                  disabled={isUpdating.email}
                />
                {isUpdating.email && (
                  <span role="status" className="absolute -right-6 top-1/2 -translate-y-1/2">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span className="sr-only">Enregistrement de la préférence…</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div className="flex items-center gap-3">
              <Phone className="h-5 w-5 text-muted-foreground" />
              <div>
                <Label htmlFor="notif-sms">SMS</Label>
                <p className="text-sm text-muted-foreground">
                  Recevoir les notifications par SMS
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={localPrefs.sms ? 'default' : 'secondary'} className="text-xs">
                {localPrefs.sms ? 'Activé' : 'Désactivé'}
              </Badge>
              <div className="relative">
                <Switch
                  id="notif-sms"
                  checked={localPrefs.sms}
                  onCheckedChange={(v) => handlePreferenceChange('sms', v)}
                  disabled={isUpdating.sms}
                />
                {isUpdating.sms && (
                  <span role="status" className="absolute -right-6 top-1/2 -translate-y-1/2">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span className="sr-only">Enregistrement de la préférence…</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div className="flex items-center gap-3">
              <MessageSquare className="h-5 w-5 text-muted-foreground" />
              <div>
                <Label htmlFor="notif-whatsapp">WhatsApp</Label>
                <p className="text-sm text-muted-foreground">
                  Recevoir les notifications sur WhatsApp
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={localPrefs.whatsapp ? 'default' : 'secondary'} className="text-xs">
                {localPrefs.whatsapp ? 'Activé' : 'Désactivé'}
              </Badge>
              <div className="relative">
                <Switch
                  id="notif-whatsapp"
                  checked={localPrefs.whatsapp}
                  onCheckedChange={(v) => handlePreferenceChange('whatsapp', v)}
                  disabled={isUpdating.whatsapp}
                />
                {isUpdating.whatsapp && (
                  <span role="status" className="absolute -right-6 top-1/2 -translate-y-1/2">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span className="sr-only">Enregistrement de la préférence…</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div className="flex items-center gap-3">
              <Smartphone className="h-5 w-5 text-muted-foreground" />
              <div>
                <Label htmlFor="notif-push">Push</Label>
                <p className="text-sm text-muted-foreground">
                  Recevoir les notifications push
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={localPrefs.push ? 'default' : 'secondary'} className="text-xs">
                {localPrefs.push ? 'Activé' : 'Désactivé'}
              </Badge>
              <div className="relative">
                <Switch
                  id="notif-push"
                  checked={localPrefs.push}
                  onCheckedChange={(v) => handlePreferenceChange('push', v)}
                  disabled={isUpdating.push}
                />
                {isUpdating.push && (
                  <span role="status" className="absolute -right-6 top-1/2 -translate-y-1/2">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span className="sr-only">Enregistrement de la préférence…</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Push Notifications Browser */}
          {isSupported && (
            <div className="mt-6 p-4 border rounded-lg bg-muted/50">
              <div className="flex items-start gap-3 mb-4">
                <BellRing className="h-5 w-5 text-primary mt-1" />
                <div className="flex-1">
                  <Label className="text-base">Notifications Push Navigateur</Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    Recevez des notifications même quand l'application est fermée.
                    Vous devez autoriser les notifications dans votre navigateur.
                  </p>
                </div>
              </div>
              <Button
                onClick={isSubscribed ? unsubscribe : subscribe}
                disabled={isPushLoading}
                variant={isSubscribed ? 'outline' : 'default'}
                className="w-full"
              >
                {isPushLoading
                  ? 'Chargement...'
                  : isSubscribed
                    ? 'Désactiver les notifications push'
                    : 'Activer les notifications push'
                }
              </Button>
              {isSubscribed && (
                <>
                  <p className="text-xs text-muted-foreground mt-2 text-center">
                    ✓ Les notifications push sont activées
                  </p>
                  <Button onClick={handleTestPush} disabled={isSendingTest} variant="secondary" className="w-full mt-3">
                    {isSendingTest ? 'Envoi…' : 'Envoyer une notification de test'}
                  </Button>
                </>
              )}
            </div>
          )}
          {iosInstallHint && (
            <div className="mt-6 p-4 border rounded-lg bg-muted/50" role="note">
              <Label className="text-base">Notifications sur iPhone ou iPad</Label>
              <p className="text-sm text-muted-foreground mt-1">
                Safari ne propose les notifications qu’à l’application installée : touchez Partager → « Sur l’écran
                d’accueil », ouvrez DomiCares depuis l’icône, puis activez les notifications ici (iOS 16.4 ou plus récent).
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AlertDialog pour supprimer une notification */}
      <AlertDialog open={!!notificationToDelete} onOpenChange={() => setNotificationToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette notification ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. La notification sera définitivement supprimée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteNotification}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteNotification.isPending ? 'Suppression...' : 'Supprimer'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
