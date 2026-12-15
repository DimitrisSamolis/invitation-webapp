export type EventType = 'wedding' | 'baptism' | 'wedding-baptism' | 'birthday' | 'corporate' | 'party' | 'other';

export interface Invitation {
  _id?: string;
  title: string;
  eventType: EventType;
  eventDate: Date;
  eventTime: string;
  venue: string;
  venueAddress: string;
  venueMapUrl?: string;
  description: string;
  theme: string;
  selectedThemeId?: string;
  spotifyPlaylistUrl?: string;
  customStyles?: {
    primaryColor?: string;
    accentColor?: string;
    fontFamily?: string;
    backgroundImage?: string;
    animation?: 'confetti' | 'hearts' | 'balloons' | 'sparkles' | 'stars' | 'fireworks' | 'none';
    titleFont?: string;
    titleSize?: string;
    titleColor?: string;
    subtitleFont?: string;
    subtitleSize?: string;
    subtitleColor?: string;
  };
  hostName: string;
  hostContact?: string;
  hostEmail?: string;
  rsvpDeadline?: Date;
  maxGuests?: number;
  dressCode?: string;
  additionalInfo?: string;
  isActive: boolean;
  /** Wedding-only details; the ceremony uses venue/eventDate/eventTime */
  wedding?: WeddingDetails;
  /** Default language guests see ('el' Greek, 'en' English) */
  language?: 'el' | 'en';
  slug?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface BankAccount {
  holder: string;
  bank: string;
  iban: string;
}

/** A koumbaros/koumbara or godparent; gender picks the Greek label */
export interface Person {
  name: string;
  gender: 'm' | 'f';
}

/** Details for weddings, baptisms and wedding + baptism. For a baptism alone, bride/groom = mother/father. */
export interface WeddingDetails {
  brideName?: string;
  groomName?: string;
  childName?: string;
  /** Νονοί, joined into one line (older invitations only have this) */
  godparents?: string;
  godparentsList?: Person[];
  koumbaroiList?: Person[];
  brideParents?: string;
  groomParents?: string;
  koumbaroi?: string;
  reception?: {
    venue?: string;
    address?: string;
    mapUrl?: string;
    time?: string;
  };
  giftListUrl?: string;
  giftNote?: string;
  bankAccounts?: BankAccount[];
  showCountdown?: boolean;
}

export interface Guest {
  _id?: string;
  invitationId: string | { _id: string; title: string };
  name: string;
  email: string;
  phone?: string;
  /** Total people in this response (adults + children); 0 when declined */
  numberOfGuests: number;
  adults?: number;
  children?: number;
  rsvpStatus: 'pending' | 'confirmed' | 'declined';
  dietaryRestrictions?: string;
  message?: string;
  respondedAt?: Date;
  createdAt?: Date;
}

/** Data a guest sends when responding */
export interface RsvpRequest {
  name: string;
  rsvpStatus: 'confirmed' | 'declined';
  adults?: number;
  children?: number;
  email?: string;
  phone?: string;
  message?: string;
  dietaryRestrictions?: string;
  /** Sent when changing an earlier answer from the same browser */
  guestId?: string;
  editToken?: string;
}

export interface RsvpResult {
  guest: Guest;
  /** Secret that lets this browser change the answer later */
  editToken: string;
  /** true when an earlier answer was changed instead of a new one created */
  updated: boolean;
}

export interface Theme {
  _id?: string;
  name: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  fontFamily: string;
  backgroundImage?: string;
  isDefault: boolean;
  createdAt?: Date;
}

export interface User {
  _id?: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface DashboardStats {
  totalInvitations: number;
  activeInvitations: number;
  totalGuests: number;
  confirmedGuests: number;
  pendingResponses: number;
  declinedGuests: number;
}
