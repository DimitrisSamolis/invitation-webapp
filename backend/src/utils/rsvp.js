const crypto = require('crypto');

// Party size limits per RSVP (adults + children)
const DEFAULT_MAX_PARTY = 10;
const ABSOLUTE_MAX_PARTY = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Max people one RSVP may bring: the invitation's maxGuests, or 10 when not set. */
function maxPartySize(invitation) {
  const n = Number(invitation && invitation.maxGuests);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, ABSOLUTE_MAX_PARTY) : DEFAULT_MAX_PARTY;
}

/**
 * The deadline is picked as a calendar day (stored as that day's midnight),
 * so responses stay open until the end of that day.
 */
function isRsvpClosed(invitation, now = new Date()) {
  if (!invitation || !invitation.rsvpDeadline) return false;
  return now.getTime() >= new Date(invitation.rsvpDeadline).getTime() + DAY_MS;
}

/**
 * Normalize a phone number for matching repeat answers.
 * Keeps the last 10 digits so "+30 69...", "0030 69..." and "69..." match.
 */
function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function newEditToken() {
  return crypto.randomBytes(24).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

module.exports = {
  DEFAULT_MAX_PARTY,
  ABSOLUTE_MAX_PARTY,
  maxPartySize,
  isRsvpClosed,
  normalizePhone,
  newEditToken,
  hashToken
};
