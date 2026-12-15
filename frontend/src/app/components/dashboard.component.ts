import { Component, input, output, ViewChild, ElementRef, AfterViewInit, DestroyRef, inject, signal, computed, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Chart, registerables } from 'chart.js';
import type { OverviewData, Store, StoreWithEstimates } from '../models';
import { LanguageService } from '../services/language.service';
import { CustomDropdownComponent } from './custom-dropdown.component';

Chart.register(...registerables);

interface CategoryBreakdown {
  key: string;
  label: string;
  count: number;
  revenue: number;
  pct: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [FormsModule, TranslatePipe, CustomDropdownComponent],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
})
export class DashboardComponent implements AfterViewInit {
  readonly overview = input<OverviewData | null>(null);
  readonly loading = input<boolean>(true);
  readonly allStores = input.required<StoreWithEstimates[]>();
  readonly selectedStore = input<Store>();

  readonly close = output<void>();

  private translate = inject(TranslateService);
  private languageService = inject(LanguageService);
  private destroyRef = inject(DestroyRef);

  @ViewChild('revenueDistChart') revenueDistChart!: ElementRef<HTMLCanvasElement>;
  @ViewChild('categoryRevenueChart') categoryRevenueChart!: ElementRef<HTMLCanvasElement>;
  @ViewChild('rentScatterChart') rentScatterChart!: ElementRef<HTMLCanvasElement>;
  @ViewChild('storeBarChart') storeBarChart!: ElementRef<HTMLCanvasElement>;

  private charts: Chart[] = [];

  // ── Filter state (plain properties for ngModel two-way binding) ─
  chartCategory = signal('');
  compareStoreId = signal('');

  // Dropdown open states
  catOpen = signal(false);
  shopOpen = signal(false);

  constructor() {
    effect(() => {
      const store = this.selectedStore();
      if (store) {
        this.compareStoreId.set(store.id);
      }
    })
  }

  // Unique categories for the filter dropdown — translated labels
  readonly categories = computed(() => {
    const cats = new Set<string>();
    this.allStores().forEach((s) => {
      const key = this.languageService.normalizeCategoryKey(s.store.category);
      cats.add(key);
    });
    return Array.from(cats).sort();
  });

  // Computed option arrays for dropdowns
  readonly categoryOptions = computed(() =>
    this.categories().map((c) => ({ value: c, label: this.languageService.getCategoryLabel(c) })),
  );

  readonly storeOptions = computed(() =>
    this.allStores().map((s) => ({ value: s.store.id, label: s.store.name || 'Unbekannt' })),
  );

  // Filtered stores used by all charts and comparison
  readonly chartFilteredStores = computed(() => {
    let list = [...this.allStores()];
    const cat = this.chartCategory();
    if (cat) {
      list = list.filter((s) =>
        this.languageService.categoryMatches(s.store.category, cat),
      );
    }
    return list;
  });

  // Compare store lookup
  readonly compareStore = computed<StoreWithEstimates | null>(() => {
    const id = this.compareStoreId();
    if (!id) return null;
    return this.allStores().find((s) => s.store.id === id) ?? null;
  });

  // ── Computed data for dashboard (derived from filtered stores) ──

  get categoryBreakdown(): CategoryBreakdown[] {
    const stores = this.chartFilteredStores();
    if (!stores.length) return [];
    const map = new Map<string, { count: number; revenue: number }>();
    for (const s of stores) {
      const key = this.languageService.normalizeCategoryKey(s.store.category);
      const entry = map.get(key) || { count: 0, revenue: 0 };
      entry.count += 1;
      entry.revenue += s.revenue?.annual_revenue_most_likely ?? 0;
      map.set(key, entry);
    }
    const totalRevenue = stores.reduce(
      (sum, s) => sum + (s.revenue?.annual_revenue_most_likely ?? 0),
      0,
    );
    return Array.from(map.entries())
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .map(([key, val]) => ({
        key,
        label: this.languageService.getCategoryLabel(key),
        count: val.count,
        revenue: val.revenue,
        pct: totalRevenue ? Math.round((val.revenue / totalRevenue) * 100) : 0,
      }));
  }

