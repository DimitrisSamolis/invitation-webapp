import { Invitation } from '../models/models';
import { usesCeremonyPage } from './event-kind';

/**
 * Parse a free-text time like "18:00", "6:00 PM", "6 μ.μ." or "18.30".
 * Returns null when no time can be read.
 */
export function parseTime(text: string | null | undefined): { hours: number; minutes: number } | null {
  const match = /(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|π\.?μ\.?|μ\.?μ\.?)?/i.exec(text || '');
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  const suffix = (match[3] || '').toLowerCase().replace(/\./g, '');
  if ((suffix === 'pm' || suffix === 'μμ') && hours < 12) hours += 12;
  if ((suffix === 'am' || suffix === 'πμ') && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/**
 * The event date is stored as the creator's local midnight; combine it with the free-text time.
 * Returns the start in the viewer's time zone, and whether a time was found.
 */
export function eventStart(date: Date | string | null | undefined, time?: string): { start: Date; hasTime: boolean } | null {
  if (!date) return null;
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;
  const t = parseTime(time);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), t?.hours ?? 0, t?.minutes ?? 0);
  return { start, hasTime: !!t };
}

export interface CalendarEvent {
  title: string;
  start: Date;
  hasTime: boolean;
  /** Hours the event lasts when a time is known */
  durationHours: number;
  location: string;
  details: string;
}

/** Build the calendar entry for an invitation (for weddings: ceremony start until the end of the reception). */
export function calendarEventFor(invitation: Invitation, details: string): CalendarEvent | null {
  const when = eventStart(invitation.eventDate, invitation.eventTime);
  if (!when) return null;
  const hasReception = !!invitation.wedding?.reception?.venue;
  return {
    title: invitation.title,
    start: when.start,
    hasTime: when.hasTime,
    durationHours: usesCeremonyPage(invitation.eventType) ? (hasReception ? 7 : 2) : 3,
    location: [invitation.venue, invitation.venueAddress].filter(Boolean).join(', '),
    details
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

function utcStamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
}

function dayStamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function range(event: CalendarEvent): { start: string; end: string; allDay: boolean } {
  if (event.hasTime) {
    const end = new Date(event.start.getTime() + event.durationHours * 3600 * 1000);
    return { start: utcStamp(event.start), end: utcStamp(end), allDay: false };
  }
  const next = new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate() + 1);
  return { start: dayStamp(event.start), end: dayStamp(next), allDay: true };
}

/** Link that opens Google Calendar with the event filled in */
export function googleCalendarUrl(event: CalendarEvent): string {
  const r = range(event);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${r.start}/${r.end}`,
    details: event.details,
    location: event.location
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** .ics file contents (Apple Calendar, Outlook, Samsung Calendar...) */
export function icsContent(event: CalendarEvent, uid: string): string {
  const r = range(event);
  const dates = r.allDay
    ? [`DTSTART;VALUE=DATE:${r.start}`, `DTEND;VALUE=DATE:${r.end}`]
    : [`DTSTART:${r.start}`, `DTEND:${r.end}`];
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Invitation Web App//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(new Date())}`,
    ...dates,
    `SUMMARY:${icsEscape(event.title)}`,
    `LOCATION:${icsEscape(event.location)}`,
    `DESCRIPTION:${icsEscape(event.details)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(event.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

/** Directions link: the creator's map link, or a Google Maps search for the address */
export function directionsUrl(mapUrl: string | undefined, venue: string | undefined, address: string | undefined): string {
  if (mapUrl && /^https?:\/\//i.test(mapUrl)) return mapUrl;
  const query = [venue, address].filter(Boolean).join(', ');
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : '';
}
