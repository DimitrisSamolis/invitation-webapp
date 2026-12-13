import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { InvitationService } from '../../services/invitation.service';
import { GuestService } from '../../services/guest.service';
import { RsvpMemoryService, StoredRsvp } from '../../services/rsvp-memory.service';
import { Invitation, RsvpRequest } from '../../models/models';
import { I18nService } from '../../i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../i18n/translate.pipe';
import { LanguageToggleComponent } from '../../components/language-toggle/language-toggle.component';
import { isRsvpClosed, maxPartySize, rsvpErrorKey } from '../../utils/rsvp-rules';

@Component({
  selector: 'app-rsvp',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    TranslatePipe,
    LocalDatePipe,
    LanguageToggleComponent
  ],
  templateUrl: './rsvp.component.html',
  styleUrl: './rsvp.component.scss'
})
export class RsvpComponent implements OnInit {
  invitation: Invitation | null = null;
  loading = true;
  submitting = false;
  submitted = false;
  updated = false;
  closed = false;
  maxParty = maxPartySize(null);
  previous: StoredRsvp | null = null;
  rsvpForm: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private fb: FormBuilder,
    private invitationService: InvitationService,
    private guestService: GuestService,
    private rsvpMemory: RsvpMemoryService,
    private snackBar: MatSnackBar,
    private i18n: I18nService
  ) {
    this.rsvpForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', Validators.maxLength(30)],
      rsvpStatus: ['confirmed', Validators.required],
      adults: [1],
      children: [0],
      dietaryRestrictions: ['', Validators.maxLength(500)],
      message: ['', Validators.maxLength(1000)]
    });
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.invitationService.getById(id).subscribe({
        next: (data) => {
          this.invitation = data;
          this.i18n.setLang(data.language === 'el' ? 'el' : 'en', false);
          this.closed = isRsvpClosed(data);
          this.maxParty = maxPartySize(data);
          this.prefill(id);
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
    }
  }

  /** Adult choices: 1..max */
  get adultOptions(): number[] {
    return Array.from({ length: this.maxParty }, (_, i) => i + 1);
  }

  /** Child choices: 0..(max - adults) */
  get childOptions(): number[] {
    const adults = Number(this.rsvpForm.get('adults')?.value) || 1;
    return Array.from({ length: Math.max(this.maxParty - adults, 0) + 1 }, (_, i) => i);
  }

  /** Keep children within the limit when the adult count changes */
  onAdultsChange() {
    const max = Math.max(this.maxParty - (Number(this.rsvpForm.get('adults')?.value) || 1), 0);
    if ((Number(this.rsvpForm.get('children')?.value) || 0) > max) {
      this.rsvpForm.get('children')?.setValue(max);
    }
  }

  private prefill(invitationId: string) {
    this.previous = this.rsvpMemory.get(invitationId);
    const p = this.previous;
    if (!p) return;
    const adults = Math.min(Math.max(p.adults, 1), this.maxParty);
    this.rsvpForm.patchValue({
      name: p.name,
      email: p.email,
      phone: p.phone,
      rsvpStatus: p.rsvpStatus === 'declined' ? 'declined' : 'confirmed',
      adults,
      children: Math.min(Math.max(p.children, 0), this.maxParty - adults),
      dietaryRestrictions: p.dietaryRestrictions,
      message: p.message
    });
  }

  onSubmit() {
    if (this.rsvpForm.invalid || !this.invitation || this.closed) return;

    this.submitting = true;
    const v = this.rsvpForm.value;
    const attending = v.rsvpStatus === 'confirmed';

    const request: RsvpRequest = {
      name: v.name,
      email: v.email,
      phone: v.phone || '',
      rsvpStatus: v.rsvpStatus,
      adults: attending ? Number(v.adults) : 0,
      children: attending ? Number(v.children) : 0,
      dietaryRestrictions: attending ? v.dietaryRestrictions || '' : '',
      message: v.message || ''
    };
    if (this.previous) {
      request.guestId = this.previous.guestId;
      request.editToken = this.previous.editToken;
    }

    this.guestService.submitRsvp(this.invitation._id!, request).subscribe({
      next: (result) => {
        this.rsvpMemory.saveResult(this.invitation!._id!, result);
        this.updated = result.updated;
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
