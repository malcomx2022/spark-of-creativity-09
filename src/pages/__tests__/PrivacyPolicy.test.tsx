import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PrivacyPolicy from '../PrivacyPolicy';

vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
afterEach(cleanup);

// Document 15 §66 : la politique renvoyait vers privacy@domicares.com, un « +225 XX… » (indicatif ivoirien)
// et « [Adresse complète] ».
it('contact de la politique de confidentialité : coordonnées réelles, aucun gabarit', () => {
  const { container } = render(<MemoryRouter><PrivacyPolicy /></MemoryRouter>);
  expect(screen.getAllByRole('link', { name: 'support@domicares.life' })).toHaveLength(2);
  expect(screen.getByRole('link', { name: '+229 01 96 59 24 61' })).toHaveAttribute('href', 'tel:+2290196592461');
  expect(screen.getByText(/Haie Vive, Avenue Jean-Paul II, Cotonou, Bénin/)).toBeInTheDocument();
  expect(container.textContent).not.toMatch(/domicares\.com|\+225|XX XX|\[Adresse/);
});
