import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PhoneInput } from '@/components/ui/phone-input';
import { localDigitsFromInput } from '@/lib/phone-utils';

// Document 15 §33 : finalité des champs (WCAG 1.3.5) et numéros internationaux collés ou remplis automatiquement.
afterEach(cleanup);

const EXPECTED: Record<string, Record<string, string>> = {
  'src/pages/PatientSignup.tsx': { firstName: 'given-name', lastName: 'family-name', dateOfBirth: 'bday', phone: 'tel', email: 'email', password: 'new-password', confirmPassword: 'new-password' },
  'src/pages/PractitionerSignup.tsx': { firstName: 'given-name', lastName: 'family-name', dateOfBirth: 'bday', phone: 'tel', email: 'email', password: 'new-password', confirmPassword: 'new-password' },
  'src/pages/PatientLogin.tsx': { email: 'username', password: 'current-password' },
  'src/pages/PractitionerLogin.tsx': { email: 'username', password: 'current-password' },
  'src/pages/AdminLogin.tsx': { email: 'username', password: 'current-password' },
  'src/pages/ForgotPassword.tsx': { email: 'email' },
  'src/pages/LoginWithOTP.tsx': { phone: 'tel' },
  'src/pages/Contact.tsx': { name: 'name', email: 'email', phone: 'tel' },
  'src/components/dashboard/ProfileSection.tsx': { full_name: 'name', phone: 'tel' },
  'src/components/FedaPayWidget.tsx': { phone: 'tel' },
  'src/components/PaymentDialog.tsx': { phone: 'tel' },
  'src/components/dashboard/PaymentsSection.tsx': { phone: 'tel' },
};

/** Balise ouvrante (multiligne) du champ portant `id="…"`. */
function openingTag(source: string, id: string) {
  const at = source.search(new RegExp(`\\bid="${id}"`));
  if (at < 0) return null;
  const start = source.lastIndexOf('<', at);
  let depth = 0;
  for (let end = at; end < source.length; end += 1) {
    if (source[end] === '{') depth += 1;
    else if (source[end] === '}') depth -= 1;
    else if (source[end] === '>' && depth === 0) return source.slice(start, end + 1);
  }
  return null;
}

it('les champs de données personnelles déclarent leur finalité (autocomplete)', () => {
  const problems: string[] = [];
  for (const [file, fields] of Object.entries(EXPECTED)) {
    const source = readFileSync(file, 'utf8');
    for (const [id, value] of Object.entries(fields)) {
      const tag = openingTag(source, id);
      if (!tag?.includes(`autoComplete="${value}"`)) problems.push(`${file} #${id} : autoComplete="${value}" attendu`);
    }
  }
  expect(problems).toEqual([]);
});

it('les codes reçus par SMS ont un nom accessible', () => {
  for (const file of ['src/pages/VerifyOTP.tsx', 'src/pages/LoginWithOTP.tsx']) {
    const tags = readFileSync(file, 'utf8').match(/<InputOTP\b[\s\S]*?>/g) ?? [];
    expect(tags.length, file).toBeGreaterThan(0);
    for (const tag of tags) expect(tag, file).toMatch(/aria-label="/);
  }
});

it.each([
  ['+229 01 97 00 00 00', '0197000000'],
  ['00229 01 97 00 00 00', '0197000000'],
  ['22901970000 00', '0197000000'],
  ['+229 97 00 00 00', '97000000'],
  ['01 97 00 00 00', '0197000000'],
  ['229', '229'],
])('numéro « %s » → chiffres locaux %s', (raw, expected) => {
  expect(localDigitsFromInput(raw, '+229', 10)).toBe(expected);
});

it('PhoneInput : un numéro international collé garde le bon numéro local', () => {
  const onChange = vi.fn();
  render(<PhoneInput aria-label="Téléphone" value="" onChange={onChange} localNumberLength={10} />);
  fireEvent.change(screen.getByLabelText('Téléphone'), { target: { value: '+229 01 97 00 00 00' } });
  expect(onChange).toHaveBeenLastCalledWith('+2290197000000');
});
