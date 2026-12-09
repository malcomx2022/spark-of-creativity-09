import { describe, expect, it } from 'vitest';
import { BENIN_PHONE_PATTERN } from '@/lib/benin-phone';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY, SITE_HOST } from '@/lib/contact';

// Document 15 §66.
describe('coordonnées publiques', () => {
  it('numéro du support au format béninois à 10 chiffres, affichage et lien concordants', () => {
    expect(SUPPORT_PHONE).toMatch(BENIN_PHONE_PATTERN);
    expect(SUPPORT_PHONE_DISPLAY.replace(/\s/g, '')).toBe(SUPPORT_PHONE);
  });
  it('adresse du support sur le domaine du site', () => {
    expect(SUPPORT_EMAIL).toBe(`support@${SITE_HOST}`);
  });
});
