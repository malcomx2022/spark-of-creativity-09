import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/use-toast';
import { api, errorMessage } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { AddressSearchInput, type LocationData } from './AddressSearchInput';

interface AddAddressDialogProps {
  userId: string;
}

export function AddAddressDialog({ userId }: AddAddressDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();
  
  const [formData, setFormData] = useState({
    label: '',
    address: '',
    city: '',
    postal_code: '',
    latitude: null as number | null,
    longitude: null as number | null,
    is_default: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await api.post('/addresses', {
        label: formData.label,
        address: formData.address,
        city: formData.city || null,
        postalCode: formData.postal_code || null,
        latitude: formData.latitude,
        longitude: formData.longitude,
        isDefault: formData.is_default,
      });

      toast({
        title: 'Adresse ajoutée',
        description: 'L\'adresse a été ajoutée avec succès.',
      });

      queryClient.invalidateQueries({ queryKey: ['addresses', userId] });
      queryClient.invalidateQueries({ queryKey: ['patient-profile-full', userId] });
      setFormData({
        label: '',
        address: '',
        city: '',
        postal_code: '',
        latitude: null,
        longitude: null,
        is_default: false,
      });
      setOpen(false);
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible d\'ajouter l\'adresse.'),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="mt-4">
          <Plus className="h-4 w-4 mr-2" />
          Ajouter une adresse
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-background max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ajouter une adresse</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="label">Libellé *</Label>
            <Input
              id="label"
              value={formData.label}
              onChange={(e) => setFormData({ ...formData, label: e.target.value })}
              required
              placeholder="Domicile, Bureau..."
            />
          </div>
          
          <AddressSearchInput
            label="Adresse complète"
            value={formData.address}
            onChange={(location) => setFormData({
              ...formData,
              address: location.address,
              city: location.city || formData.city,
              latitude: location.latitude || null,
              longitude: location.longitude || null,
            })}
            placeholder="Rechercher une adresse au Bénin..."
            required
          />
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="city">Ville</Label>
              <Input
                id="city"
                autoComplete="address-level2"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="Cotonou"
              />
            </div>
            <div>
              <Label htmlFor="postal_code">Code postal</Label>
              <Input
                id="postal_code"
                autoComplete="postal-code"
                value={formData.postal_code}
                onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })}
                placeholder="01234"
              />
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Switch
              id="is_default"
              checked={formData.is_default}
              onCheckedChange={(checked) => setFormData({ ...formData, is_default: checked })}
            />
            <Label htmlFor="is_default">Définir comme adresse par défaut</Label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={loading}>
              {loading ? 'Ajout...' : 'Ajouter'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
