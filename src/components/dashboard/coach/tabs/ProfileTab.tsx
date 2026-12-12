import type { PractitionerProfile } from "@/types/practitioner";
import { ProfessionalProfileSection } from "@/components/dashboard/practitioner/ProfessionalProfileSection";
import { ProfileSection } from "@/components/dashboard/ProfileSection";
import { DocumentsSection } from "@/components/dashboard/practitioner/DocumentsSection";

interface ProfileTabProps {
  practitionerId: string;
  practitionerData: PractitionerProfile;
}

export default function ProfileTab({ practitionerId, practitionerData }: ProfileTabProps) {
  return (
    <div className="space-y-6">
      <ProfessionalProfileSection practitionerId={practitionerId} practitionerData={practitionerData} isCoach />
      {/* Documents KYC sous le statut d'agrément, comme dans l'espace praticien */}
      <DocumentsSection practitionerData={practitionerData} />
      {/* La photo est celle du profil professionnel (verrouillée après KYC) : pas de second envoi ici. */}
      <ProfileSection showAvatar={false} />
    </div>
  );
}
