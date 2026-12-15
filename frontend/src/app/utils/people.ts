import { Person } from '../models/models';

export type PersonRole = 'koumbaros' | 'godparent';

/** Keep in sync with MAX_PEOPLE in backend/src/models/Invitation.js */
export const MAX_PEOPLE = 6;

/**
 * Dictionary key for a group's label, following Greek grammar:
 * one man "Κουμπάρος", one woman "Κουμπάρα", only women "Κουμπάρες",
 * otherwise (men or mixed) "Κουμπάροι". Same for Νονός/Νονά/Νονές/Νονοί.
 */
export function roleLabelKey(role: PersonRole, people: Pick<Person, 'gender'>[]): string {
  const base = `people.${role}`;
  if (people.length === 1) return `${base}.${people[0].gender === 'f' ? 'f1' : 'm1'}`;
  if (people.length > 1 && people.every(p => p.gender === 'f')) return `${base}.fMany`;
  if (people.length > 1 && people.every(p => p.gender !== 'f')) return `${base}.mMany`;
  return `${base}.mixed`;
}

/** Label for one person in the form: "Κουμπάρος" / "Κουμπάρα", "Νονός" / "Νονά" */
export function personLabelKey(role: PersonRole, gender: Person['gender'] | null | undefined): string {
  return `people.${role}.${gender === 'f' ? 'f1' : 'm1'}`;
}

/** "Κώστας", "Κώστας & Άννα", "Κώστας, Άννα & Μαρία" */
export function joinNames(people: Pick<Person, 'name'>[]): string {
  const names = people.map(p => (p.name || '').trim()).filter(Boolean);
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/**
 * Older invitations stored one text line ("Κώστας & Άννα"). Split it into people and guess
 * the gender from Greek name endings (male names usually end in -ς). The creator can correct it.
 */
export function peopleFromLegacy(text: string | null | undefined): Person[] {
  return (text || '')
    .split(/\s*(?:&|,|\s+και\s+|\s+and\s+)\s*/i)
    .map(name => name.trim())
    .filter(Boolean)
    .map(name => ({ name, gender: guessGender(name) }));
}

const GREEK = /[\u0370-\u03ff\u1f00-\u1fff]/;

/**
 * Best guess for older data, Greek names only (otherwise 'm'; the creator can change it).
 * The surname is the most reliable sign: male surnames end in -ς (Παπαδόπουλος),
 * female ones don't (Παπαδοπούλου, Αποστολάκη). Without a surname, use the first name,
 * where -ις is usually female (Άρτεμις, Ίρις) and other -ς endings male (Γιώργος, Κώστας).
 */
function guessGender(name: string): Person['gender'] {
  // Ignore emojis and other non-Greek words
  const words = name.split(/\s+/)
    .map(w => w.replace(/[^\u0370-\u03ff\u1f00-\u1fffA-Za-z.-]/g, ''))
    .filter(w => GREEK.test(w));
  if (!words.length) return 'm';
  const normalize = (w: string) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (words.length > 1) {
    return /[ςσ]$/.test(normalize(words[words.length - 1])) ? 'm' : 'f';
  }
  const first = normalize(words[0]);
  if (/ι[ςσ]$/.test(first)) return 'f';
  return /[ςσ]$/.test(first) ? 'm' : 'f';
}

/** People with a name, falling back to the older single text line */
export function namedPeople(list: Person[] | null | undefined, legacy?: string | null): Person[] {
  const named = (list || []).filter(p => p && (p.name || '').trim());
  return named.length ? named : peopleFromLegacy(legacy);
}
