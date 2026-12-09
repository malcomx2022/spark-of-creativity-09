import { Calendar, DollarSign, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { CoachStats } from '@/hooks/useCoachStats';

interface CoachStatsCardsProps {
  /** `GET /stats/coach` ; absent pendant le chargement ou en cas d'erreur. */
  stats: CoachStats | undefined;
}

/** Indicateurs du tableau de bord coach (document 15 §62) : valeurs de l'API, aucun taux recalculé ici. */
export function CoachStatsCards({ stats }: CoachStatsCardsProps) {
  const value = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString('fr-FR'));
  const upcoming = stats ? stats.upcomingSessions + stats.upcomingAppointments : undefined;
  const commissionPercent = stats ? Math.round((1 - stats.revenueRate) * 1000) / 10 : undefined;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <Card className="shadow-medical">
        <CardHeader className="pb-3">
          <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
            Séances à venir
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <span className="text-3xl font-bold">{value(upcoming)}</span>
              {stats && (
                <p className="text-xs text-muted-foreground mt-1">
                  {stats.upcomingSessions} séances + {stats.upcomingAppointments} RDV
                </p>
              )}
            </div>
            <Calendar className="h-8 w-8 text-primary" />
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-medical">
        <CardHeader className="pb-3">
          <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
            Participants totaux
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <span className="text-3xl font-bold">{value(stats?.totalParticipants)}</span>
            <Users className="h-8 w-8 text-secondary" />
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-medical">
        <CardHeader className="pb-3">
          <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
            Revenus nets
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              {!stats ? (
                <span className="text-3xl font-bold">—</span>
              ) : stats.totalRevenue > 0 ? (
                <>
                  <span className="text-3xl font-bold">{value(stats.totalRevenue)} FCFA</span>
                  <p className="text-xs text-muted-foreground mt-1">
                    Séances terminées + consultations, après {commissionPercent} % de commission
                  </p>
                </>
              ) : (
                <span className="text-2xl text-muted-foreground">Aucun revenu</span>
              )}
            </div>
            <DollarSign className="h-8 w-8 text-green-500" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