  get topStores(): StoreWithEstimates[] {
    return [...this.chartFilteredStores()]
      .sort((a, b) => (b.revenue?.annual_revenue_most_likely ?? 0) - (a.revenue?.annual_revenue_most_likely ?? 0))
      .slice(0, 10);
  }

  get topStoreCount(): StoreWithEstimates[] {
    return this.topStores.slice(0, 8);
  }

  formatCurrency(n: number): string {
    if (n >= 1e6) return '€' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '€' + (n / 1e3).toFixed(0) + 'K';
    return '€' + n.toFixed(0);
  }

  formatArea(n: number): string {
    return n.toFixed(0) + ' m²';
  }

  storesInArea(item: StoreWithEstimates): number {
    const shopArea = item.sales_area.area_most_likely_m2 ?? 150;
    return Math.max(1, Math.floor(shopArea / this.avgStoreAreaAll()));
  }

  private avgStoreAreaAll(): number {
    const areas = this.allStores()
      .map((s) => s.sales_area.area_most_likely_m2 ?? 0)
      .filter((a) => a > 0);
    return areas.length === 0 ? 150 : areas.reduce((sum, a) => sum + a, 0) / areas.length;
  }

  totalRevenue(stores: StoreWithEstimates[]): number {
    return stores.reduce((sum, s) => sum + (s.revenue?.annual_revenue_most_likely ?? 0), 0);
  }

  avgRevenue(stores: StoreWithEstimates[]): number {
    return stores.length > 0 ? this.totalRevenue(stores) / stores.length : 0;
  }

  // ── Dropdown toggle helpers ────────────────────────────────
  toggleCat(): void { this.catOpen.update((v) => !v); }
  toggleShop(): void { this.shopOpen.update((v) => !v); }

  onCatSelect(value: string): void {
    this.chartCategory.set(value);
    this.onCatFilterChange(value);
  }

  onShopSelect(value: string): void {
    this.compareStoreId.set(value || '');
    this.onCompareChange(value);
  }

  // ── Filter actions (trigger chart redraw) ────────────────────
  onCatFilterChange(cat: string): void {
    this.drawCharts();
  }

  onCompareChange(id: string): void {
    this.drawCharts();
  }

  resetFilters(): void {
    this.chartCategory.set('');
    this.compareStoreId.set('');
    this.drawCharts();
  }

