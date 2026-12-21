import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DollarSign, Download, TrendingUp, Wallet, Clock, FileText, Calendar, Users } from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, onTableChange } from "@/lib/api";
import { format, subMonths, startOfMonth } from "date-fns";
import { fr } from "date-fns/locale";
import type { jsPDF } from "jspdf";
import { loadPdf } from "@/lib/pdf";
import { LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { formatAmount, PAYOUT_STATUS_LABELS } from "@/lib/payment-config";
import logoImage from "@/assets/logo-full.png";
import QRCode from "qrcode";
import { SUPPORT_EMAIL } from '@/lib/contact';
import { EARNED_PAYMENT_STATUSES, withoutRefunds } from '@/lib/payment-earnings';
import { Illustration } from "@/components/Illustration";
import emptyPaymentsIllustration from "@/assets/illustrations/vide-paiements.svg";

/** Taille maximale d'une page de `GET /group-sessions/coach` et nombre de pages lues (2 000 séances). */
const SESSIONS_PAGE_SIZE = 100;
const MAX_SESSION_PAGES = 20;

interface CoachPayoutsSectionProps {
  coachId: string;
  coachName: string;
}

type PractitionerBalance = {
  balance_available: number;
  balance_pending: number;
  balance_on_hold: number;
  currency: string;
  last_payout_at: string | null;
};

type PractitionerPayoutRow = {
  id: string;
  practitioner_id: string;
  amount: number;
  currency: string | null;
  status: string | null;
  payment_method?: string | null;
  description?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  fedapay_transfer_id?: string | null;
  failure_reason?: string | null;
  processed_at?: string | null;
  sent_at?: string | null;
  completed_at?: string | null;
  created_at: string;
};

type PaymentWithAppointment = {
  id: string;
  amount: number;
  commission_amount: number | null;
  fees_amount: number | null;
  net_amount: number | null;
  refunded_amount?: number | null;
  net_refunded?: number | null;
  status: string;
  payout_status: string | null;
  created_at: string;
  appointment_id: string;
  patient_id: string;
  currency: string;
  payer_name: string | null;
};

type GroupSessionPayment = {
  id: string;
  session_id: string;
  session_name: string;
  patient_id: string;
  payment_status: string;
  joined_at: string;
  price_per_person: number;
  scheduled_date: string;
  // Données du paiement depuis la table payments
  payment_id: string | null;
  amount: number;
  commission_amount: number;
  net_amount: number;
  payout_status: string | null;
};

// La commission est configurée en base (system_config) et calculée par l'edge function

export default function CoachPayoutsSection({ coachId, coachName }: CoachPayoutsSectionProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [balanceUpdate, setBalanceUpdate] = useState<string | null>(null);
  const [periodFilter, setPeriodFilter] = useState<'all' | '3months' | '6months' | '12months'>('all');

  // Fetch coach balance
  const { data: balance, isLoading: balanceLoading } = useQuery({
    queryKey: ["coach-balance", coachId],
    queryFn: async () => {
      // Solde recalculé par l'API (GET /finance/me/balance)
      return api.get<PractitionerBalance>('/finance/me/balance');
    },
  });

  // Realtime updates for balance
  useEffect(() => {
    if (!coachId) return;

    // Temps réel : solde, reversements, paiements et séances du coach
    const off = onTableChange(['practitioner_balances', 'practitioner_payouts', 'payments', 'group_sessions', 'group_session_participants'], (event) => {
      queryClient.invalidateQueries({ queryKey: ['coach-balance', coachId] });
      queryClient.invalidateQueries({ queryKey: ['coach-appointment-payments', coachId] });
      queryClient.invalidateQueries({ queryKey: ['coach-group-payments', coachId] });
      queryClient.invalidateQueries({ queryKey: ['coach-payouts', coachId] });

      if (event.table === 'practitioner_balances' && event.op === 'UPDATE') {
        api.get<PractitionerBalance>('/finance/me/balance')
          .then((newBalance) => setBalanceUpdate(`Nouveau solde: ${formatAmount(newBalance.balance_available)} XOF`))
          .catch(() => undefined);
      }
    });

    return off;
  }, [coachId, queryClient]);

  useEffect(() => {
    if (balanceUpdate) {
      toast({
        title: "Balance mise à jour",
        description: balanceUpdate,
      });
      setBalanceUpdate(null);
    }
  }, [balanceUpdate, toast]);

  // Calculate date filter
  const dateFilter = useMemo(() => {
    if (periodFilter === 'all') return null;
    const months = periodFilter === '3months' ? 3 : periodFilter === '6months' ? 6 : 12;
    return subMonths(new Date(), months).toISOString();
  }, [periodFilter]);

  // Fetch individual appointment payments
  const { data: appointmentPayments = [], isLoading: paymentsLoading } = useQuery({
    queryKey: ["coach-appointment-payments", coachId, dateFilter],
    queryFn: async () => {
      // GET /payments : paiements des rendez-vous du coach (les séances de groupe sont traitées ci-dessous)
      const rows = await api.get<(PaymentWithAppointment & { appointment_practitioner_id?: string | null })[]>('/payments', { query: { status: EARNED_PAYMENT_STATUSES, limit: 200 } });
      return rows
        .filter((p) => p.appointment_practitioner_id === coachId && !p.appointment_id?.startsWith('group_session_'))
        .map(withoutRefunds)
        .filter((p) => !dateFilter || p.created_at >= dateFilter);
    },
  });

  // Fetch group session payments from payments table (same as appointments)
  const { data: groupSessionPayments = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ["coach-group-payments", coachId, dateFilter],
    queryFn: async () => {
      // Séances du coach (GET /group-sessions/coach) puis paiements associés (GET /payments)
      // Document 15 §93 : toutes les pages de séances (100 par page, de la plus récente à la plus ancienne).
      // Avec la seule première page, les paiements des séances plus anciennes que les 100 dernières
      // (séances futures comprises) étaient écartés des revenus du coach.
      type CoachSession = { id: string; session_name: string; price_per_person: number; scheduled_date: string };
      const sessions: CoachSession[] = [];
      for (let page = 0; page < MAX_SESSION_PAGES; page++) {
        const { data, count } = await api.get<{ data: CoachSession[]; count: number }>('/group-sessions/coach', { query: { page, limit: SESSIONS_PAGE_SIZE } });
        sessions.push(...data);
        if (data.length < SESSIONS_PAGE_SIZE || sessions.length >= count) break;
      }
      if (sessions.length === 0) return [];

      const sessionIds = sessions.map(s => s.id);
      const payments = await api.get<{ id: string; appointment_id: string; patient_id: string; status: string; created_at: string; amount: number; commission_amount: number | null; net_amount: number | null; refunded_amount?: number | null; net_refunded?: number | null; payout_status: string | null }[]>('/payments', { query: { status: EARNED_PAYMENT_STATUSES, limit: 200 } })
        .then((rows) => rows.map(withoutRefunds));

      // Filter payments that are for group sessions of this coach
      const groupPayments = payments.filter(p => {
        if (!p.appointment_id?.startsWith('group_session_')) return false;
        if (dateFilter && p.created_at < dateFilter) return false;
        // appointment_id = group_session_{session_id}_{participant_id}
        return sessionIds.some(id => p.appointment_id.includes(id));
      });

      // Map payments with session info
      return groupPayments.map(payment => {
        // Extract session_id from appointment_id
        const matchingSession = sessions.find(s => payment.appointment_id.includes(s.id));
        return {
          id: payment.id,
          session_id: matchingSession?.id || '',
          session_name: matchingSession?.session_name || 'Séance',
          patient_id: payment.patient_id,
          payment_status: payment.status,
          joined_at: payment.created_at,
          price_per_person: matchingSession?.price_per_person || payment.amount,
          scheduled_date: matchingSession?.scheduled_date || '',
          // Real payment data from database
          payment_id: payment.id,
          amount: payment.amount,
          commission_amount: payment.commission_amount || 0,
          net_amount: payment.net_amount || 0,
          payout_status: payment.payout_status,
        };
      }) as GroupSessionPayment[];
    },
  });

  // Fetch payouts history
  const { data: payouts = [], isLoading: payoutsLoading } = useQuery({
    queryKey: ["coach-payouts", coachId, dateFilter],
    queryFn: async () => {
      const rows = await api.get<PractitionerPayoutRow[]>('/finance/me/payouts', { query: { page: 0, limit: 100 } });
      return rows.filter((p) => !dateFilter || p.created_at >= dateFilter);
    },
  });

  // Calculate combined statistics
  const stats = useMemo(() => {
    // Appointments revenue
    const appointmentStats = appointmentPayments.reduce((acc, payment) => ({
      totalRevenue: acc.totalRevenue + (payment.amount || 0),
      totalCommissions: acc.totalCommissions + (payment.commission_amount || 0),
      totalNet: acc.totalNet + (payment.net_amount || 0),
      count: acc.count + 1,
    }), { totalRevenue: 0, totalCommissions: 0, totalNet: 0, count: 0 });

    // Group sessions revenue - using real values from payments table
    const sessionStats = groupSessionPayments.reduce((acc, payment) => ({
      totalRevenue: acc.totalRevenue + (payment.amount || 0),
      totalCommissions: acc.totalCommissions + (payment.commission_amount || 0),
      totalNet: acc.totalNet + (payment.net_amount || 0),
      count: acc.count + 1,
    }), { totalRevenue: 0, totalCommissions: 0, totalNet: 0, count: 0 });

    return {
      appointments: appointmentStats,
      sessions: sessionStats,
      combined: {
        totalRevenue: appointmentStats.totalRevenue + sessionStats.totalRevenue,
        totalCommissions: appointmentStats.totalCommissions + sessionStats.totalCommissions,
        totalNet: appointmentStats.totalNet + sessionStats.totalNet,
        count: appointmentStats.count + sessionStats.count,
      }
    };
  }, [appointmentPayments, groupSessionPayments]);

  // Prepare chart data
  const revenueChartData = useMemo(() => {
    const monthlyData: Record<string, { month: string; date: Date; appointments: number; sessions: number }> = {};
    
    // Add appointment payments
    appointmentPayments.forEach(payment => {
      const date = new Date(payment.created_at);
      const monthKey = format(date, "yyyy-MM");
      const monthLabel = format(date, "MMM yyyy", { locale: fr });
      
      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          month: monthLabel,
          date: startOfMonth(date),
          appointments: 0,
          sessions: 0,
        };
      }
      
      monthlyData[monthKey].appointments += payment.net_amount || 0;
    });

    // Add group session payments
    groupSessionPayments.forEach(payment => {
      const date = new Date(payment.joined_at || payment.scheduled_date);
      const monthKey = format(date, "yyyy-MM");
      const monthLabel = format(date, "MMM yyyy", { locale: fr });
      
      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          month: monthLabel,
          date: startOfMonth(date),
          appointments: 0,
          sessions: 0,
        };
      }
      
      // Use real net_amount from payments table
      monthlyData[monthKey].sessions += payment.net_amount || 0;
    });
    
    return Object.values(monthlyData).sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [appointmentPayments, groupSessionPayments]);

  // Pie chart data
  const pieChartData = useMemo(() => {
    const data = [];
    if (stats.appointments.totalNet > 0) {
      data.push({ name: 'Rendez-vous', value: stats.appointments.totalNet });
    }
    if (stats.sessions.totalNet > 0) {
      data.push({ name: 'Séances groupe', value: stats.sessions.totalNet });
    }
    return data;
  }, [stats]);

  const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444"];

  const getPayoutStatusBadge = (status: string) => {
    const config: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
      pending: { variant: "secondary", label: "En attente" },
      held: { variant: "outline", label: "En rétention" },
      ready: { variant: "default", label: "Prêt" },
      paid: { variant: "default", label: "Versé" },
      planned: { variant: "secondary", label: "Planifié" },
      sent: { variant: "outline", label: "En cours de versement" },
      completed: { variant: "default", label: "Complété" },
      failed: { variant: "destructive", label: "Échoué" },
    };
    const { variant, label } = config[status] || config.pending;
    return <Badge variant={variant}>{label}</Badge>;
  };

  const exportToPDF = async () => {
    try {
      const { jsPDF, autoTable } = await loadPdf();
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      
      // Generate secure hash
      const timestamp = new Date().toISOString();
      const dataToHash = `${coachId}-${timestamp}-${stats.combined.totalNet}`;
      const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dataToHash));
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16).toUpperCase();
      
      // Generate QR code
      const verificationUrl = `${window.location.origin}/verify-report/${hashHex}`;
      const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, { width: 60, margin: 1 });
      
      // Add logo
      const img = new Image();
      img.src = logoImage;
      await new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      });
      
      try {
        // Logo complet dans le cadre 40 × 15 mm, proportions conservées (document 15 §107).
        const logoHeight = 15;
        const logoWidth = img.naturalHeight > 0 ? Math.min(40, (img.naturalWidth / img.naturalHeight) * logoHeight) : 40;
        doc.addImage(img, 'PNG', 14, 10, logoWidth, logoHeight);
      } catch {
        doc.setFontSize(16);
        doc.setTextColor(0, 102, 204);
        doc.text("DOMICARES", 14, 20);
      }
      
      // Company info
      doc.setFontSize(8);
      doc.setTextColor(100);
      doc.text("Domicares - Coaching Sportif", 60, 12);
      doc.text("Cotonou, Bénin", 60, 16);
      doc.text(SUPPORT_EMAIL, 60, 20);
      
      // QR Code
      doc.addImage(qrCodeDataUrl, 'PNG', pageWidth - 35, 8, 25, 25);
      
      // Title
      doc.setFontSize(16);
      doc.setTextColor(0);
      doc.text("Rapport de Revenus - Coach", 14, 42);
      doc.setFontSize(11);
      doc.text(coachName, 14, 48);
      
      // Date and verification code
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Généré le ${format(new Date(), "dd MMMM yyyy 'à' HH:mm", { locale: fr })}`, 14, 54);
      doc.text(`Code: ${hashHex}`, 14, 59);
      
      // Separator line
      doc.setDrawColor(200);
      doc.line(14, 64, pageWidth - 14, 64);
      
      // Balance summary
      doc.setFontSize(12);
      doc.setTextColor(0);
      doc.text("Résumé Financier", 14, 74);
      
      doc.setFontSize(10);
      doc.text(`Solde disponible: ${formatAmount(balance?.balance_available || 0)}`, 14, 82);
      doc.text(`En rétention: ${formatAmount(balance?.balance_on_hold || 0)}`, 14, 88);
      
      doc.text(`Revenus RDV: ${formatAmount(stats.appointments.totalNet)}`, 100, 82);
      doc.text(`Revenus séances: ${formatAmount(stats.sessions.totalNet)}`, 100, 88);
      doc.text(`Total net: ${formatAmount(stats.combined.totalNet)}`, 100, 94);
      
      let currentY = 105;

      // Group sessions table
      if (groupSessionPayments.length > 0) {
        doc.setFontSize(12);
        doc.text("Paiements Séances de Groupe", 14, currentY);
        
        autoTable(doc, {
          startY: currentY + 5,
          head: [["Date", "Séance", "Montant", "Commission", "Net"]],
          body: groupSessionPayments.slice(0, 30).map(payment => [
            format(new Date(payment.joined_at || payment.scheduled_date), "dd/MM/yyyy", { locale: fr }),
            payment.session_name,
            formatAmount(payment.amount),
            `-${formatAmount(payment.commission_amount)}`,
            formatAmount(payment.net_amount),
          ]),
          styles: { fontSize: 8 },
          headStyles: { fillColor: [59, 130, 246] },
        });
        currentY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY + 10 || currentY + 50;
      }

      // Appointment payments table
      if (appointmentPayments.length > 0 && currentY < 220) {
        doc.setFontSize(12);
        doc.text("Paiements Rendez-vous", 14, currentY);
        
        autoTable(doc, {
          startY: currentY + 5,
          head: [["Date", "Patient", "Montant", "Commission", "Net", "Statut"]],
          body: appointmentPayments.slice(0, 20).map(payment => [
            format(new Date(payment.created_at), "dd/MM/yyyy", { locale: fr }),
            payment.payer_name || "Patient",
            formatAmount(payment.amount),
            `-${formatAmount(payment.commission_amount || 0)}`,
            formatAmount(payment.net_amount || 0),
            PAYOUT_STATUS_LABELS[payment.payout_status as keyof typeof PAYOUT_STATUS_LABELS] || "En attente",
          ]),
          styles: { fontSize: 8 },
          headStyles: { fillColor: [16, 185, 129] },
        });
      }
      
      // Footer
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text("Document généré automatiquement par Domicares", 14, pageHeight - 15);
      doc.text(`Vérification: ${hashHex}`, 14, pageHeight - 10);
      
      doc.save(`rapport-revenus-coach-${format(new Date(), "yyyy-MM-dd")}.pdf`);
      
      toast({
        title: "Export réussi",
        description: "Le rapport PDF a été téléchargé.",
      });
    } catch (error) {
      console.error('PDF export error:', error);
      toast({
        title: "Erreur d'export",
        description: "Impossible de générer le PDF",
        variant: "destructive",
      });
    }
  };

  const isLoading = balanceLoading || paymentsLoading || sessionsLoading || payoutsLoading;

  return (
    <div className="space-y-6">
      {/* Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Période:</span>
          <div className="flex gap-1 flex-wrap">
            {[
              { value: 'all', label: 'Tout' },
              { value: '3months', label: '3 mois' },
              { value: '6months', label: '6 mois' },
              { value: '12months', label: '12 mois' },
            ].map((option) => (
              <Button
                key={option.value}
                variant={periodFilter === option.value ? "default" : "outline"}
                size="sm"
                onClick={() => setPeriodFilter(option.value as typeof periodFilter)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>
        <Button onClick={exportToPDF} variant="outline">
          <Download className="h-4 w-4 mr-2" />
          Exporter en PDF
        </Button>
      </div>

      {/* Balance Overview */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wallet className="h-4 w-4" />
              Solde disponible
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              {isLoading ? "..." : formatAmount(balance?.balance_available || 0)}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4" />
              En rétention
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              {isLoading ? "..." : formatAmount(balance?.balance_on_hold || 0)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="h-4 w-4" />
              Revenus séances
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {isLoading ? "..." : formatAmount(stats.sessions.totalNet)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.sessions.count} paiement{stats.sessions.count > 1 ? 's' : ''}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Total net
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {isLoading ? "..." : formatAmount(stats.combined.totalNet)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Commission: {formatAmount(stats.combined.totalCommissions)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      {(revenueChartData.length > 0 || pieChartData.length > 0) && (
        <div className="grid gap-6 md:grid-cols-2">
          {revenueChartData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Évolution des revenus</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={revenueChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`} />
                    <Tooltip 
                      formatter={(value: number) => formatAmount(value)}
                      labelStyle={{ fontWeight: 'bold' }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="sessions" name="Séances" stroke="#3b82f6" strokeWidth={2} />
                    <Line type="monotone" dataKey="appointments" name="RDV" stroke="#10b981" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {pieChartData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Répartition des revenus</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {pieChartData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatAmount(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Payment History Tabs */}
      <Tabs defaultValue="sessions" className="space-y-4">
        {/* Onglets défilants sur mobile (trois libellés avec compteur dépassaient 390 px) */}
        <div className="overflow-x-auto">
          <TabsList className="min-w-max">
            <TabsTrigger value="sessions" className="gap-2">
              <Users className="h-4 w-4" />
              Séances de groupe ({groupSessionPayments.length})
            </TabsTrigger>
            <TabsTrigger value="appointments" className="gap-2">
              <FileText className="h-4 w-4" />
              Rendez-vous ({appointmentPayments.length})
            </TabsTrigger>
            <TabsTrigger value="payouts" className="gap-2">
              <DollarSign className="h-4 w-4" />
              Reversements ({payouts.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="sessions">
          <Card>
            <CardHeader>
              <CardTitle>Paiements des séances de groupe</CardTitle>
              <CardDescription>
                Revenus des participants aux séances de coaching collectif
              </CardDescription>
            </CardHeader>
            <CardContent>
              {groupSessionPayments.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Illustration src={emptyPaymentsIllustration} className="mb-3 w-24 sm:w-28" />
                  Aucun paiement de séance de groupe
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Séance</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead className="text-right">Commission</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupSessionPayments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          {format(new Date(payment.joined_at || payment.scheduled_date), "dd/MM/yyyy", { locale: fr })}
                        </TableCell>
                        <TableCell className="font-medium">{payment.session_name}</TableCell>
                        <TableCell className="text-right">{formatAmount(payment.amount)}</TableCell>
                        <TableCell className="text-right text-muted-foreground">-{formatAmount(payment.commission_amount)}</TableCell>
                        <TableCell className="text-right font-medium text-green-600">{formatAmount(payment.net_amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appointments">
          <Card>
            <CardHeader>
              <CardTitle>Paiements des rendez-vous individuels</CardTitle>
              <CardDescription>
                Revenus des consultations et séances individuelles
              </CardDescription>
            </CardHeader>
            <CardContent>
              {appointmentPayments.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Illustration src={emptyPaymentsIllustration} className="mb-3 w-24 sm:w-28" />
                  Aucun paiement de rendez-vous individuel
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                      <TableHead>Statut versement</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {appointmentPayments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          {format(new Date(payment.created_at), "dd/MM/yyyy", { locale: fr })}
                        </TableCell>
                        <TableCell className="font-medium">{payment.payer_name || "Patient"}</TableCell>
                        <TableCell className="text-right">{formatAmount(payment.amount)}</TableCell>
                        <TableCell className="text-right font-medium text-green-600">
                          {formatAmount(payment.net_amount || 0)}
                        </TableCell>
                        <TableCell>{getPayoutStatusBadge(payment.payout_status || 'pending')}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payouts">
          <Card>
            <CardHeader>
              <CardTitle>Historique des reversements</CardTitle>
              <CardDescription>
                Détails des versements effectués sur votre compte
              </CardDescription>
            </CardHeader>
            <CardContent>
              {payouts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Illustration src={emptyPaymentsIllustration} className="mb-3 w-24 sm:w-28" />
                  Aucun reversement effectué
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Période</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead>Méthode</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payouts.map((payout) => (
                      <TableRow key={payout.id}>
                        <TableCell>
                          {format(new Date(payout.created_at!), "dd/MM/yyyy", { locale: fr })}
                        </TableCell>
                        <TableCell>
                          {payout.period_start && payout.period_end 
                            ? `${format(new Date(payout.period_start), "dd/MM", { locale: fr })} - ${format(new Date(payout.period_end), "dd/MM/yyyy", { locale: fr })}`
                            : "N/A"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatAmount(payout.amount)}
                        </TableCell>
                        <TableCell>{payout.payment_method}</TableCell>
                        <TableCell>{getPayoutStatusBadge(payout.status || 'pending')}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
