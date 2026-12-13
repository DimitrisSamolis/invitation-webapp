import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SlicePipe } from '@angular/common';
import { GuestService } from '../../../services/guest.service';
import { Guest } from '../../../models/models';
import { I18nService } from '../../../i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../../i18n/translate.pipe';
import { partyText } from '../../../utils/rsvp-rules';

@Component({
  selector: 'app-guests',
  standalone: true,
  imports: [
    RouterLink,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatChipsModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    SlicePipe,
    TranslatePipe,
    LocalDatePipe
  ],
  templateUrl: './guests.component.html',
  styleUrl: './guests.component.scss'
})
export class GuestsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private guestService = inject(GuestService);
  private snackBar = inject(MatSnackBar);
  private i18n = inject(I18nService);

  guests: Guest[] = [];
  loading = true;
  invitationId: string | null = null;
  displayedColumns = ['name', 'invitation', 'numberOfGuests', 'rsvpStatus', 'message', 'respondedAt', 'actions'];

  constructor() { }

  ngOnInit() {
    this.invitationId = this.route.snapshot.paramMap.get('invitationId');
    this.loadGuests();
  }

  private notify(key: string, duration = 3000) {
    this.snackBar.open(this.i18n.t(key), this.i18n.t('common.close'), { duration });
  }

  loadGuests() {
    const request = this.invitationId
      ? this.guestService.getByInvitation(this.invitationId)
      : this.guestService.getAll();

    request.subscribe({
      next: (data) => {
        this.guests = data;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.notify('guests.loadFailed');
      }
    });
  }

  getStatusCount(status: string): number {
    return this.guests.filter(g => g.rsvpStatus === status).length;
  }

  /** Adults/children of a response; older responses only stored a total. */
  private partyOf(guest: Guest): { adults: number; children: number } {
    if (guest.adults !== undefined && guest.adults !== null) {
      return { adults: guest.adults, children: guest.children || 0 };
    }
    return { adults: guest.numberOfGuests || 0, children: 0 };
  }

  /** People attending across all confirmed responses */
  get headcount(): { adults: number; children: number; total: number } {
    let adults = 0;
    let children = 0;
    for (const g of this.guests) {
      if (g.rsvpStatus !== 'confirmed') continue;
      const p = this.partyOf(g);
      adults += p.adults;
      children += p.children;
    }
    return { adults, children, total: adults + children };
  }

  partyLabel(guest: Guest): string {
    if (guest.rsvpStatus === 'declined') return '-';
    const p = this.partyOf(guest);
    return partyText((key, params) => this.i18n.t(key, params), p.adults, p.children);
  }

  headcountLabel(): string {
    const h = this.headcount;
    return partyText((key, params) => this.i18n.t(key, params), h.adults, h.children);
  }

  getInvitationTitle(guest: Guest): string {
    if (!guest.invitationId) return '';
    if (typeof guest.invitationId === 'string') return '';
    return guest.invitationId.title || '';
  }

  updateStatus(guest: Guest, status: Guest['rsvpStatus']) {
    this.guestService.updateRsvpStatus(guest._id!, status).subscribe({
      next: (updated) => {
        const index = this.guests.findIndex(g => g._id === guest._id);
        if (index !== -1) {
          this.guests[index] = updated;
          // Reassign array to trigger change detection
          this.guests = [...this.guests];
        }
        this.notify('guests.statusUpdated', 2000);
      },
      error: () => {
        this.notify('guests.statusUpdateFailed');
      }
    });
  }

  deleteGuest(guest: Guest) {
    if (confirm(this.i18n.t('guests.confirmRemove', { name: guest.name }))) {
      this.guestService.delete(guest._id!).subscribe({
        next: () => {
          this.guests = this.guests.filter(g => g._id !== guest._id);
          this.notify('guests.removed', 2000);
        },
        error: () => {
          this.notify('guests.removeFailed');
        }
      });
    }
  }
}
