import { Invitation } from '../models/models';

// Keep in sync with backend/src/utils/rsvp.js
export const DEFAULT_MAX_PARTY = 10;
export const ABSOLUTE_MAX_PARTY = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Max people (adults + children) one response may include. */
export function maxPartySize(invitation: Pick<Invitation, 'maxGuests'> | null | undefined): number {
  const n = Number(invitation?.maxGuests);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, ABSOLUTE_MAX_PARTY) : DEFAULT_MAX_PARTY;
}

/** Responses stay open until the end of the deadline day. */
export function isRsvpClosed(invitation: Pick<Invitation, 'rsvpDeadline'> | null | undefined, now = new Date()): boolean {
  if (!invitation?.rsvpDeadline) return false;
  return now.getTime() >= new Date(invitation.rsvpDeadline).getTime() + DAY_MS;
}

type Translate = (key: string, params?: Record<string, unknown> | null) => string;

/** "2 adults, 1 child" in the current language. */
export function partyText(t: Translate, adults: number, children: number): string {
  const parts = [t(adults === 1 ? 'rsvp.adultsOne' : 'rsvp.adultsMany', { n: adults })];
  if (children > 0) {
    parts.push(t(children === 1 ? 'rsvp.childrenOne' : 'rsvp.childrenMany', { n: children }));
  }
  return parts.join(', ');
}

/** Map an RSVP error from the API to a dictionary key. */
export function rsvpErrorKey(err: { status?: number; error?: { code?: string } } | null | undefined): string {
  switch (err?.error?.code) {
    case 'RSVP_CLOSED': return 'rsvp.errorClosed';
    case 'PARTY_TOO_LARGE': return 'rsvp.errorTooMany';
    case 'ADULTS_REQUIRED': return 'rsvp.errorAdults';
    case 'NOT_FOUND': return 'guest.inactiveText';
    case 'INVALID_INPUT': return 'rsvp.errorInvalid';
  }
  return err?.status === 0 ? 'rsvp.errorOffline' : 'rsvp.submitFailed';
}
