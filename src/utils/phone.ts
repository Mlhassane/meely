/** Utilitaires de numéros de téléphone (purs, testables). */

/** Garde les chiffres et le « + » initial. */
export function normalizeAddress(raw: string): string {
  const trimmed = raw.trim();
  const plus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return plus ? `+${digits}` : digits;
}

/**
 * Compare deux numéros : identiques, ou même 9 derniers chiffres
 * (gère les différences de préfixe pays : +33 6… / 06…).
 */
export function sameAddress(a: string, b: string): boolean {
  const da = normalizeAddress(a).replace(/\D/g, '');
  const db = normalizeAddress(b).replace(/\D/g, '');
  if (!da || !db) return false;
  return da === db || da.slice(-9) === db.slice(-9);
}

/** Affichage lisible : « 06 12 34 56 78 » ou « +33 61 23 45 67 8 ». */
export function formatPhone(address: string): string {
  const trimmed = address.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return trimmed || 'Inconnu';
  if (!trimmed.startsWith('+') && digits.length === 10) {
    return digits.replace(/(\d{2})(?=\d)/g, '$1 ');
  }
  if (trimmed.startsWith('+')) {
    const cc = digits.slice(0, 2);
    const rest = digits.slice(2).replace(/(\d{2})(?=\d)/g, '$1 ');
    return `+${cc} ${rest}`.trim();
  }
  // Code court (3244…) ou numéro étranger : chiffres tels quels.
  return digits.length > 6 ? digits.replace(/(\d{3})(?=\d)/g, '$1 ') : digits;
}

const AVATAR_COLORS = [
  '#D7C0AE',
  '#CDB9A9',
  '#C7B9A9',
  '#D9B6A5',
  '#C6B3A4',
  '#D5C5B7',
];

/** Deux lettres pour l'avatar : initiales du nom, ou 2 premiers caractères. */
export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Couleur stable dérivée de l'adresse. */
export function colorFor(address: string): string {
  let hash = 0;
  for (let i = 0; i < address.length; i++) {
    hash = (hash * 31 + address.charCodeAt(i)) % 0x100000000;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** Nom affiché d'une conversation : contact si connu, sinon numéro formaté. */
export function displayName(contactName: string | undefined, address: string): string {
  return contactName?.trim() || formatPhone(address);
}
