import { Injectable } from '@angular/core';
import { Guest, RsvpResult } from '../models/models';

/** What this browser remembers about the guest's answer to one invitation. */
export interface StoredRsvp {
  guestId: string;
  editToken: string;
  name: string;
  phone: string;
  email: string;
  rsvpStatus: Guest['rsvpStatus'];
  adults: number;
  children: number;
  message: string;
  dietaryRestrictions: string;
  respondedAt?: string;
}

const PREFIX = 'rsvp_';

/**
 * Remembers a guest's response in localStorage, so a second visit shows
 * "You already responded" and updates the same answer instead of adding a new one.
 */
@Injectable({ providedIn: 'root' })
export class RsvpMemoryService {
  get(invitationId: string): StoredRsvp | null {
    try {
      const raw = localStorage.getItem(PREFIX + invitationId);
      if (!raw) return null;
      const value = JSON.parse(raw) as StoredRsvp;
      return value?.guestId && value?.editToken ? value : null;
    } catch {
      return null;
    }
  }

  saveResult(invitationId: string, result: RsvpResult) {
    this.write(invitationId, this.fromGuest(result.guest, result.editToken));
  }

  /** Refresh the stored copy with the latest data from the server (e.g. the host changed the status). */
  refresh(invitationId: string, guest: Guest) {
    const current = this.get(invitationId);
    if (current) this.write(invitationId, this.fromGuest(guest, current.editToken));
  }

  clear(invitationId: string) {
    try { localStorage.removeItem(PREFIX + invitationId); } catch { /* storage unavailable */ }
  }

  private fromGuest(guest: Guest, editToken: string): StoredRsvp {
    const declined = guest.rsvpStatus === 'declined';
    return {
      guestId: guest._id!,
      editToken,
      name: guest.name,
      phone: guest.phone || '',
      email: guest.email || '',
      rsvpStatus: guest.rsvpStatus,
      // Older answers only have a total
      adults: declined ? 0 : (guest.adults ?? Math.max(1, guest.numberOfGuests || 1)),
      children: declined ? 0 : (guest.children ?? 0),
      message: guest.message || '',
      dietaryRestrictions: guest.dietaryRestrictions || '',
      respondedAt: guest.respondedAt ? new Date(guest.respondedAt).toISOString() : undefined
    };
  }

  private write(invitationId: string, value: StoredRsvp) {
    try { localStorage.setItem(PREFIX + invitationId, JSON.stringify(value)); } catch { /* storage unavailable */ }
  }
}
