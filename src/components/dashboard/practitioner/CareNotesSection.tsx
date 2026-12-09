import { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { FileText, Share2, HelpCircle, Info, Eye } from "lucide-react";
import { CareNoteDetailDialog } from '../CareNoteDetailDialog';
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { usePractitionerAppointments } from '@/hooks/useAppointments';
import { useCareNoteByAppointment, useCreateCareNote, useUpdateCareNote, useShareCareNote, useCareNotes, type CareNote, type CareNoteWithAppointment } from '@/hooks/useCareNotes';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { errorMessage } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { CareNotesConfirmDialog } from './CareNotesConfirmDialog';
import { PRESSABLE_FOCUS, pressableProps } from '@/lib/pressable';

const EMPTY_SOAP = { subjective: '', objective: '', assessment: '', plan: '' };

/** Statuts d'une consultation terminée que l'API accepte de documenter (`createCareNote`). */
const DOCUMENTABLE_STATUSES = new Set(['completed', 'awaiting_confirmation']);

interface CareNotesSectionProps {
  /** Fiche praticien déjà chargée par le tableau de bord (l'API déduit le praticien du jeton). */
  practitionerId: string;
}

export default function CareNotesSection({ practitionerId }: CareNotesSectionProps) {
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);
  const [shareWithPatient, setShareWithPatient] = useState(false);
  const [notesLimit, setNotesLimit] = useState(10);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [selectedNoteForDetail, setSelectedNoteForDetail] = useState<CareNoteWithAppointment | null>(null);
  const [formData, setFormData] = useState(EMPTY_SOAP);
  // Document 15 §48 : le formulaire n'est rempli qu'une fois par consultation choisie ; un rechargement
  // de la note (partage, autre onglet) ne doit pas effacer la saisie en cours.
  const loadedAppointmentId = useRef<string | null>(null);

  const { data: appointmentsResult, isLoading: appointmentsLoading } = usePractitionerAppointments(practitionerId, 0, 100);
  const appointments = useMemo(() => appointmentsResult?.data || [], [appointmentsResult?.data]);
  const completedAppointments = useMemo(
    () => appointments.filter(a => DOCUMENTABLE_STATUSES.has(a.status)),
    [appointments],
  );
  const selectedAppointment = completedAppointments.find((apt) => apt.id === selectedAppointmentId);

  const { data: currentNote, isSuccess: currentNoteLoaded } = useCareNoteByAppointment(selectedAppointmentId || undefined);
  const { data: allNotes = [] } = useCareNotes(practitionerId);
  // Badge de chaque consultation d'après sa propre note (et non celle de la consultation sélectionnée).
  const noteByAppointment = useMemo(() => new Map(allNotes.map((note) => [note.appointment_id, note])), [allNotes]);
  const alreadyShared = currentNote?.shared_with_patient ?? false;

  const handleViewNoteDetail = (note: CareNoteWithAppointment) => {
    setSelectedNoteForDetail(note);
    setShowDetailDialog(true);
  };
  const createNote = useCreateCareNote();
  const updateNote = useUpdateCareNote();
  const shareNote = useShareCareNote();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!selectedAppointmentId) {
      loadedAppointmentId.current = null;
      setFormData(EMPTY_SOAP);
      setShareWithPatient(false);
      return;
    }
    if (!currentNoteLoaded || loadedAppointmentId.current === selectedAppointmentId) return;
    loadedAppointmentId.current = selectedAppointmentId;
    setFormData({
      subjective: currentNote?.subjective || '',
      objective: currentNote?.objective || '',
      assessment: currentNote?.assessment || '',
      plan: currentNote?.plan || '',
    });
    setShareWithPatient(currentNote?.shared_with_patient ?? false);
  }, [currentNote, currentNoteLoaded, selectedAppointmentId]);

  const handleSelectAppointment = (appointmentId: string) => {
    setSelectedAppointmentId(appointmentId);
  };

  const persistNote = async (sharedWithPatient: boolean): Promise<CareNote> => {
    if (!selectedAppointmentId) {
      throw new Error('Aucun rendez-vous sélectionné');
    }

    const payload = {
      subjective: formData.subjective || null,
      objective: formData.objective || null,
      assessment: formData.assessment || null,
      plan: formData.plan || null,
      shared_with_patient: sharedWithPatient,
    };

    const note = currentNote
      ? await updateNote.mutateAsync({ id: currentNote.id, data: payload })
      // Le praticien est déduit du jeton par l'API
      : await createNote.mutateAsync({ appointment_id: selectedAppointmentId, ...payload });
    // Une seconde sauvegarde avant le rechargement doit modifier cette note, pas en recréer une (409).
    queryClient.setQueryData(['care-note', 'appointment', selectedAppointmentId], note);
    return note;
  };

  const handleSave = async () => {
    if (!selectedAppointmentId) return;
    // Partager notifie le patient : jamais sans la confirmation explicite.
    if (shareWithPatient && !alreadyShared) {
      setShowConfirmDialog(true);
      return;
    }

    try {
      await persistNote(shareWithPatient);
      toast({
        title: 'Note sauvegardée',
        description: 'La note de soin a été enregistrée avec succès.',
      });
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible de sauvegarder la note.'),
        variant: 'destructive',
      });
    }
  };

  const handleShare = () => {
    if (!selectedAppointmentId) {
      toast({
        title: 'Partage impossible',
        description: 'Veuillez sélectionner une consultation et vérifier votre session.',
        variant: 'destructive',
      });
      return;
    }

    setShowConfirmDialog(true);
  };
  
  const confirmShare = async () => {
    if (!selectedAppointmentId) return;

    setShowConfirmDialog(false);

    try {
      // ✅ CORRECTION P1-1: Persister le contenu AVANT le partage (l'API vérifie que le RDV appartient au praticien)
      const note = await persistNote(alreadyShared);

      // POST /care-notes/:id/share : notification in-app + message au patient, journal de partage côté API
      const shared = await shareNote.mutateAsync(note.id);

      // ✅ CORRECTION P1-1: Mettre à jour l'état APRÈS succès du partage
      setShareWithPatient(true);
      queryClient.setQueryData(['care-note', 'appointment', selectedAppointmentId], shared);

      toast({
        title: 'Note partagée',
        description: 'Le patient a été notifié de la note de soin.',
      });
    } catch (error) {
      toast({
        title: 'Erreur lors du partage',
        description: errorMessage(error, 'Impossible de partager la note pour le moment.'),
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Liste des RDV avec notes */}
      <Card>
        <CardHeader>
          <CardTitle>Rendez-vous récents</CardTitle>
          <CardDescription>Gérez les notes de soin pour chaque visite</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
          {appointmentsLoading ? (
              <p className="text-muted-foreground text-center py-4">
                Chargement des consultations...
              </p>
            ) : completedAppointments.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">
                Aucune consultation terminée ({appointments.length} rendez-vous au total)
              </p>
            ) : (
              completedAppointments.slice(0, notesLimit).map((apt) => (
                <div
                  key={apt.id}
                  {...pressableProps(() => handleSelectAppointment(apt.id), { pressed: selectedAppointmentId === apt.id })}
                  className={`flex items-center justify-between gap-3 p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors ${PRESSABLE_FOCUS} ${
                    selectedAppointmentId === apt.id ? 'bg-primary/5 border-primary' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium break-words">{apt.patientName}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(apt.date).toLocaleDateString('fr-FR')} • {apt.specialty}
                    </p>
                  </div>
                  <Badge variant={noteByAppointment.has(apt.id) ? 'default' : 'secondary'}>
                    {noteByAppointment.has(apt.id) ? 'Note complétée' : 'Sans note'}
                  </Badge>
                </div>
              ))
            )}
            {completedAppointments.length > notesLimit && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setNotesLimit(prev => prev + 10)}
              >
                Voir plus ({completedAppointments.length - notesLimit} consultations restantes)
              </Button>
            )}
            {completedAppointments.length > 0 && (
              <p className="text-sm text-center text-muted-foreground">
                Affichage {Math.min(notesLimit, completedAppointments.length)} sur {completedAppointments.length} consultations
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Formulaire SOAP */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle>
                <div className="flex items-center gap-2">
                  Note de soin (Format SOAP)
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button type="button" aria-label="Quand utiliser les notes SOAP ?" className={`rounded-sm text-muted-foreground cursor-help ${PRESSABLE_FOCUS}`}>
                          <HelpCircle className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs" side="right">
                        <div className="space-y-2">
                          <p className="font-semibold">Quand utiliser les Notes SOAP ?</p>
                          <ul className="list-disc list-inside space-y-1 text-sm">
                            <li>Suivis rapides et consultations de routine</li>
                            <li>Notes cliniques quotidiennes</li>
                            <li>Documentation structurée mais concise</li>
                            <li>Partage rapide avec le patient</li>
                          </ul>
                          <div className="mt-3 p-2 bg-muted rounded text-xs">
                            <p className="font-semibold mb-1">Format SOAP :</p>
                            <p><strong>S</strong>ubjectif : Plaintes du patient</p>
                            <p><strong>O</strong>bjectif : Observations cliniques</p>
                            <p><strong>A</strong>nalyse : Diagnostic/Évaluation</p>
                            <p><strong>P</strong>lan : Traitement/Recommandations</p>
                          </div>
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
              </CardTitle>
              <CardDescription>Notes cliniques rapides au format SOAP • Subjectif, Objectif, Analyse, Plan</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="share">Partager avec le patient</Label>
              <Switch
                id="share"
                checked={shareWithPatient}
                onCheckedChange={setShareWithPatient}
                disabled={!selectedAppointmentId}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert className="mb-4">
            <Info className="h-4 w-4" />
            <AlertDescription>
              <strong>Notes SOAP</strong> : Pour suivis rapides et notes cliniques quotidiennes.
              Utilisez <strong>Rapports de Consultation</strong> pour documentations formelles (onglet séparé).
            </AlertDescription>
          </Alert>
          {!selectedAppointmentId ? (
            <div className="text-center py-8 text-muted-foreground">
              Sélectionnez une consultation pour créer ou modifier une note
            </div>
          ) : (
            <>
              <div>
                <Label htmlFor="subjective">Subjectif (S)</Label>
                <Textarea
                  id="subjective"
                  placeholder="Plaintes du patient, symptômes rapportés..."
                  rows={3}
                  value={formData.subjective}
                  onChange={(e) => setFormData({ ...formData, subjective: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="objective">Objectif (O)</Label>
                <Textarea
                  id="objective"
                  placeholder="Observations cliniques, mesures, examens..."
                  rows={3}
                  value={formData.objective}
                  onChange={(e) => setFormData({ ...formData, objective: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="assessment">Analyse (A)</Label>
                <Textarea
                  id="assessment"
                  placeholder="Diagnostic, évaluation de la situation..."
                  rows={3}
                  value={formData.assessment}
                  onChange={(e) => setFormData({ ...formData, assessment: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="plan">Plan (P)</Label>
                <Textarea
                  id="plan"
                  placeholder="Plan de traitement, recommandations, suivi..."
                  rows={3}
                  value={formData.plan}
                  onChange={(e) => setFormData({ ...formData, plan: e.target.value })}
                />
              </div>

              {alreadyShared && (
                <p className="text-sm text-muted-foreground">Cette note est déjà partagée avec le patient.</p>
              )}
              <div className="flex flex-wrap gap-2 pt-4">
                <Button
                  className="flex-1"
                  onClick={handleSave}
                  disabled={createNote.isPending || updateNote.isPending || shareNote.isPending}
                >
                  {createNote.isPending || updateNote.isPending ? 'Sauvegarde...' : 'Sauvegarder'}
                </Button>
                {shareWithPatient && !alreadyShared && (
                  <Button
                    variant="outline"
                    onClick={handleShare}
                    disabled={createNote.isPending || updateNote.isPending || shareNote.isPending}
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    Partager
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Liste des notes existantes */}
      {allNotes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Notes de soin enregistrées
            </CardTitle>
            <CardDescription>
              Cliquez sur une note pour voir les détails et la télécharger
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {allNotes.map((note) => (
                <div
                  key={note.id}
                  {...pressableProps(() => handleViewNoteDetail(note))}
                  aria-label={`Voir la note de soin de ${note.appointments?.patient_name || 'Patient'}${note.appointments?.date ? ` du ${format(new Date(note.appointments.date), 'PPP', { locale: fr })}` : ''}`}
                  className={`flex items-center justify-between gap-3 p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors ${PRESSABLE_FOCUS}`}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium break-words">{note.appointments?.patient_name || 'Patient'}</p>
                    <p className="text-sm text-muted-foreground">
                      {note.appointments?.date && format(new Date(note.appointments.date), 'PPP', { locale: fr })}
                      {note.appointments?.specialty && ` • ${note.appointments.specialty}`}
                    </p>
                    {note.assessment && (
                      <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
                        Analyse: {note.assessment}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {note.shared_with_patient && (
                      <Badge variant="secondary">Partagé</Badge>
                    )}
                    {/* Icône décorative : la ligne entière est le bouton (pas de rôles imbriqués). */}
                    <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <CareNotesConfirmDialog
        open={showConfirmDialog}
        onOpenChange={setShowConfirmDialog}
        onConfirm={confirmShare}
        patientName={selectedAppointment?.patientName || ''}
        appointmentDate={selectedAppointment ? new Date(selectedAppointment.date).toLocaleDateString('fr-FR') : ''}
      />

      <CareNoteDetailDialog
        open={showDetailDialog}
        onOpenChange={setShowDetailDialog}
        note={selectedNoteForDetail}
        userType="practitioner"
      />
    </div>
  );
}