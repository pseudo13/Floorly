import { Injectable, signal, inject } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { TranslateService } from '@ngx-translate/core';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  public readonly translate = inject(TranslateService);
  private http = inject(HttpClient);
  private readonly STORAGE_KEY = 'hanau-retail-language';
  private readonly SUPPORTED_LANGUAGES: readonly string[] = ['de', 'en', 'vi'];

  // Reactive signal: false until all i18n files load + use() called.
  // Components read this inside effects to know when first-render with params is safe.
  readonly translationReady = signal(false);

  constructor() {}

  get currentLang(): string {
    return this.translate.currentLang() ?? 'de';
  }

  init(): void {
    // Merge translations for all supported languages
    this.translate.addLangs([...this.SUPPORTED_LANGUAGES]);

    // Load ALL language files in parallel so translate params work immediately
    const loadPromises = this.SUPPORTED_LANGUAGES.map((lang) =>
      firstValueFrom(this.http.get<Record<string, string>>('/i18n/' + lang + '.json')),
    );
    Promise.all(loadPromises).then((translations) => {
      translations.forEach((data, i) => {
        this.translate.setTranslation(this.SUPPORTED_LANGUAGES[i], data as Record<string, string>);
      });
      // Determine initial language: localStorage > browser > fallback
      const saved = localStorage.getItem(this.STORAGE_KEY);
      let chosen = 'de';
      if (saved && SUPPORTED_LANG_MAP[saved]) {
        chosen = saved;
      } else {
        const browserLang = this.detectBrowserLanguage();
        if (SUPPORTED_LANG_MAP[browserLang]) {
          chosen = browserLang;
        }
      }
      this.translate.use(chosen);
      // Mark ready — triggers re-render of all parameterized translate pipes
      this.translationReady.set(true);
    });
  }

  getSupportedLanguages(): Array<{ code: string; label: string }> {
    const langs = ['en', 'de', 'vi'];
    return langs.map((code) => ({
      code,
      label: this.translate.translate(() => `language.${code}`)(),
    }));
  }

  setLanguage(lang: string): void {
    if (!SUPPORTED_LANG_MAP[lang]) {
      console.warn(`[LanguageService] Unsupported language: ${lang}, defaulting to de`);
      lang = 'de';
    }
    localStorage.setItem(this.STORAGE_KEY, lang);
    this.translate.use(lang);
  }

  getCategoryLabel(key: string): string {
    return this.translate.translate(`categories.${key}`, () => key)();
  }

  /** Return the raw category key for filtering (lowercased). */
  normalizeCategoryKey(cat: string): string {
    if (!cat) return '';
    const lower = cat.toLowerCase();
    if (lower.includes('discount')) return 'discount';
    if (lower.includes('supermarkt') || lower.includes('supermarket')) return 'supermarket';
    if (lower === 'grosshandel' || lower.includes('wholesale')) return 'grosshandel';
    if (lower === 'einkauf' || lower.includes('convenience')) return 'einkauf';
    if (lower.includes('feinkost')) return 'feinkost';
    return lower;
  }

  /** Check if a store's category matches the filter key (for filtering logic). */
  categoryMatches(storeCategory: string, filterKey: string): boolean {
    if (!filterKey) return true;
    const s = this.normalizeCategoryKey(storeCategory);
    const f = this.normalizeCategoryKey(filterKey);
    return s === f || s.includes(f) || f.includes(s);
  }

  /** Map backend retail_format to our canonical category key for revenuePerSqm lookup. */
  mapRetailFormatToCategory(retailFormat: string): string {
    if (!retailFormat) return 'supermarket';
    const lower = retailFormat.toLowerCase();
    if (lower.includes('discount')) return 'discount';
    if (lower.includes('supermarkt') || lower.includes('supermarket')) return 'supermarket';
    if (lower === 'grosshandel' || lower.includes('wholesale')) return 'grosshandel';
    if (lower.includes('feinkost')) return 'feinkost';
    return 'supermarket';
  }

  private detectBrowserLanguage(): string {
    try {
      const browser = navigator.language?.toLowerCase().slice(0, 2) || 'de';
      if (SUPPORTED_LANG_MAP[browser]) return browser;
      return 'de';
    } catch {
      return 'de';
    }
  }
}

const SUPPORTED_LANG_MAP: Record<string, true> = { de: true, en: true, vi: true };
