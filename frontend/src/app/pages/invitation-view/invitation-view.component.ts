import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { InvitationService } from '../../services/invitation.service';
import { Invitation } from '../../models/models';
import { AnimationCanvasComponent, AnimationType } from '../../components/animation-canvas/animation-canvas.component';
import { InvitationDetailsDialogComponent } from './invitation-details-dialog/invitation-details-dialog.component';
import { RsvpDialogComponent } from './rsvp-dialog/rsvp-dialog.component';
import { GuestService } from '../../services/guest.service';
import { RsvpMemoryService, StoredRsvp } from '../../services/rsvp-memory.service';
import { WeddingPageComponent } from './wedding-page/wedding-page.component';
import { usesCeremonyPage } from '../../utils/event-kind';
import { I18nService } from '../../i18n/i18n.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { LanguageToggleComponent } from '../../components/language-toggle/language-toggle.component';

@Component({
  selector: 'app-invitation-view',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDividerModule,
    MatDialogModule,
    AnimationCanvasComponent,
    TranslatePipe,
    LanguageToggleComponent,
    WeddingPageComponent
  ],
  templateUrl: './invitation-view.component.html',
  styleUrl: './invitation-view.component.scss'
})
export class InvitationViewComponent implements OnInit {
  invitation: Invitation | null = null;
  loading = true;
  envelopeClicked = false;
  /** Weddings open into a full page after the envelope */
  weddingOpened = false;
  /** Answer saved in this browser */
  previous: StoredRsvp | null = null;

  /** Wedding, baptism and wedding + baptism open into the full page */
  get isWedding(): boolean {
    return usesCeremonyPage(this.invitation?.eventType);
  }

  constructor(
    private route: ActivatedRoute,
    private invitationService: InvitationService,
    private dialog: MatDialog,
    private i18n: I18nService,
    private guestService: GuestService,
    private rsvpMemory: RsvpMemoryService
  ) { }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.invitationService.getById(id).subscribe({
        next: (data) => {
          this.invitation = data;
          // Guests see the language the creator chose; they can switch with the toggle
          this.i18n.setLang(data.language === 'el' ? 'el' : 'en', false);
          this.loading = false;
          this.refreshStoredAnswer(id);
        },
        error: () => {
          this.loading = false;
        }
      });
    }
  }

  /** Bring the answer saved in this browser up to date (the host may have changed or removed it). */
  private refreshStoredAnswer(invitationId: string) {
    const stored = this.rsvpMemory.get(invitationId);
    this.previous = stored;
    if (!stored) return;
    this.guestService.lookupRsvp(invitationId, stored.guestId, stored.editToken).subscribe({
      next: (guest) => {
        this.rsvpMemory.refresh(invitationId, guest);
        this.previous = this.rsvpMemory.get(invitationId);
      },
      error: (err) => {
        if (err?.status === 404) {
          this.rsvpMemory.clear(invitationId);
          this.previous = null;
        }
      }
    });
  }

  /** Envelope tapped: weddings open the full page, other events the details dialog */
  openInvitation() {
    if (!this.invitation) return;
    if (this.isWedding) {
      this.envelopeClicked = true;
      this.weddingOpened = true;
      window.scrollTo({ top: 0 });
      return;
    }
    this.openDetailsDialog();
  }

  openDetailsDialog() {
    if (!this.invitation) return;
    this.envelopeClicked = true;

    const dialogRef = this.dialog.open(InvitationDetailsDialogComponent, {
      data: { invitation: this.invitation, previous: this.rsvpMemory.get(this.invitation._id!) },
      panelClass: 'invitation-details-dialog-panel',
      maxWidth: '95vw',
      width: '500px'
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result === 'rsvp') {
        this.openRsvpDialog();
      }
    });
  }

  openRsvpDialog() {
    if (!this.invitation) return;

    const id = this.invitation._id!;
    // Phones: a bottom sheet across the full width; larger screens: a centred card
    const phone = window.matchMedia('(max-width: 600px)').matches;
    this.dialog.open(RsvpDialogComponent, {
      data: { invitation: this.invitation, previous: this.rsvpMemory.get(id) },
      panelClass: phone ? ['rsvp-dialog-panel', 'rsvp-sheet'] : 'rsvp-dialog-panel',
      width: phone ? '100vw' : undefined,
      maxWidth: phone ? '100vw' : '95vw',
      maxHeight: '92vh',
      position: phone ? { bottom: '0' } : undefined,
      // Don't focus the name field (and open the keyboard) before the guest has seen the form
      autoFocus: 'dialog'
    }).afterClosed().subscribe(() => {
      // Show the new answer on the page
      this.previous = this.rsvpMemory.get(id);
    });
  }

  getPrimaryColor(): string {
    return this.invitation?.customStyles?.primaryColor || '#667eea';
  }

  getAccentColor(): string {
    return this.invitation?.customStyles?.accentColor || '#764ba2';
  }

  getBackgroundImage(): string {
    if (this.invitation?.customStyles?.backgroundImage) {
      return `url('${this.invitation.customStyles.backgroundImage}')`;
    }
    return 'none';
  }

  getEventIcon(eventType: string): string {
    const icons: Record<string, string> = {
      wedding: 'favorite',
      baptism: 'child_care',
      'wedding-baptism': 'favorite',
      birthday: 'cake',
      corporate: 'business',
      party: 'celebration',
      other: 'event'
    };
    return icons[eventType] || 'event';
  }

  getAnimation(): string {
    return this.invitation?.customStyles?.animation || 'none';
  }

  getAnimationType(): AnimationType {
    const anim = this.invitation?.customStyles?.animation;
    if (anim === 'confetti' || anim === 'hearts' || anim === 'balloons' ||
      anim === 'sparkles' || anim === 'stars' || anim === 'fireworks') {
      return anim;
    }
    return 'none';
  }

  // Text styling methods
  getTitleFont(): string {
    return this.invitation?.customStyles?.titleFont || 'Pacifico';
  }

  getTitleSize(): string {
    const size = this.invitation?.customStyles?.titleSize || '2.5';
    return `${size}rem`;
  }

  getTitleColor(): string {
    return this.invitation?.customStyles?.titleColor || '#ffffff';
  }

  getSubtitleFont(): string {
    return this.invitation?.customStyles?.subtitleFont || 'Roboto';
  }

  getSubtitleSize(): string {
    const size = this.invitation?.customStyles?.subtitleSize || '1.1';
    return `${size}rem`;
  }

  getSubtitleColor(): string {
    return this.invitation?.customStyles?.subtitleColor || '#ffffff';
  }
}