import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Clipboard, ClipboardModule } from '@angular/cdk/clipboard';
import { InvitationService } from '../../../services/invitation.service';
import { Invitation } from '../../../models/models';
import { I18nService } from '../../../i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../../i18n/translate.pipe';

@Component({
  selector: 'app-invitations',
  standalone: true,
  imports: [
    RouterLink,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatSlideToggleModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatDialogModule,
    MatTooltipModule,
    ClipboardModule,
    TranslatePipe,
    LocalDatePipe
  ],
  templateUrl: './invitations.component.html',
  styleUrl: './invitations.component.scss'
})
export class InvitationsComponent implements OnInit {
  invitations: Invitation[] = [];
  loading = true;
  displayedColumns = ['title', 'eventType', 'eventDate', 'venue', 'isActive', 'actions'];

  constructor(
    private invitationService: InvitationService,
    private snackBar: MatSnackBar,
    private clipboard: Clipboard,
    private i18n: I18nService
  ) { }

  ngOnInit() {
    this.loadInvitations();
  }

  private notify(key: string, duration = 3000) {
    this.snackBar.open(this.i18n.t(key), this.i18n.t('common.close'), { duration });
  }

  loadInvitations() {
    this.invitationService.getAll().subscribe({
      next: (data) => {
        this.invitations = data;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.notify('invitations.loadFailed');
      }
    });
  }

  copyLink(invitation: Invitation) {
    const link = `${window.location.origin}/invitation/${invitation._id}`;
    this.clipboard.copy(link);
    this.notify('invitations.linkCopied', 2000);
  }

  toggleActive(invitation: Invitation) {
    this.invitationService.toggleActive(invitation._id!, !invitation.isActive).subscribe({
      next: (updated) => {
        const index = this.invitations.findIndex(i => i._id === invitation._id);
        if (index !== -1) {
          this.invitations[index] = updated;
        }
      },
      error: () => {
        this.notify('invitations.updateFailed');
      }
    });
  }

  deleteInvitation(invitation: Invitation) {
    if (confirm(this.i18n.t('invitations.confirmDelete', { title: invitation.title }))) {
      this.invitationService.delete(invitation._id!).subscribe({
        next: () => {
          this.invitations = this.invitations.filter(i => i._id !== invitation._id);
          this.notify('invitations.deleted');
        },
        error: () => {
          this.notify('invitations.deleteFailed');
        }
      });
    }
  }
}
