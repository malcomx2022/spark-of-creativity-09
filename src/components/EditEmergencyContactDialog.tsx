import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { BENIN_PHONE_LENGTH, BENIN_PHONE_PATTERN, BENIN_PHONE_PLACEHOLDER, toBeninTenDigits } from '@/lib/benin-phone';
import { Label } from '@/components/ui/label';
import { useUpdateEmergencyContact } from '@/hooks/useProfile';

interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship?: string;
}

interface EditEmergencyContactDialogProps {
  contact: EmergencyContact;
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditEmergencyContactDialog({ contact, userId, open, onOpenChange }: EditEmergencyContactDialogProps) {
  const updateContact = useUpdateEmergencyContact();

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    relationship: '',
  });

  useEffect(() => {
    if (contact) {
      setFormData({
        name: contact.name || '',
        phone: toBeninTenDigits(contact.phone),
        relationship: contact.relationship || '',
      });
    }
  }, [contact]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      await updateContact.mutateAsync({ contactId: contact.id, userId, data: formData });
    } catch {
      return; // Message affiché par useUpdateEmergencyContact ; la saisie reste ouverte.
    }

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background">
        <DialogHeader>
          <DialogTitle>Modifier le contact d'urgence</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="edit-name">Nom complet *</Label>
            <Input
              id="edit-name"
              autoComplete="off"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              placeholder="Jean Dupont"
            />
          </div>
          <div>
            <Label htmlFor="edit-phone">Téléphone *</Label>
            <PhoneInput
              id="edit-phone"
              autoComplete="off"
              value={formData.phone}
              onChange={(value) => setFormData({ ...formData, phone: value })}
              countryCode="+229"
              localNumberLength={BENIN_PHONE_LENGTH}
              validationPattern={BENIN_PHONE_PATTERN}
              placeholder={BENIN_PHONE_PLACEHOLDER}
            />
          </div>
          <div>
            <Label htmlFor="edit-relationship">Relation</Label>
            <Input
              id="edit-relationship"
              value={formData.relationship}
              onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
              placeholder="Époux, Parent, Ami..."
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={!BENIN_PHONE_PATTERN.test(formData.phone) || updateContact.isPending}>
              {updateContact.isPending ? 'Enregistrement...' : 'Enregistrer'}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
