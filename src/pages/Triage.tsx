import Header from '@/components/Header';
import { TriageForm } from '@/components/TriageForm';
import { BackgroundMotif } from '@/components/Illustration';
import circlesMotif from '@/assets/illustrations/motif-cercles.svg';

export default function Triage() {
  return (
    <div className="relative isolate min-h-screen bg-gradient-to-b from-background to-secondary/20">
      {/* Lot P3 (docs/design/01) : motif de fond seulement, aucun visuel dans le formulaire d'urgence. */}
      <BackgroundMotif src={circlesMotif} />
      <Header />
      <main className="container mx-auto px-4 pt-20 sm:pt-24 pb-8 max-w-3xl">
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            Triage Médical
          </h1>
          <p className="text-muted-foreground text-lg">
            Système d'évaluation d'urgence avec scoring automatique
          </p>
        </div>
        
        <TriageForm />
      </main>
    </div>
  );
}
