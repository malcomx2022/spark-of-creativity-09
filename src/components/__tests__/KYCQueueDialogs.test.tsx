import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Document 15 §44 : une décision KYC n'ouvre qu'une fenêtre, celle du dossier choisi.
const dossier = (id: string, name: string) => ({
  id, user_id: `u-${id}`, name, phone: null, specialty: 'Infirmier', practitioner_type: 'nurse', kyc_status: 'pending',
  kyc_comment: null, kyc_reviewed_at: null, kyc_validated_at: null, created_at: '2026-12-01T09:00:00.000Z',
  id_document_url: null, id_document_expiry: null, license_document_url: null, license_expiry: null, license_number: null,
  insurance_document_url: null, insurance_expiry: null, diplomas: [], certifications: [], session_types: [],
  intervention_zone: null, intervention_radius: null, image: null,
});
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post },
  errorMessage: (error: Error) => error.message,
  onTableChange: () => () => {},
}));
vi.mock('@/lib/file-upload', () => ({ getSignedFileUrl: vi.fn(async () => null) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function mount() {
  mocks.get.mockImplementation(async (path: string, options?: { query?: { status?: string } }) => {
    if (path === '/admin/kyc/queue') return options?.query?.status === 'pending' ? [dossier('p1', 'Awa Infirmière'), dossier('p2', 'Koffi Kiné'), dossier('p3', 'Ines Sage-femme')] : [];
    return { data: [] };
  });
  const { KYCQueue } = await import('@/components/admin/KYCQueue');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  );
  render(<KYCQueue />, { wrapper });
  return screen.findAllByRole('button', { name: /^Approuver/ });
}

it.each([
  ['Approuver', 'approve-comment', /Confirmer la validation du dossier KYC de Koffi Kiné/],
  ['Incomplet', 'incomplete-comment', /documents ou informations manquantes pour Koffi Kiné/],
  ['Refuser', 'reject-comment', /refus du dossier KYC de Koffi Kiné/],
])('« %s » ouvre une seule fenêtre, celle du dossier choisi', async (action, fieldId, description) => {
  const user = userEvent.setup();
  await mount();
  const buttons = screen.getAllByRole('button', { name: new RegExp(`^${action}`) });
  expect(buttons).toHaveLength(3);
  await user.click(buttons[1]);
  const dialogs = await screen.findAllByRole('dialog');
  expect(dialogs).toHaveLength(1);
  expect(within(dialogs[0]).getByText(description)).toBeInTheDocument();
  expect(document.querySelectorAll(`#${fieldId}`)).toHaveLength(1);
  await user.keyboard('{Escape}');
  expect(screen.queryAllByRole('dialog')).toHaveLength(0);
});

it('la validation porte sur le dossier choisi, envoyée une seule fois', async () => {
  const user = userEvent.setup();
  mocks.post.mockResolvedValue({ success: true, emailSent: true, smsSent: false });
  const buttons = await mount();
  await user.click(buttons[2]);
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmer l\'approbation' }));
  expect(mocks.post).toHaveBeenCalledTimes(1);
  expect(mocks.post).toHaveBeenCalledWith('/admin/kyc/p3/decision', expect.objectContaining({ status: 'approved', expectedCurrentStatus: 'pending' }));
});
