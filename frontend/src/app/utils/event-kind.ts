import { EventType } from '../models/models';

/** Events that open into the full mobile page (wedding, baptism, wedding + baptism) */
export function usesCeremonyPage(type: EventType | string | null | undefined): boolean {
  return type === 'wedding' || type === 'baptism' || type === 'wedding-baptism';
}

/** A couple getting married (shows bride/groom, their parents and koumbaroi) */
export function hasCouple(type: EventType | string | null | undefined): boolean {
  return type === 'wedding' || type === 'wedding-baptism';
}

/** A child being baptised (shows the child's name and the godparents) */
export function hasChild(type: EventType | string | null | undefined): boolean {
  return type === 'baptism' || type === 'wedding-baptism';
}
