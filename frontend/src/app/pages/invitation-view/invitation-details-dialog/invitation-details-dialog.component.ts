import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Invitation } from '../../../models/models';
import { StoredRsvp } from '../../../services/rsvp-memory.service';
import { I18nService } from '../../../i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../../i18n/translate.pipe';
import { isRsvpClosed, partyText } from '../../../utils/rsvp-rules';

export interface InvitationDetailsDialogData {
  invitation: Invitation;
  /** Earlier answer saved in this browser, if any */
  previous?: StoredRsvp | null;
}

@Component({
  selector: 'app-invitation-details-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatDialogModule,
    TranslatePipe,
    LocalDatePipe
  ],
  templateUrl: './invitation-details-dialog.component.html',
  styleUrl: './invitation-details-dialog.component.scss'
})
export class InvitationDetailsDialogComponent {
  readonly closed: boolean;
  readonly previous: StoredRsvp | null;

  constructor(
    public dialogRef: MatDialogRef<InvitationDetailsDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: InvitationDetailsDialogData,
    private i18n: I18nService
  ) {
    this.closed = isRsvpClosed(data.invitation);
    this.previous = data.previous ?? null;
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

  party(adults: number, children: number): string {
    return partyText((key, params) => this.i18n.t(key, params), adults, children);
  }

  onRsvpClick() {
    this.dialogRef.close('rsvp');
  }
}
