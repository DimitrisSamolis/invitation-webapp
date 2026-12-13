import { Injectable, computed, signal } from '@angular/core';
import { formatDate as ngFormatDate, registerLocaleData } from '@angular/common';
import localeEl from '@angular/common/locales/el';
import { DICTIONARY } from './dictionary';

registerLocaleData(localeEl);

export type Lang = 'el' | 'en';

export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'el', label: 'Ελληνικά' }
];

const STORAGE_KEY = 'app_lang';

/** Date formats per language. Keys are the names used with the `ldate` pipe. */
const DATE_FORMATS: Record<string, Record<Lang, string>> = {
  long: { en: 'EEEE, MMMM d, yyyy', el: 'EEEE, d MMMM y' },
  medium: { en: 'MMM d, y', el: 'd MMM y' },
  monthDay: { en: 'MMMM d', el: 'd MMMM' },
  full: { en: 'MMMM d, yyyy', el: 'd MMMM y' },
  short: { en: 'M/d/yy, h:mm a', el: 'd/M/yy, HH:mm' }
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  /** Language currently used to render the UI. */
  readonly lang = signal<Lang>(this.readStored() ?? 'en');
  readonly locale = computed(() => this.localeOf(this.lang()));

  constructor() {
    this.applyDocumentLang(this.lang());
  }

  /**
   * Change the UI language.
   * @param persist save as the user's preference (admin pages). Guest pages pass false
   *                so a guest's choice does not override the creator's preference.
   */
  setLang(lang: Lang, persist = true) {
    this.lang.set(lang);
    this.applyDocumentLang(lang);
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage unavailable */ }
    }
  }

  toggle(persist = true) {
    this.setLang(this.lang() === 'en' ? 'el' : 'en', persist);
  }

  /** Restore the saved preference (used when returning to admin pages). */
  restoreStored() {
    this.setLang(this.readStored() ?? 'en', false);
  }

  /**
   * Translate a key. `{name}` placeholders are replaced from `params`.
   * Pass `lang` to translate in a specific language instead of the current one.
   */
  t(key: string, params?: Record<string, unknown> | null, lang?: Lang | null): string {
    const l = lang ?? this.lang();
    const entry = DICTIONARY[key];
    let text = entry ? (entry[l] ?? entry.en) : key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.split(`{${k}}`).join(String(v ?? ''));
      }
    }
    return text;
  }

  formatDate(value: Date | string | number | null | undefined, format = 'long', lang?: Lang | null): string {
    if (value === null || value === undefined || value === '') return '';
    const l = lang ?? this.lang();
    const pattern = DATE_FORMATS[format]?.[l] ?? format;
    return ngFormatDate(value, pattern, this.localeOf(l));
  }

  private localeOf(lang: Lang) {
    return lang === 'el' ? 'el' : 'en-US';
  }

  private readStored(): Lang | null {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v === 'el' || v === 'en' ? v : null;
    } catch {
      return null;
    }
  }

  private applyDocumentLang(lang: Lang) {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }
}
