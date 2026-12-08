import { expect, it, vi } from 'vitest';
import { practitionerPopupContent, safeImageUrl, textPopupContent } from '../map-popup';

it('affiche les textes des praticiens comme du texte, jamais comme du HTML', () => {
  const onSelect = vi.fn();
  const node = practitionerPopupContent({
    name: 'Awa <b>Kora</b>',
    specialty: '<img src=x onerror="window.__xss=1">',
    image: 'x" onerror="window.__xss=1',
    rating: 4.4,
    practitioner_type: 'infirmier',
  }, 2.3, onSelect);
  document.body.append(node);
  expect(node.querySelector('[onerror]')).toBeNull();
  expect(node.querySelector('b')).toBeNull();
  expect(node.textContent).toContain('<img src=x onerror="window.__xss=1">');
  expect(node.textContent).toContain('Awa <b>Kora</b>');
  // L'URL invalide est résolue comme chemin du site : aucune injection d'attribut possible.
  expect(node.querySelector('img')?.getAttribute('onerror')).toBeNull();
  node.querySelector('button')?.click();
  expect(onSelect).toHaveBeenCalledOnce();
  node.remove();
});

it('refuse les images hors http(s)', () => {
  expect(safeImageUrl('javascript:alert(1)')).toBeNull();
  expect(safeImageUrl('data:image/svg+xml,<svg onload=alert(1)>')).toBeNull();
  expect(safeImageUrl('https://files.example.invalid/a.jpg')).toBe('https://files.example.invalid/a.jpg');
  expect(safeImageUrl(null)).toBeNull();
});

it('pose une adresse saisie comme texte', () => {
  const node = textPopupContent('<script>alert(1)</script>', 'En route');
  expect(node.querySelector('script')).toBeNull();
  expect(node.textContent).toBe('<script>alert(1)</script>En route');
});
