/**
 * Builds a URL slug that keeps letters and numbers from any alphabet
 * (Greek, Latin, etc.). Accents are stripped so "Γάμος" becomes "γαμος".
 * Returns an empty string if nothing usable remains.
 */
function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/(^-+|-+$)/g, '');
}

module.exports = { slugify };
