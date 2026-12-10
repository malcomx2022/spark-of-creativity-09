import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  rates: [] as unknown[],
}));

vi.mock('@/hooks/usePractitionerRates', () => ({
  usePractitionerRates: () => ({ data: mocks.rates, isLoading: false }),
  useCreatePractitionerRate: () => ({ mutateAsync: mocks.create }),
  useUpdatePractitionerRate: () => ({ mutateAsync: mocks.update }),
  useDeletePractitionerRate: () => ({ mutateAsync: mocks.remove }),
}));

import { PractitionerRatesSection } from '../dashboard/practitioner/PractitionerRatesSection';

const PRICE_ERROR = 'Prix invalide (doit être un nombre entier entre 1 000 et 1 000 000 XOF)';
const rate = { id: 'r1', practitioner_id: 'p1', service_type: 'coaching_individuel', base_price: 20000, duration_minutes: 60, created_at: '', updated_at: '' };

function openEdit() {
  render(<PractitionerRatesSection practitionerId="p1" />);
  fireEvent.click(screen.getByRole('button', { name: 'Modifier le tarif Coaching Individuel' }));
}

describe('PractitionerRatesSection', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.update.mockReset();
    mocks.remove.mockReset();
    mocks.rates = [rate];
  });

  it('dit quel tarif fixe le montant payé pour un rendez-vous réservé', () => {
    render(<PractitionerRatesSection practitionerId="p1" />);
    expect(screen.getByText(/« Coaching Individuel » fixe le montant payé par le patient/)).toBeInTheDocument();
  });

  it('refuse un prix impayable par Mobile Money sans appeler l\'API', async () => {
    openEdit();
    const price = screen.getByLabelText('Prix (XOF)');
    expect(price).toHaveAttribute('min', '1000');
    expect(price).toHaveAttribute('max', '1000000');
    fireEvent.change(price, { target: { value: '500' } });
    fireEvent.submit(price.closest('form')!);
    expect(await screen.findByText(PRICE_ERROR)).toBeInTheDocument();
    expect(price).toHaveAttribute('aria-invalid', 'true');
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('envoie un prix valide et ferme la saisie', async () => {
    mocks.update.mockResolvedValue({});
    openEdit();
    fireEvent.change(screen.getByLabelText('Prix (XOF)'), { target: { value: '25000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', base_price: 25000, duration_minutes: 60 })));
    await waitFor(() => expect(screen.queryByLabelText('Prix (XOF)')).not.toBeInTheDocument());
  });

  it('garde la saisie ouverte quand l\'API refuse', async () => {
    mocks.update.mockRejectedValue(new Error('refus'));
    openEdit();
    fireEvent.change(screen.getByLabelText('Prix (XOF)'), { target: { value: '25000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(screen.getByLabelText('Prix (XOF)')).toHaveValue(25000);
  });

  // Document 15 §76 : un seul tarif par service.
  it('l\'ajout ne propose que les services sans tarif ; la modification garde le service du tarif', async () => {
    // Radix Select s'appuie sur ces API absentes de jsdom (comme NewAppointmentDialog.test.tsx).
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
    const user = userEvent.setup();
    mocks.rates = [rate, { ...rate, id: 'r2', service_type: 'consultation_domicile' }];
    render(<PractitionerRatesSection practitionerId="p1" />);
    await user.click(screen.getByRole('button', { name: 'Ajouter un tarif' }));
    await user.click(screen.getByRole('combobox', { name: 'Type de service' }));
    const offered = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(offered).toEqual(['Consultation au cabinet', 'Séance d\'évaluation', 'Suivi nutritionnel']);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));

    await user.click(screen.getByRole('button', { name: 'Modifier le tarif Coaching Individuel' }));
    await user.click(screen.getByRole('combobox', { name: 'Type de service' }));
    const offeredOnEdit = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(offeredOnEdit).toContain('Coaching Individuel');
    expect(offeredOnEdit).not.toContain('Consultation à domicile');
  });

  it('tous les services tarifés : ajout désactivé et expliqué', () => {
    mocks.rates = ['coaching_individuel', 'consultation_domicile', 'consultation_cabinet', 'seance_evaluation', 'suivi_nutritionnel']
      .map((service_type, i) => ({ ...rate, id: `r${i}`, service_type }));
    render(<PractitionerRatesSection practitionerId="p1" />);
    const add = screen.getByRole('button', { name: 'Ajouter un tarif' });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('Chaque service a déjà son tarif : modifiez un tarif existant pour changer son prix ou sa durée.');
  });
});
