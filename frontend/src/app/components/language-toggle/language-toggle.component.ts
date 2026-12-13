import { Component, Input, inject } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { I18nService, LANGUAGES, Lang } from '../../i18n/i18n.service';

/** Small EL / EN switch. `persist=false` on guest pages so the choice is not saved. */
@Component({
  selector: 'app-language-toggle',
  standalone: true,
  imports: [MatButtonToggleModule],
  template: `
    <mat-button-toggle-group class="lang-toggle" [class.light]="light" hideSingleSelectionIndicator
      [value]="i18n.lang()" (change)="select($event.value)" aria-label="Language">
      @for (l of languages; track l.code) {
        <mat-button-toggle [value]="l.code" [attr.title]="l.label">{{ l.code.toUpperCase() }}</mat-button-toggle>
      }
    </mat-button-toggle-group>
  `,
  styles: [`
    .lang-toggle { height: 32px; align-items: center; border-radius: 16px; overflow: hidden; }
    .lang-toggle ::ng-deep .mat-button-toggle-label-content { line-height: 30px; padding: 0 10px; font-size: 13px; font-weight: 600; }
    .lang-toggle.light { background: rgba(255, 255, 255, 0.85); }
  `]
})
export class LanguageToggleComponent {
  @Input() persist = true;
  @Input() light = false;

  i18n = inject(I18nService);
  languages = LANGUAGES;

  select(lang: Lang) {
    this.i18n.setLang(lang, this.persist);
  }
}
