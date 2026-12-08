import { formatDistance } from '@/lib/geolocation';

/**
 * Contenu des fenêtres Mapbox construit en DOM : les textes saisis par les praticiens ou les patients
 * (nom, spécialité, photo, adresse) sont posés avec `textContent`, jamais interprétés comme du HTML.
 * Utiliser `popup.setDOMContent(...)`, pas `setHTML`.
 */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Image affichable : URL http(s) ou chemin du site uniquement. */
export function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Fenêtre à un titre et une ligne facultative (adresse, statut…). */
export function textPopupContent(title: string, detail?: string): HTMLElement {
  const root = element('div', 'p-2');
  root.append(element('strong', '', title));
  if (detail) root.append(element('p', 'text-sm', detail));
  return root;
}

export interface PractitionerPopupData {
  name: string;
  specialty?: string | null;
  image?: string | null;
  rating?: number | null;
  practitioner_type?: string | null;
}

export function practitionerPopupContent(practitioner: PractitionerPopupData, distanceKm: number | null, onSelect: () => void): HTMLElement {
  const root = element('div', 'p-3 min-w-[220px]');
  const image = safeImageUrl(practitioner.image);
  if (image) {
    const img = element('img', 'w-full h-24 object-cover rounded-lg mb-2');
    img.src = image;
    img.alt = practitioner.name;
    root.append(img);
  }
  const coach = practitioner.practitioner_type === 'coach_sportif';
  const badge = element('div', 'mb-2');
  badge.append(element('span', `inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${coach ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`, coach ? '🏋️ Coach Sportif' : '⚕️ Praticien'));
  root.append(badge, element('div', 'font-semibold text-base', practitioner.name));
  if (practitioner.specialty) root.append(element('div', 'text-sm text-gray-600', practitioner.specialty));
  const rating = practitioner.rating || 0;
  const stars = element('div', 'flex items-center gap-1 mt-1');
  stars.append(element('span', 'text-xs', '⭐'.repeat(Math.round(rating))), element('span', 'text-xs text-gray-500', `(${rating.toFixed(1)})`));
  root.append(stars);
  if (distanceKm) root.append(element('div', 'text-xs text-gray-500 mt-1', `📍 ${formatDistance(distanceKm)}`));
  const button = element('button', 'mt-2 w-full bg-primary text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-primary/90 transition-colors', 'Voir le profil');
  button.type = 'button';
  button.addEventListener('click', onSelect);
  root.append(button);
  return root;
}
