import type { Appointment } from "@/types/appointment";
import { useState, useMemo } from "react";
import { CardDescription, Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppointmentCard } from "@/components/AppointmentCard";
import { PractitionerStatusControl } from "@/components/PractitionerStatusControl";
import { Illustration } from "@/components/Illustration";
import emptyAppointmentsIllustration from "@/assets/illustrations/vide-rendez-vous.svg";

interface AppointmentsTabProps {
  appointments: Appointment[];
  isLoadingAppointments: boolean;
  processingAppointment: string | null;
  onAcceptAppointment: (id: string) => void;
  onRejectAppointment: (id: string) => void;
  /** Document 15 §101 : actions d'un rendez-vous confirmé, comme dans l'espace praticien. */
  onCompleteAppointment?: (id: string) => void;
  onCancelAppointment?: (id: string) => void;
}

export default function AppointmentsTab({
  appointments,
  isLoadingAppointments,
  processingAppointment,
  onAcceptAppointment,
  onRejectAppointment,
  onCompleteAppointment,
  onCancelAppointment,
}: AppointmentsTabProps) {
  const [completedLimit, setCompletedLimit] = useState(5);

  // Memoize categorized appointments
  const categorizedAppointments = useMemo(() => ({
    pending: appointments?.filter(a => a.status === 'pending' || a.status === 'awaiting_practitioner') || [],
    confirmed: appointments?.filter(a => a.status === 'confirmed' || a.status === 'in-progress') || [],
    // Terminées : confirmées par le client, ou en attente de sa confirmation (après « Terminer », document 15 §51).
    completed: appointments?.filter(a => a.status === 'completed' || a.status === 'awaiting_confirmation') || [],
  }), [appointments]);

  if (isLoadingAppointments) {
    return (
      <div role="status" className="text-center py-12">
        <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-muted-foreground">Chargement des rendez-vous...</p>
      </div>
    );
  }

  const totalAppointments = appointments?.length || 0;
  const hasAppointments = totalAppointments > 0;

  if (!hasAppointments) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Illustration src={emptyAppointmentsIllustration} className="mb-4" />
          <p className="text-muted-foreground">
            Aucun rendez-vous pour le moment
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold mb-2">Rendez-vous individuels</h2>
        <CardDescription>Gérez vos consultations et coachings individuels</CardDescription>
      </div>

      {/* Rendez-vous en attente */}
      {categorizedAppointments.pending.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">En attente de validation</h3>
          <div className="grid gap-4">
            {categorizedAppointments.pending.map((appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                userRole="practitioner"
                onConfirm={() => onAcceptAppointment(appointment.id)}
                onReject={() => onRejectAppointment(appointment.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Rendez-vous confirmés */}
      {categorizedAppointments.confirmed.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Confirmés</h3>
          <div className="grid gap-4">
            {categorizedAppointments.confirmed.map((appointment) => (
              <div key={appointment.id} className="space-y-3">
                <AppointmentCard
                  appointment={appointment}
                  userRole="practitioner"
                  onComplete={onCompleteAppointment}
                  onCancel={onCancelAppointment}
                  disabled={processingAppointment === appointment.id}
                />
                <PractitionerStatusControl
                  appointmentId={appointment.id}
                  currentStatus={appointment.practitionerStatus ?? 'assigned'}
                  patientName={appointment.patientName}
                  patientAddress={appointment.address}
                  appointmentTime={appointment.time}
                  reportHint={false}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rendez-vous terminés */}
      {categorizedAppointments.completed.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Terminés</h3>
            <p className="text-sm text-muted-foreground">
              Affichage {Math.min(completedLimit, categorizedAppointments.completed.length)} sur {categorizedAppointments.completed.length} consultations
            </p>
          </div>
          <div className="grid gap-4">
            {categorizedAppointments.completed
              .slice(0, completedLimit)
              .map((appointment) => (
                <AppointmentCard
                  key={appointment.id}
                  appointment={appointment}
                  userRole="practitioner"
                />
              ))}
          </div>
          {completedLimit < categorizedAppointments.completed.length && (
            <Button
              variant="outline"
              onClick={() => setCompletedLimit(prev => prev + 5)}
              className="w-full"
            >
              Voir plus
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
