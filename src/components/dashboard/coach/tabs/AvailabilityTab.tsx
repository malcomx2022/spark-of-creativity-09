import type { PractitionerProfile } from "@/types/practitioner";
import AvailabilitySection from "@/components/dashboard/practitioner/AvailabilitySection";
import { PractitionerRatesSection } from "@/components/dashboard/practitioner/PractitionerRatesSection";

interface AvailabilityTabProps {
  practitionerId: string;
  practitionerData: PractitionerProfile;
}

export default function AvailabilityTab({ practitionerId, practitionerData }: AvailabilityTabProps) {
  return (
    <div className="space-y-6">
      <AvailabilitySection practitionerId={practitionerId} practitionerData={practitionerData} />
      <PractitionerRatesSection practitionerId={practitionerId} />
      {/* Document 15 §101 : les coordonnées bancaires restent dans l'onglet Revenus seulement. */}
    </div>
  );
}
