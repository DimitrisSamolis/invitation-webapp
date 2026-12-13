import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService, Lang } from './i18n.service';

/**
 * Usage:
 *   {{ 'common.save' | t }}
 *   {{ 'guest.hostedBy' | t: { name: hostName } }}
 *   {{ 'guest.invited' | t: null : 'el' }}   // force a language
 *
 * Impure so it re-renders when the language signal changes.
 */
@Pipe({ name: 't', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private i18n = inject(I18nService);

  transform(key: string, params?: Record<string, unknown> | null, lang?: Lang | null): string {
    return this.i18n.t(key, params, lang);
  }
}

/**
 * Locale-aware date formatting.
 *   {{ date | ldate }}             // 'long' format in the current language
 *   {{ date | ldate: 'medium' }}
 *   {{ date | ldate: 'long' : 'el' }}
 */
@Pipe({ name: 'ldate', standalone: true, pure: false })
export class LocalDatePipe implements PipeTransform {
  private i18n = inject(I18nService);

  transform(value: Date | string | number | null | undefined, format = 'long', lang?: Lang | null): string {
    return this.i18n.formatDate(value, format, lang);
  }
}