  // ── Chart drawing (centralized, reusable) ────────────────────
  private drawCharts(): void {
    const stores = this.chartFilteredStores();
    if (!stores?.length) return;

    // Destroy old instances before creating new ones
    this.charts.forEach((c) => c.destroy());
    this.charts = [];

    const labels = this.categoryBreakdown.map((c) => c.label);
    const baseColors = ['#ffd93d', '#6bcb77', '#4d96ff', '#ff6b6b', '#a55eea', '#f08d9f'];

    // ── 1. Revenue by category donut ─────────────────────────────
    if (this.revenueDistChart) {
      const ctx = this.revenueDistChart.nativeElement.getContext('2d');
      if (ctx) {
        const chart = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels,
            datasets: [{
              data: this.categoryBreakdown.map((c) => c.count),
              backgroundColor: baseColors.slice(0, labels.length),
              borderWidth: 2,
              borderColor: '#0d1117',
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                labels: { color: '#8b949e', font: { size: 11 }, padding: 12 },
              },
            },
          },
        });
        this.charts.push(chart);
      }
    }

    // ── 2. Category revenue horizontal bar ───────────────────────
    if (this.categoryRevenueChart) {
      const ctx = this.categoryRevenueChart.nativeElement.getContext('2d');
      if (ctx) {
        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels,
            datasets: [{
              label: 'Umsatz (€)',
              data: this.categoryBreakdown.map((c) => c.revenue),
              backgroundColor: baseColors.slice(0, labels.length).map((c) => c + 'cc'),
              borderColor: baseColors.slice(0, labels.length),
              borderWidth: 1,
              borderRadius: 4,
            }],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (ctx: any) => ' €' + ctx.parsed.x.toLocaleString('de-DE'),
                },
              },
            },
            scales: {
              x: {
                grid: { color: '#21262d' },
                ticks: { color: '#8b949e', font: { size: 10 }, callback: (v: string | number) => '€' + (Number(v) / 1e3).toFixed(0) + 'K' },
              },
              y: {
                grid: { display: false },
                ticks: { color: '#c9d1d9', font: { size: 11 } },
              },
            },
          },
        });
        this.charts.push(chart);
      }
    }

    // ── 3. Rent/m² scatter plot (per category) ──────────────────
    if (this.rentScatterChart) {
      const ctx = this.rentScatterChart.nativeElement.getContext('2d');
      if (ctx && stores.length) {
        const filteredStores = stores.filter((s) => s.sales_area?.area_most_likely_m2 > 0);

        // Group by category for color coding
        const catMap = new Map<string, { x: number; y: number }[]>();
        for (const s of filteredStores) {
          const cat = this.languageService.getCategoryLabel(
            this.languageService.normalizeCategoryKey(s.store.category),
          );
          if (!catMap.has(cat)) catMap.set(cat, []);
          catMap.get(cat)!.push({
            x: s.sales_area.area_most_likely_m2,
            y: s.revenue?.annual_revenue_most_likely ?? 0,
          });
        }

        const cats = [...catMap.keys()];
        const chart = new Chart(ctx, {
          type: 'scatter',
          data: {
            datasets: cats.map((cat, i) => ({
              label: cat,
              data: catMap.get(cat)!,
              backgroundColor: baseColors[i % baseColors.length] + 'aa',
              pointRadius: 7,
              hoverRadius: 11,
            })),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                labels: { color: '#8b949e', font: { size: 10 }, padding: 8 },
              },
              tooltip: {
                callbacks: {
                  label: (ctx: any) =>
                    `${ctx.dataset.label}: ${Math.round(ctx.parsed.x)}m² → €${Math.round(ctx.parsed.y).toLocaleString('de-DE')}`,
                },
              },
            },
            scales: {
              x: {
                title: { display: true, text: 'Gesamtfläche (m²)', color: '#8b949e', font: { size: 11 } },
                grid: { color: '#21262d' },
                ticks: { color: '#8b949e', font: { size: 10 } },
              },
              y: {
                title: { display: true, text: 'Umsatz (€)', color: '#8b949e', font: { size: 11 } },
                grid: { color: '#21262d' },
                ticks: { color: '#8b949e', font: { size: 10 }, callback: (v: string | number) => '€' + (Number(v) / 1e3).toFixed(0) + 'K' },
              },
            },
          },
        });
        this.charts.push(chart);
      }
    }

    // ── 4. Top stores horizontal bar chart ──────────────────────
    if (this.storeBarChart && this.topStoreCount.length) {
      const ctx = this.storeBarChart.nativeElement.getContext('2d');
      if (ctx) {
        const topStores = this.topStoreCount;
        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: topStores.map((s) => s.store.name || '?'),
            datasets: [{
              label: 'Umsatz (€)',
              data: topStores.map((s) => s.revenue?.annual_revenue_most_likely ?? 0),
              backgroundColor: topStores.map((_, i) => {
                const hue = 210 + i * 15;
                return `hsl(${hue}, 70%, 55%)`;
              }),
              borderRadius: 4,
            }],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (ctx: any) => '€' + ctx.parsed.x.toLocaleString('de-DE'),
                },
              },
            },
            scales: {
              x: {
                grid: { color: '#21262d' },
                ticks: { color: '#8b949e', font: { size: 10 }, callback: (v: string | number) => '€' + (Number(v) / 1e3).toFixed(0) + 'K' },
              },
              y: {
                grid: { display: false },
                ticks: { color: '#c9d1d9', font: { size: 10 } },
              },
            },
          },
        });
        this.charts.push(chart);
      }
    }
  }

  ngAfterViewInit(): void {
    const destroySub = this.destroyRef.onDestroy(() => {
      this.charts.forEach((c) => c.destroy());
      this.charts = [];
    });
    void destroySub;

    // Initial draw after first render
    if (!this.loading()) {
      setTimeout(() => this.drawCharts(), 100);
    }

    // Redraw when underlying data changes
    effect(() => {
      const stores = this.allStores();
      if (stores.length > 0 && !this.loading() && !this.chartCategory && !this.compareStoreId) {
        setTimeout(() => this.drawCharts(), 100);
      }
    });
  }
}
