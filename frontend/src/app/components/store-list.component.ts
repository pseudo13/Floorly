import { Component, input, computed, output, inject, signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import type { OverviewData, StoreWithEstimates } from '../models';
import { MapService } from '../map.service';
import { LanguageService } from '../services/language.service';

@Component({
  selector: 'app-store-list',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './store-list.component.html',
  styleUrl: './store-list.component.css',
})
export class StoreListComponent {
  readonly overview = input<OverviewData | null>(null);
  readonly loading = input<boolean>(true);
  readonly allStores = input.required<StoreWithEstimates[]>();
  readonly selectedStore = input<StoreWithEstimates | null>(null);
  readonly focusStore = input<object>();

  searchQuery = signal('');
  selectedCategory = signal('');

  private translate = inject(TranslateService);
  private mapService = inject(MapService);
  readonly languageService = inject(LanguageService);

  // Effect driven by two signals:
  // - translationReady() → re-renders when translations load (first param issue)
  // - filteredStores().length → re-renders when filter/search changes
  readonly storeCountLabel = signal('');

  constructor() {
    effect(() => {
      const _ready = this.languageService.translationReady(); // read signal as dependency (triggers re-render)
      void _ready; // suppress unused warning — used for side-effect tracking only
      const count = this.filteredStores().length;
      this.storeCountLabel.set(this.translate.translate('sidebar.storeCount', () => ({ count }))());
    });
    effect(() => {
      if (this.focusStore()) {
        setTimeout(() => {
          const storeElem = document.querySelector('.store-card.selected');
          storeElem?.scrollIntoView();
        }, 100);
      }
    });
  }

  readonly filteredStores = computed(() => {
    const stores = this.allStores();
    const cat = this.selectedCategory().toLowerCase();
    const q = this.searchQuery().toLowerCase().trim();

    return stores.filter((s) => {
      // Category filter — match using raw backend keys
      if (cat) {
        if (!this.languageService.categoryMatches(s.store.category, cat)) {
          return false;
        }
      }
      // Search filter
      if (q) {
        const nameMatch = (s.store.name || '').toLowerCase().includes(q);
        const brandMatch = (s.store.brand || '').toLowerCase().includes(q);
        if (!nameMatch && !brandMatch) return false;
      }
      return true;
    });
  });

  readonly filteredStoresRevenue = computed(() => {
    return this.filteredStores()
      .map((s) => s.revenue?.annual_revenue_most_likely ?? 0)
      .reduce((sum, rev) => sum + (rev ?? 0), 0);
  });

  readonly allStoresRevenue = computed(() => {
    const totalRevenue = this.allStores().reduce(
      (sum, s) => sum + (s.revenue?.annual_revenue_most_likely ?? 0),
      0,
    );
    return totalRevenue;
  });

  // Dynamic overview stats computed from filtered stores
  readonly filteredOverview = computed(() => {
    const stores = this.filteredStores();
    if (!this.overview()) return null;
    const retail = stores.filter((s) => {
      const cat = (s.store.category || '').toLowerCase();
      return cat.includes('discount') || cat.includes('supermarkt') || cat.includes('supermarket');
    });
    const totalRevenue = stores.reduce(
      (sum, s) => sum + (s.revenue?.annual_revenue_most_likely ?? 0),
      0,
    );
    return {
      total_stores: stores.length,
      supermarkets: this.overview()!.supermarkets,
      discounters: this.overview()!.discounters,
      retail_count: retail.length,
      total_revenue_most_likely_eur: totalRevenue,
    };
  });

  // Unique category keys from store data for the filter dropdown
  readonly uniqueCategories = computed(() => {
    const stores = this.allStores();
    if (stores.length === 0) return [];
    const seen = new Set<string>();
    return stores
      .filter((s) => {
        const key = this.languageService.normalizeCategoryKey(s.store.category);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((s) => ({
        key: this.languageService.normalizeCategoryKey(s.store.category),
        label: this.languageService.getCategoryLabel(
          this.languageService.normalizeCategoryKey(s.store.category),
        ),
      }));
  });

  readonly onSelect = output<StoreWithEstimates>();
  readonly onFocusMap = output<StoreWithEstimates>();
  readonly onOpenCharts = output<void>();

  onSelectStore(item: StoreWithEstimates): void {
    this.mapService.requestHighlight(item);
    this.onSelect.emit(item);
  }

  onMapFocus(item: StoreWithEstimates): void {
    this.mapService.requestHighlight(item);
    this.onFocusMap.emit(item);
  }

  formatCurrency(n: number): string {
    if (n >= 1e6) return '€' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return '€' + (n / 1e3).toFixed(0) + 'K';
    return '€' + n.toFixed(0);
  }

  getStoreColor(cat: string): string {
    const c = cat.toLowerCase();
    if (c.includes('discount')) return '#ffd93d';
    if (c.includes('supermarkt') || c.includes('supermarket')) return '#6bcb77';
    return '#4d96ff';
  }

  getStoreGradient(cat: string): string {
    const c = cat.toLowerCase();
    if (c.includes('discount')) return 'linear-gradient(135deg, #ffd93d, #f0b429)';
    if (c.includes('supermarkt') || c.includes('supermarket'))
      return 'linear-gradient(135deg, #6bcb77, #4aa85a)';
    return 'linear-gradient(135deg, #4d96ff, #2b6cb0)';
  }

  getStoreAccent(cat: string): string {
    const c = cat.toLowerCase();
    if (c.includes('discount')) return '#ffd93d';
    if (c.includes('supermarkt') || c.includes('supermarket')) return '#6bcb77';
    return '#4d96ff';
  }

  getInitials(name: string): string {
    return (
      name
        .split(/[\s\-]/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join('') || '?'
    );
  }
}
