import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Clipboard, ClipboardModule } from '@angular/cdk/clipboard';
import { BankAccount, Invitation, Person, WeddingDetails } from '../../../models/models';
import { PersonRole, joinNames, namedPeople, roleLabelKey } from '../../../utils/people';
import { StoredRsvp } from '../../../services/rsvp-memory.service';
import { I18nService, Lang } from '../../../i18n/i18n.service';
import { AnimationCanvasComponent, AnimationType } from '../../../components/animation-canvas/animation-canvas.component';
import { LanguageToggleComponent } from '../../../components/language-toggle/language-toggle.component';
import { isRsvpClosed, partyText } from '../../../utils/rsvp-rules';
import { calendarEventFor, directionsUrl, eventStart, googleCalendarUrl, icsContent } from '../../../utils/event-time';
import { hasChild as isChildType, hasCouple as isCoupleType } from '../../../utils/event-kind';

const ANIMATIONS: AnimationType[] = ['confetti', 'hearts', 'balloons', 'sparkles', 'stars', 'fireworks'];

/**
 * Mobile-first wedding website: hero with the couple's names, countdown,
 * ceremony and reception with directions, gifts, RSVP and contact.
 * Used for guests and, with `preview`, inside the creator's live preview.
 */
@Component({
  selector: 'app-wedding-page',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatSnackBarModule, ClipboardModule, AnimationCanvasComponent, LanguageToggleComponent],
  templateUrl: './wedding-page.component.html',
  styleUrl: './wedding-page.component.scss'
})
export class WeddingPageComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) invitation!: Invitation;
  /** Earlier answer saved in this browser */
  @Input() previous: StoredRsvp | null = null;
  /** Force a language (the creator's preview); null = current UI language */
  @Input() lang: Lang | null = null;
  /** Inside the creator's preview: no language toggle, buttons don't navigate */
  @Input() preview = false;
  @Output() rsvp = new EventEmitter<void>();

  @ViewChild('content') content?: ElementRef<HTMLElement>;
  @ViewChild('rsvpSection') rsvpSection?: ElementRef<HTMLElement>;
  @ViewChild('heroRsvp') heroRsvp?: ElementRef<HTMLElement>;

  private i18n = inject(I18nService);
  private clipboard = inject(Clipboard);
  private snackBar = inject(MatSnackBar);

  /** Ticks every second for the countdown */
  readonly now = signal(Date.now());
  private timer?: ReturnType<typeof setInterval>;

  /**
   * True while another RSVP button is on screen (the one on the first screen or in the RSVP section).
   * The sticky bar hides then, so guests never see two RSVP buttons at once.
   */
  readonly rsvpSectionVisible = signal(false);
  private observer?: IntersectionObserver;
  private visibleTargets = new Set<Element>();

  ngOnInit() {
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
  }

  ngAfterViewInit() {
    const targets = [this.heroRsvp?.nativeElement, this.rsvpSection?.nativeElement]
      .filter((el): el is HTMLElement => !!el);
    if (!targets.length || typeof IntersectionObserver === 'undefined') return;
    // Works in the creator's preview too: visibility is clipped by the preview's scroll area
    this.observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) this.visibleTargets.add(e.target);
        else this.visibleTargets.delete(e.target);
      }
      this.rsvpSectionVisible.set(this.visibleTargets.size > 0);
    }, { threshold: 0 });
    targets.forEach(el => this.observer!.observe(el));
  }

  ngOnDestroy() {
    clearInterval(this.timer);
    this.observer?.disconnect();
  }

  // ---- text helpers (translate in the forced language when previewing) ----

  t(key: string, params?: Record<string, unknown>): string {
    return this.i18n.t(key, params ?? null, this.lang);
  }

  date(value: Date | string | undefined, format = 'long'): string {
    return this.i18n.formatDate(value, format, this.lang);
  }

  party(adults: number, children: number): string {
    return partyText((key, params) => this.t(key, params ?? undefined), adults, children);
  }

  // ---- data ----

  get w(): WeddingDetails {
    return this.invitation.wedding || {};
  }

  get bride(): string {
    return (this.w.brideName || '').trim();
  }

  get groom(): string {
    return (this.w.groomName || '').trim();
  }

  get child(): string {
    return (this.w.childName || '').trim();
  }

  /** Wedding or wedding + baptism */
  get isCoupleEvent(): boolean {
    return isCoupleType(this.invitation.eventType);
  }

  /** Baptism or wedding + baptism */
  get isChildEvent(): boolean {
    return isChildType(this.invitation.eventType);
  }

  /** Baptism on its own: the child is the main name; bride/groom fields hold the parents */
  get isBaptismOnly(): boolean {
    return this.isChildEvent && !this.isCoupleEvent;
  }

  /** "Maria & George" (or the parents for a baptism) */
  parentsOrCouple(): string {
    return [this.bride, this.groom].filter(Boolean).join(' & ');
  }

  /** Main names: the couple, the child for a baptism, or the host name */
  coupleLine(): string {
    if (this.isBaptismOnly) return this.child || this.invitation.hostName;
    return this.parentsOrCouple() || this.invitation.hostName;
  }

  get ceremonyKey(): string {
    if (this.isBaptismOnly) return 'baptism.ceremony';
    return this.isChildEvent ? 'baptism.ceremonies' : 'wedding.ceremony';
  }

  get ruleIcon(): string {
    return this.isBaptismOnly ? 'child_care' : 'favorite';
  }

  /** Koumbaroi with a name (older invitations: split from the one-line field) */
  get koumbaroi(): Person[] {
    return namedPeople(this.w.koumbaroiList, this.w.koumbaroi);
  }

  get godparents(): Person[] {
    return namedPeople(this.w.godparentsList, this.w.godparents);
  }

  /** "Κουμπάρος" / "Κουμπάρα" / "Κουμπάρες" / "Κουμπάροι", "Νονός" / "Νονά" / "Νονές" / "Νονοί" */
  roleLabel(role: PersonRole, people: Person[]): string {
    return this.t(roleLabelKey(role, people));
  }

  names(people: Person[]): string {
    return joinNames(people);
  }

  get hasFamilies(): boolean {
    if (this.isBaptismOnly) return !!(this.parentsOrCouple() || this.godparents.length);
    return !!(this.w.brideParents || this.w.groomParents || this.koumbaroi.length
      || (this.isChildEvent && (this.child || this.godparents.length)));
  }

  get hasReception(): boolean {
    return !!(this.w.reception?.venue || this.w.reception?.address);
  }

  get bankAccounts(): BankAccount[] {
    return (this.w.bankAccounts || []).filter(a => a && a.iban);
  }

  get hasGifts(): boolean {
    return !!(this.w.giftListUrl || this.w.giftNote || this.bankAccounts.length);
  }

  get closed(): boolean {
    return isRsvpClosed(this.invitation);
  }

  get ceremonyDirections(): string {
    return directionsUrl(this.invitation.venueMapUrl, this.invitation.venue, this.invitation.venueAddress);
  }

  get receptionDirections(): string {
    const r = this.w.reception || {};
    return directionsUrl(r.mapUrl, r.venue, r.address);
  }

  /** Days/hours/minutes/seconds until the ceremony, or null when it has started */
  countdown(): { days: number; hours: number; minutes: number; seconds: number } | null {
    if (this.w.showCountdown === false) return null;
    const when = eventStart(this.invitation.eventDate, this.invitation.eventTime);
    if (!when) return null;
    const diff = Math.floor((when.start.getTime() - this.now()) / 1000);
    if (diff <= 0) return null;
    return {
      days: Math.floor(diff / 86400),
      hours: Math.floor((diff % 86400) / 3600),
      minutes: Math.floor((diff % 3600) / 60),
      seconds: diff % 60
    };
  }

  // ---- styling from the invitation's custom styles ----

  get primary(): string {
    return this.invitation.customStyles?.primaryColor || '#9c6b5e';
  }

  get accent(): string {
    return this.invitation.customStyles?.accentColor || '#e9d8c8';
  }

  get titleFont(): string {
    return this.invitation.customStyles?.titleFont || 'Great Vibes';
  }

  /** Photo behind the names; null keeps the colour gradient from the stylesheet */
  get heroImage(): string | null {
    const img = this.invitation.customStyles?.backgroundImage;
    return img ? `url('${img}')` : null;
  }

  get animation(): AnimationType {
    const a = this.invitation.customStyles?.animation as AnimationType | undefined;
    return a && ANIMATIONS.includes(a) ? a : 'none';
  }

  // ---- actions ----

  scrollToContent() {
    this.content?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Quick links on the first screen (ceremony, reception, gifts) */
  scrollToSection(id: string) {
    const root = this.content?.nativeElement;
    root?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** "26 Φεβρουαρίου 2027 · 18:00" on the first screen */
  heroWhen(): string {
    return [this.date(this.invitation.eventDate, 'full'), this.invitation.eventTime].filter(Boolean).join(' · ');
  }

  onRsvp() {
    if (!this.preview) this.rsvp.emit();
  }

  copyIban(iban: string) {
    this.clipboard.copy(iban.replace(/\s+/g, ''));
    this.snackBar.open(this.t('wedding.ibanCopied'), this.t('common.close'), { duration: 2000 });
  }

  private calendarDetails(): string {
    const lines = [
      this.invitation.title,
      `${this.t(this.ceremonyKey)}: ${[this.invitation.eventTime, this.invitation.venue].filter(Boolean).join(' · ')}`
    ];
    if (this.hasReception) {
      const r = this.w.reception || {};
      lines.push(`${this.t('wedding.reception')}: ${[r.time, r.venue].filter(Boolean).join(' · ')}`);
    }
    if (!this.preview && typeof window !== 'undefined') lines.push(window.location.href);
    return lines.join('\n');
  }

  googleCalendarLink(): string {
    const event = calendarEventFor(this.invitation, this.calendarDetails());
    return event ? googleCalendarUrl(event) : '';
  }

  downloadIcs() {
    if (this.preview) return;
    const event = calendarEventFor(this.invitation, this.calendarDetails());
    if (!event) return;
    const blob = new Blob([icsContent(event, `${this.invitation._id}@invitation-webapp`)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.isBaptismOnly ? 'baptism.ics' : 'wedding.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
