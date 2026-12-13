import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { GuestService } from '../../../services/guest.service';
import { RsvpMemoryService, StoredRsvp } from '../../../services/rsvp-memory.service';
import { Invitation, RsvpRequest, RsvpResult } from '../../../models/models';
import { I18nService } from '../../../i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../../i18n/translate.pipe';
import { isRsvpClosed, maxPartySize, partyText, rsvpErrorKey } from '../../../utils/rsvp-rules';

export interface RsvpDialogData {
  invitation: Invitation;
  /** Earlier answer saved in this browser, if any */
  previous?: StoredRsvp | null;
}

@Component({
  selector: 'app-rsvp-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatSnackBarModule,
    TranslatePipe,
    LocalDatePipe
  ],
  templateUrl: './rsvp-dialog.component.html',
  styleUrl: './rsvp-dialog.component.scss'
})
export class RsvpDialogComponent {
  rsvpForm: FormGroup;
  submitting = false;
  submitted = false;
  result: RsvpResult | null = null;

  readonly maxParty: number;
  readonly closed: boolean;
  readonly previous: StoredRsvp | null;

  constructor(
    private fb: FormBuilder,
    private guestService: GuestService,
    private rsvpMemory: RsvpMemoryService,
    private snackBar: MatSnackBar,
    private i18n: I18nService,
    public dialogRef: MatDialogRef<RsvpDialogComponent, RsvpResult | null>,
    @Inject(MAT_DIALOG_DATA) public data: RsvpDialogData
  ) {
    this.maxParty = maxPartySize(data.invitation);
    this.closed = isRsvpClosed(data.invitation);
    this.previous = data.previous ?? null;

    // Prefill from the earlier answer, clamped to the current limit
    const prev = this.previous;
    const adults = Math.min(Math.max(prev?.adults ?? 1, 1), this.maxParty);
    const children = Math.min(Math.max(prev?.children ?? 0, 0), this.maxParty - adults);

    this.rsvpForm = this.fb.group({
      name: [prev?.name || '', [Validators.required, Validators.maxLength(100)]],
      phone: [prev?.phone || '', Validators.maxLength(30)],
      rsvpStatus: [prev?.rsvpStatus === 'declined' ? 'declined' : 'confirmed', Validators.required],
      adults: [adults],
      children: [children],
      message: [prev?.message || '', Validators.maxLength(1000)]
    });
  }

  get attending(): boolean {
    return this.rsvpForm.get('rsvpStatus')?.value === 'confirmed';
  }

  setStatus(status: 'confirmed' | 'declined') {
    this.rsvpForm.get('rsvpStatus')?.setValue(status);
  }

  get adults(): number {
    return Number(this.rsvpForm.get('adults')?.value) || 0;
  }

  get children(): number {
    return Number(this.rsvpForm.get('children')?.value) || 0;
  }

  get partyFull(): boolean {
    return this.adults + this.children >= this.maxParty;
  }

  change(field: 'adults' | 'children', delta: 1 | -1) {
    const min = field === 'adults' ? 1 : 0;
    const current = field === 'adults' ? this.adults : this.children;
    const next = current + delta;
    if (next < min || (delta > 0 && this.partyFull)) return;
    this.rsvpForm.get(field)?.setValue(next);
  }

  party(adults: number, children: number): string {
    return partyText((key, params) => this.i18n.t(key, params), adults, children);
  }

  submit() {
    if (this.rsvpForm.invalid || this.closed) return;

    this.submitting = true;
    const v = this.rsvpForm.value;

    const request: RsvpRequest = {
      name: v.name,
      phone: v.phone || '',
      rsvpStatus: v.rsvpStatus,
      adults: this.attending ? this.adults : 0,
      children: this.attending ? this.children : 0,
      message: v.message || ''
    };
    if (this.previous) {
      request.guestId = this.previous.guestId;
      request.editToken = this.previous.editToken;
    }

    this.guestService.submitRsvp(this.data.invitation._id!, request).subscribe({
      next: (result) => {
        this.rsvpMemory.saveResult(this.data.invitation._id!, result);
        this.result = result;
        this.submitted = true;
        this.submitting = false;
      },
      error: (err) => {
        const message = this.i18n.t(rsvpErrorKey(err), { max: err?.error?.max ?? this.maxParty });
        this.snackBar.open(message, this.i18n.t('common.close'), { duration: 4000 });
        this.submitting = false;
      }
    });
  }
}
