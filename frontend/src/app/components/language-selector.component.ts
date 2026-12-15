import { Component, AfterViewInit, OnDestroy, OnInit, inject } from '@angular/core';
import { Subscription } from 'rxjs';
import { LanguageService } from '../services/language.service';
import { FormsModule } from '@angular/forms';

/** Represents a supported language option. */
interface LanguageOption {
  code: string;
  name: string;
  flag: string;
}

@Component({
  selector: 'app-language-selector',
  standalone: true,
  imports: [FormsModule],
  template: `
    <select [ngModel]="currentLang" (ngModelChange)="onLanguageChange($event)" class="lang-select">
      @for (lang of languages; track lang.code) {
        <option [value]="lang.code">{{ lang.flag }} {{ lang.name }}</option>
      }
    </select>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        margin-left: auto;
      }
      .lang-select {
        background: #161b22;
        color: #c9d1d9;
        border: 1px solid #30363d;
        border-radius: 6px;
        padding: 4px 8px;
        font-size: 13px;
        cursor: pointer;
        outline: none;
      }
      .lang-select:hover {
        border-color: #58a6ff;
      }
      .lang-select:focus {
        border-color: #58a6ff;
        box-shadow: 0 0 0 2px rgba(88, 166, 255, 0.2);
      }
      .lang-select option {
        background: #161b22;
        color: #c9d1d9;
      }
    `,
  ],
})
export class LanguageSelectorComponent implements OnInit, AfterViewInit, OnDestroy {
  private languageService = inject(LanguageService);

  currentLang = localStorage.getItem('hanau-retail-language') || 'de';
  languages: LanguageOption[] = [];
  private sub?: Subscription;

  ngOnInit(): void {
    // Read from storage as initial value (init() writes to storage before switching)
    const saved = localStorage.getItem('hanau-retail-language');
    if (saved) this.currentLang = saved;
    this.languages = [
      { code: 'en', name: 'English', flag: 'US' },
      { code: 'de', name: 'Deutsch', flag: 'DE' },
      { code: 'vi', name: 'Tiếng Việt', flag: 'VN' },
    ];
  }

  ngAfterViewInit(): void {
    // Sync dropdown if language changes after component is mounted
    this.sub = this.languageService.translate?.onLangChange.subscribe((event) => {
      if (event?.lang) this.currentLang = event.lang;
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  onLanguageChange(lang: string): void {
    if (!lang) return;
    this.languageService.setLanguage(lang);
    this.currentLang = lang;
  }
}
