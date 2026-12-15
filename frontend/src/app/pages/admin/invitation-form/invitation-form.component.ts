import { Component, OnInit, ViewChild, ElementRef, effect } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormArray, FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { DateAdapter, MatNativeDateModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatTabsModule } from '@angular/material/tabs';
import { MatDividerModule } from '@angular/material/divider';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { Clipboard, ClipboardModule } from '@angular/cdk/clipboard';
import { InvitationService } from '../../../services/invitation.service';
import { ThemeService } from '../../../services/theme.service';
import { Theme, Invitation, BankAccount, Person } from '../../../models/models';

// Links shown to guests must be web links
const WEB_LINK = /^https?:\/\/\S+$/i;
import { AnimationCanvasComponent } from '../../../components/animation-canvas/animation-canvas.component';
import { I18nService, LANGUAGES, Lang } from '../../../i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../../i18n/translate.pipe';
import { compressImage, ImageCompressError } from '../../../utils/image-compress';
import { WeddingPageComponent } from '../../invitation-view/wedding-page/wedding-page.component';
import { hasChild, hasCouple, usesCeremonyPage } from '../../../utils/event-kind';
import {
  MAX_PEOPLE, PersonRole, joinNames, peopleFromLegacy, personLabelKey, roleLabelKey
} from '../../../utils/people';

type PeopleListName = 'koumbaroiList' | 'godparentsList';

// Interface for built-in themes
interface BuiltInTheme {
  id: string;
  name: string;
  description: string;
  gradient: string;
  primaryColor: string;
  accentColor: string;
  animation: 'confetti' | 'hearts' | 'balloons' | 'sparkles' | 'stars' | 'fireworks';
}

@Component({
  selector: 'app-invitation-form',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatExpansionModule,
    MatTooltipModule,
    MatTabsModule,
    MatDividerModule,
    MatButtonToggleModule,
    ClipboardModule,
    MatDialogModule,
    AnimationCanvasComponent,
    WeddingPageComponent,
    TranslatePipe,
    LocalDatePipe
  ],
  templateUrl: './invitation-form.component.html',
  styleUrl: './invitation-form.component.scss'
})
export class InvitationFormComponent implements OnInit {
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  invitationForm: FormGroup;
  themes: Theme[] = [];
  isEdit = false;
  saving = false;
  invitationId: string | null = null;
  createdInvitation: Invitation | null = null;

  // Image upload properties
  imageSourceMode: 'url' | 'upload' = 'url';
  imagePreview: string | null = null;
  isDragging = false;
  showPreview = true;
  previewDevice: 'desktop' | 'phone' = 'desktop';
  previewShowDetails = false;
  selectedBuiltInTheme: string | null = null;
  languages = LANGUAGES;
  // Largest photo accepted for processing; it is resized and compressed before saving
  private readonly MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
  processingImage = false;

