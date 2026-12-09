import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Calendar } from '@/components/ui/calendar';

afterEach(cleanup);

// Calendrier des exceptions (praticien) et du nouveau rendez-vous (patient) : affichage en français.
it('affiche le mois, les jours et la navigation en français, semaine commençant le lundi', () => {
  render(<Calendar mode="single" defaultMonth={new Date(2026, 11, 1)} />);
  expect(screen.getByText('décembre 2026')).toBeTruthy();
  const weekdays = screen.getAllByRole('columnheader').map((cell) => cell.getAttribute('aria-label'));
  expect(weekdays[0]).toBe('lundi');
  expect(weekdays[6]).toBe('dimanche');
  expect(screen.getByRole('button', { name: 'Mois précédent' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeTruthy();
});