  // Built-in animated themes
  builtInThemes: { [eventType: string]: BuiltInTheme[] } = {
    wedding: [
      { id: 'romantic-rose', name: 'Romantic Rose', description: 'Floating hearts', gradient: 'linear-gradient(135deg, #e91e63 0%, #f8bbd9 100%)', primaryColor: '#e91e63', accentColor: '#f8bbd9', animation: 'hearts' },
      { id: 'elegant-gold', name: 'Elegant Gold', description: 'Golden sparkles', gradient: 'linear-gradient(135deg, #bf953f 0%, #fcf6ba 50%, #b38728 100%)', primaryColor: '#bf953f', accentColor: '#fcf6ba', animation: 'sparkles' },
      { id: 'classic-white', name: 'Classic White', description: 'Subtle stars', gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', primaryColor: '#667eea', accentColor: '#764ba2', animation: 'stars' }
    ],
    birthday: [
      { id: 'party-confetti', name: 'Party Confetti', description: 'Colorful confetti', gradient: 'linear-gradient(135deg, #ff6b6b 0%, #ffd93d 100%)', primaryColor: '#ff6b6b', accentColor: '#ffd93d', animation: 'confetti' },
      { id: 'balloon-fiesta', name: 'Balloon Fiesta', description: 'Flying balloons', gradient: 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)', primaryColor: '#ff6b95', accentColor: '#fed6e3', animation: 'balloons' },
      { id: 'cosmic-party', name: 'Cosmic Party', description: 'Starry night', gradient: 'linear-gradient(135deg, #0c0c3d 0%, #4a00e0 100%)', primaryColor: '#8e2de2', accentColor: '#4a00e0', animation: 'stars' },
      { id: 'candy-pop', name: 'Candy Pop', description: 'Sweet sparkles', gradient: 'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)', primaryColor: '#ff9a9e', accentColor: '#fecfef', animation: 'sparkles' }
    ],
    baptism: [
      { id: 'little-angel', name: 'Little Angel', description: 'Twinkling stars', gradient: 'linear-gradient(135deg, #8ec5fc 0%, #e0c3fc 100%)', primaryColor: '#6a8fc7', accentColor: '#e0c3fc', animation: 'stars' },
      { id: 'sweet-blossom', name: 'Sweet Blossom', description: 'Floating hearts', gradient: 'linear-gradient(135deg, #f6d5e5 0%, #fbeee6 100%)', primaryColor: '#c9879f', accentColor: '#fbeee6', animation: 'hearts' },
      { id: 'olive-branch', name: 'Olive Branch', description: 'Soft sparkles', gradient: 'linear-gradient(135deg, #a8b89a 0%, #f1ede4 100%)', primaryColor: '#7d8b6a', accentColor: '#f1ede4', animation: 'sparkles' },
      { id: 'balloon-baby', name: 'Balloon Party', description: 'Flying balloons', gradient: 'linear-gradient(135deg, #fddb92 0%, #d1fdff 100%)', primaryColor: '#d4a24c', accentColor: '#d1fdff', animation: 'balloons' }
    ],
    corporate: [
      { id: 'professional-blue', name: 'Professional Blue', description: 'Elegant stars', gradient: 'linear-gradient(135deg, #1a237e 0%, #534bae 100%)', primaryColor: '#1a237e', accentColor: '#534bae', animation: 'stars' },
      { id: 'modern-slate', name: 'Modern Slate', description: 'Subtle sparkles', gradient: 'linear-gradient(135deg, #2c3e50 0%, #4ca1af 100%)', primaryColor: '#2c3e50', accentColor: '#4ca1af', animation: 'sparkles' }
    ],
    party: [
      { id: 'neon-nights', name: 'Neon Nights', description: 'Fireworks show', gradient: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)', primaryColor: '#ff00ff', accentColor: '#00ffff', animation: 'fireworks' },
      { id: 'disco-fever', name: 'Disco Fever', description: 'Party confetti', gradient: 'linear-gradient(135deg, #fc466b 0%, #3f5efb 100%)', primaryColor: '#fc466b', accentColor: '#3f5efb', animation: 'confetti' },
      { id: 'tropical-vibes', name: 'Tropical Vibes', description: 'Fun balloons', gradient: 'linear-gradient(135deg, #f857a6 0%, #ff5858 50%, #ffb347 100%)', primaryColor: '#f857a6', accentColor: '#ffb347', animation: 'balloons' },
      { id: 'retro-wave', name: 'Retro Wave', description: 'Synthwave sparkles', gradient: 'linear-gradient(135deg, #ff0084 0%, #33001b 100%)', primaryColor: '#ff0084', accentColor: '#33001b', animation: 'sparkles' }
    ],
    other: [
      { id: 'minimal-clean', name: 'Minimal Clean', description: 'Simple elegance', gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', primaryColor: '#667eea', accentColor: '#764ba2', animation: 'stars' },
      { id: 'sunset-glow', name: 'Sunset Glow', description: 'Warm sparkles', gradient: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)', primaryColor: '#fa709a', accentColor: '#fee140', animation: 'sparkles' },
      { id: 'cherry-blossom', name: 'Cherry Blossom', description: 'Floating petals', gradient: 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)', primaryColor: '#fcb69f', accentColor: '#ffecd2', animation: 'hearts' }
    ]
  };

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private invitationService: InvitationService,
    private themeService: ThemeService,
    private snackBar: MatSnackBar,
    private clipboard: Clipboard,
    private dialog: MatDialog,
    private i18n: I18nService,
    private dateAdapter: DateAdapter<Date>
  ) {
    // Datepicker month/day names follow the UI language
    effect(() => this.dateAdapter.setLocale(this.i18n.locale()));

    this.invitationForm = this.fb.group({
      // Language guests see by default. New invitations start with the creator's UI language.
      language: [this.i18n.lang(), Validators.required],
      title: ['', Validators.required],
      eventType: ['wedding', Validators.required],
      eventDate: ['', Validators.required],
      eventTime: ['', Validators.required],
      venue: ['', Validators.required],
      venueAddress: ['', Validators.required],
      venueMapUrl: [''],
      description: [''],
      dressCode: [''],
      additionalInfo: [''],
      theme: [''],
      hostName: ['', Validators.required],
      hostContact: [''],
      hostEmail: [''],
      rsvpDeadline: [''],
      maxGuests: [''],
      isActive: [true],
      selectedThemeId: [''],
      spotifyPlaylistUrl: [''],
      // Wedding-only details (the main venue/date/time is the church ceremony)
      wedding: this.fb.group({
        brideName: ['', Validators.maxLength(80)],
        groomName: ['', Validators.maxLength(80)],
        childName: ['', Validators.maxLength(80)],
        godparents: ['', Validators.maxLength(300)],
        brideParents: ['', Validators.maxLength(200)],
        groomParents: ['', Validators.maxLength(200)],
        koumbaroi: ['', Validators.maxLength(300)],
        reception: this.fb.group({
          venue: ['', Validators.maxLength(200)],
          address: ['', Validators.maxLength(300)],
          mapUrl: ['', Validators.pattern(WEB_LINK)],
          time: ['', Validators.maxLength(20)]
        }),
        giftListUrl: ['', Validators.pattern(WEB_LINK)],
        giftNote: ['', Validators.maxLength(1000)],
        bankAccounts: this.fb.array<FormGroup>([]),
        koumbaroiList: this.fb.array<FormGroup>([]),
        godparentsList: this.fb.array<FormGroup>([]),
        showCountdown: [true]
      }),
      customStyles: this.fb.group({
        primaryColor: ['#667eea'],
        accentColor: ['#764ba2'],
        backgroundImage: [''],
        animation: ['none'],
        titleFont: ['Pacifico'],
        titleSize: ['2.5'],
        titleColor: ['#ffffff'],
        subtitleFont: ['Roboto'],
        subtitleSize: ['1.1'],
        subtitleColor: ['#ffffff']
      })
    });

    // Keep the live preview's invitation object in sync with the form
    this.previewInvitation = this.buildPreviewInvitation();
    this.invitationForm.valueChanges.subscribe(() => {
      this.previewInvitation = this.buildPreviewInvitation();
    });

    // On phones the form comes first; the preview opens from the button at the bottom
    this.showPreview = typeof window === 'undefined' || window.matchMedia('(min-width: 1100px)').matches;

    // Weddings/baptisms: fill "Host Name" from the couple's (or parents') names until the creator types their own
    let autoHostName = '';
    this.invitationForm.get('wedding')?.valueChanges.subscribe(() => {
      if (!this.isWedding) return;
      const host = this.invitationForm.get('hostName');
      const couple = this.coupleNames();
      if (couple && (!host?.value || host.value === autoHostName)) {
        autoHostName = couple;
        host?.setValue(couple, { emitEvent: false });
      }
    });
  }

  /** Wedding, baptism or wedding + baptism: shows the extra sections and the full-page preview */
  get isWedding(): boolean {
    return usesCeremonyPage(this.invitationForm.get('eventType')?.value);
  }

  /** Bride & groom fields are labelled as mother & father for a baptism on its own */
  get hasCouple(): boolean {
    return hasCouple(this.invitationForm.get('eventType')?.value);
  }

  get hasChild(): boolean {
    return hasChild(this.invitationForm.get('eventType')?.value);
  }

  /** Invitation built from the current form values, for the wedding page preview */
  previewInvitation!: Invitation;

  private buildPreviewInvitation(): Invitation {
    const v = this.invitationForm.getRawValue();
    return { ...v, _id: this.invitationId || 'preview', isActive: true } as Invitation;
  }

  get bankAccounts(): FormArray<FormGroup> {
    return this.invitationForm.get('wedding.bankAccounts') as FormArray<FormGroup>;
  }

  /** "Maria & George" from the bride and groom names */
  coupleNames(): string {
    const w = this.invitationForm.get('wedding')?.value || {};
    return [w.brideName, w.groomName].map((n: string) => (n || '').trim()).filter(Boolean).join(' & ');
  }

  private bankAccountGroup(account?: Partial<BankAccount>): FormGroup {
    return this.fb.group({
      holder: [account?.holder || '', Validators.maxLength(120)],
      bank: [account?.bank || '', Validators.maxLength(80)],
      iban: [account?.iban || '', [Validators.maxLength(40), Validators.pattern(/^[A-Za-z]{2}[0-9A-Za-z ]{10,38}$/)]]
    });
  }

  get canAddBankAccount(): boolean {
    return this.bankAccounts.length < 5;
  }

  addBankAccount() {
    if (this.canAddBankAccount) {
      this.bankAccounts.push(this.bankAccountGroup());
    }
  }

  removeBankAccount(index: number) {
    this.bankAccounts.removeAt(index);
  }

  // ---- Koumbaroi & godparents: any number of people, each a man or a woman ----

  peopleList(list: PeopleListName): FormArray<FormGroup> {
    return this.invitationForm.get(`wedding.${list}`) as FormArray<FormGroup>;
  }

  get koumbaroiList(): FormArray<FormGroup> {
    return this.peopleList('koumbaroiList');
  }

  get godparentsList(): FormArray<FormGroup> {
    return this.peopleList('godparentsList');
  }

  private personGroup(person?: Partial<Person>): FormGroup {
    return this.fb.group({
      name: [person?.name || '', Validators.maxLength(80)],
      gender: [person?.gender === 'f' ? 'f' : 'm']
    });
  }

  canAddPerson(list: PeopleListName): boolean {
    return this.peopleList(list).length < MAX_PEOPLE;
  }

  addPerson(list: PeopleListName) {
    if (this.canAddPerson(list)) {
      this.peopleList(list).push(this.personGroup());
    }
  }

  removePerson(list: PeopleListName, index: number) {
    this.peopleList(list).removeAt(index);
  }

  /** Section heading that follows the people added: "Κουμπάρος", "Κουμπάρα", "Κουμπάρες", "Κουμπάροι"... */
  roleLabel(role: PersonRole): string {
    const list = role === 'koumbaros' ? this.koumbaroiList : this.godparentsList;
    return this.i18n.t(roleLabelKey(role, list.getRawValue() as Person[]));
  }

  /** Label for one row: "Κουμπάρος"/"Κουμπάρα", "Νονός"/"Νονά" */
  personLabel(role: PersonRole, gender: Person['gender']): string {
    return this.i18n.t(personLabelKey(role, gender));
  }

  /** Fill a list from the saved invitation; older invitations only have one text line */
  private fillPeople(list: PeopleListName, people: Person[] | undefined, legacy: string | undefined) {
    const array = this.peopleList(list);
    array.clear();
    const source = people?.length ? people : peopleFromLegacy(legacy);
    source.slice(0, MAX_PEOPLE).forEach(person => array.push(this.personGroup(person)));
  }

  ngOnInit() {
    this.loadThemes();

    this.invitationId = this.route.snapshot.paramMap.get('id');
    if (this.invitationId) {
      this.isEdit = true;
      this.loadInvitation();
    }
  }

  loadThemes() {
    this.themeService.getAll().subscribe({
      next: (data) => {
        this.themes = data;
      }
    });
  }

  loadInvitation() {
    if (!this.invitationId) return;

    this.invitationService.getById(this.invitationId).subscribe({
      next: (invitation) => {
        this.invitationForm.patchValue({
          ...invitation,
          language: invitation.language === 'el' ? 'el' : 'en',
          eventDate: new Date(invitation.eventDate),
          rsvpDeadline: invitation.rsvpDeadline ? new Date(invitation.rsvpDeadline) : null
        });

        // FormArray.patchValue only fills existing rows, so rebuild the bank accounts
        this.bankAccounts.clear();
        (invitation.wedding?.bankAccounts || []).slice(0, 5)
          .forEach(account => this.bankAccounts.push(this.bankAccountGroup(account)));
        this.fillPeople('koumbaroiList', invitation.wedding?.koumbaroiList, invitation.wedding?.koumbaroi);
        this.fillPeople('godparentsList', invitation.wedding?.godparentsList, invitation.wedding?.godparents);

        // Restore the selected built-in theme
        if (invitation.selectedThemeId) {
          this.selectedBuiltInTheme = invitation.selectedThemeId;
        }

        // Restore background image preview if exists
        if (invitation.customStyles?.backgroundImage) {
          this.imagePreview = invitation.customStyles.backgroundImage;
        }
      },
      error: () => {
        this.notify('form.loadFailed');
        this.router.navigate(['/admin/invitations']);
      }
    });
  }

  private notify(key: string, duration = 3000) {
    this.snackBar.open(this.i18n.t(key), this.i18n.t('common.close'), { duration });
  }

  /** Language used by the live preview: the language guests will see. */
  get previewLang(): Lang {
    return this.invitationForm.get('language')?.value === 'el' ? 'el' : 'en';
  }

  getShareableLink(): string {
    if (!this.createdInvitation) return '';
    return `${window.location.origin}/invitation/${this.createdInvitation._id}`;
  }

  copyLink() {
    const link = this.getShareableLink();
    this.clipboard.copy(link);
    this.notify('form.linkCopied', 2000);
  }

  onSubmit() {
    if (this.invitationForm.invalid) return;

    this.saving = true;
    // The slug is generated on the server from the title (Unicode-safe, so Greek titles work)
    const formData = this.invitationForm.value;

    // Drop empty rows, and keep the one-line name fields in step with the lists
    if (formData.wedding) {
      const clean = (people: Person[] = []) => people
        .map(p => ({ name: (p.name || '').trim(), gender: p.gender === 'f' ? 'f' as const : 'm' as const }))
        .filter(p => p.name);
      formData.wedding.koumbaroiList = clean(formData.wedding.koumbaroiList);
      formData.wedding.godparentsList = clean(formData.wedding.godparentsList);
      formData.wedding.koumbaroi = joinNames(formData.wedding.koumbaroiList);
      formData.wedding.godparents = joinNames(formData.wedding.godparentsList);
    }

    const request = this.isEdit
      ? this.invitationService.update(this.invitationId!, formData)
      : this.invitationService.create(formData);

    request.subscribe({
      next: (invitation) => {
        if (this.isEdit) {
          this.notify('form.updated');
          this.router.navigate(['/admin/invitations']);
        } else {
          // Show success card with shareable link
          this.createdInvitation = invitation;
          this.saving = false;
        }
      },
      error: (err) => {
        const message = err.error?.message
          || err.error?.errors?.map((e: { msg: string }) => e.msg).join(', ')
          || this.i18n.t('form.saveFailed');
        this.snackBar.open(message, this.i18n.t('common.close'), { duration: 3000 });
        this.saving = false;
      }
    });
  }

  // Image source mode toggle
  setImageSourceMode(mode: 'url' | 'upload') {
    this.imageSourceMode = mode;
  }

  // File selection handler
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleFile(input.files[0]);
    }
  }

  // Drag and drop handlers
  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;

    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.handleFile(event.dataTransfer.files[0]);
    }
  }

  // Process the selected file: resize and compress so guests download a small image
  private async handleFile(file: File) {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      this.notify('form.selectImage');
      return;
    }

    // Reject files too big to process in the browser
    if (file.size > this.MAX_FILE_SIZE) {
      this.notify('form.imageTooLarge');
      return;
    }

    this.processingImage = true;
    try {
      const result = await compressImage(file);
      this.imagePreview = result;
      this.invitationForm.get('customStyles.backgroundImage')?.setValue(result);
    } catch (err) {
      const tooLarge = err instanceof ImageCompressError && err.reason === 'too-large';
      this.notify(tooLarge ? 'form.gifTooLarge' : 'form.imageReadFailed');
    } finally {
      this.processingImage = false;
      if (this.fileInput) {
        this.fileInput.nativeElement.value = '';
      }
    }
  }

  // Remove background image
  removeBackgroundImage() {
    this.imagePreview = null;
    this.invitationForm.get('customStyles.backgroundImage')?.setValue('');
    if (this.fileInput) {
      this.fileInput.nativeElement.value = '';
    }
  }

  // Preview toggle
  togglePreview() {
    this.showPreview = !this.showPreview;
  }

  // Set preview device type
  setPreviewDevice(device: 'desktop' | 'phone') {
    this.previewDevice = device;
  }

  // Get event icon for preview
  getEventIcon(eventType: string): string {
    const icons: { [key: string]: string } = {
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

  // Toggle preview details view
  togglePreviewDetails(): void {
    this.previewShowDetails = !this.previewShowDetails;
  }

  // Close preview details
  closePreviewDetails(): void {
    this.previewShowDetails = false;
  }

  // Preview color methods
  getPreviewPrimaryColor(): string {
    return this.invitationForm.get('customStyles.primaryColor')?.value || '#667eea';
  }

  getPreviewAccentColor(): string {
    return this.invitationForm.get('customStyles.accentColor')?.value || '#764ba2';
  }

  getPreviewBackgroundImage(): string {
    const bgImage = this.invitationForm.get('customStyles.backgroundImage')?.value;
    if (bgImage) {
      return `url('${bgImage}')`;
    }
    return 'none';
  }

  // Preview text styling methods
  getPreviewTitleFont(): string {
    return this.invitationForm.get('customStyles.titleFont')?.value || 'Pacifico';
  }

  getPreviewTitleSize(): string {
    const value = this.invitationForm.get('customStyles.titleSize')?.value;
    return value ? String(value) : '2.5';
  }

  getPreviewTitleColor(): string {
    return this.invitationForm.get('customStyles.titleColor')?.value || '#ffffff';
  }

  getPreviewSubtitleFont(): string {
    return this.invitationForm.get('customStyles.subtitleFont')?.value || 'Roboto';
  }

  getPreviewSubtitleSize(): string {
    const value = this.invitationForm.get('customStyles.subtitleSize')?.value;
    return value ? String(value) : '1.1';
  }

  getPreviewSubtitleColor(): string {
    return this.invitationForm.get('customStyles.subtitleColor')?.value || '#ffffff';
  }

  // Get themes for current event type
  getThemesForEventType(): BuiltInTheme[] {
    const eventType = this.invitationForm.get('eventType')?.value || 'wedding';
    // Wedding + baptism offers both the wedding and the baptism themes
    if (eventType === 'wedding-baptism') {
      return [...this.builtInThemes['wedding'], ...this.builtInThemes['baptism']];
    }
    return this.builtInThemes[eventType] || this.builtInThemes['other'];
  }

  // Handle event type change
  onEventTypeChange(eventType: string) {
    // Clear selected theme when event type changes
    this.selectedBuiltInTheme = null;
  }

  // Select a built-in theme (click again to deselect)
  selectBuiltInTheme(theme: BuiltInTheme) {
    if (this.selectedBuiltInTheme === theme.id) {
      // Deselect - reset to defaults
      this.selectedBuiltInTheme = null;
      this.invitationForm.patchValue({
        selectedThemeId: '',
        customStyles: {
          primaryColor: '#667eea',
          accentColor: '#764ba2',
          animation: 'none'
        }
      });
    } else {
      // Select the theme
      this.selectedBuiltInTheme = theme.id;
      this.invitationForm.patchValue({
        selectedThemeId: theme.id,
        customStyles: {
          primaryColor: theme.primaryColor,
          accentColor: theme.accentColor,
          animation: theme.animation
        }
      });
    }
  }

  // Get currently selected theme
  getSelectedTheme(): BuiltInTheme | null {
    if (!this.selectedBuiltInTheme) return null;
    const themes = this.getThemesForEventType();
    return themes.find(t => t.id === this.selectedBuiltInTheme) || null;
  }
}
