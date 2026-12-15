import {
  Component,
  effect,
  AfterViewInit,
  OnDestroy,
  input,
  signal,
  computed,
  output,
  ViewChild,
  ElementRef,
  inject,
  Signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);
import type { StoreWithEstimates } from '../models';
import { LanguageService } from '../services/language.service';

// Typed chart instances — cleaned up in ngOnDestroy
let chartInstances: Chart[] = [];

/** Exported for Angular's standalone template resolution */
@Component({
  selector: 'app-chart-popup',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './chart-popup.component.html',
  styleUrl: './chart-popup.component.css',
})
export class ChartPopupComponent implements AfterViewInit, OnDestroy {
  private translate = inject(TranslateService);
  private languageService = inject(LanguageService);

  readonly allStores = input.required<StoreWithEstimates[]>();
  readonly filteredStores = input.required<StoreWithEstimates[]>();
  readonly close = output<void>();

  @ViewChild('revenueChartCanvas') revenueChartCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('topStoresChartCanvas') topStoresChartCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('categoryChartCanvas') categoryChartCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('areaChartCanvas') areaChartCanvas!: ElementRef<HTMLCanvasElement>;

  private chartCategory = signal('');
  private compareStoreId = signal<string>('');
  isLoadingChart = signal(true);

  // Unique categories for the filter dropdown — show translated labels
  readonly categories = computed(() => {
    const cats = new Set<string>();
    this.allStores().forEach((s) => {
      const key = this.languageService.normalizeCategoryKey(s.store.category);
      cats.add(key);
    });
    return Array.from(cats).sort();
  });

  readonly compareStore = computed<StoreWithEstimates | null>(() => {
    const id = this.compareStoreId();
    if (!id) return null;
    return this.allStores().find((s) => s.store.id === id) ?? null;
  });

  // Display strings driven by effects (zoneless Angular 22: translate pipe + param signals unreliable)
  public chartsTitle: Signal<string>;
  public compareTitle: Signal<string>;

  constructor() {
    const _chartsTitleSignal = signal('');
    this.chartsTitle = _chartsTitleSignal.asReadonly();
    const _compareTitleSignal = signal('');
    this.compareTitle = _compareTitleSignal.asReadonly();

    // Sync chart/compare titles — triggers on filteredStores OR translationReady change
    effect(() => {
      const ready = this.languageService.translationReady(); // read signal as dependency!
      const stores = this.chartFilteredStores();
      if (!ready) return; // wait for translations before first render
      _chartsTitleSignal.set(
        this.translate.translate('chart.title', () => ({ count: stores.length }))(),
      );

      const compName = this.compareName();
      if (compName) {
        _compareTitleSignal.set(
          this.translate.translate('chart.compare.title', () => ({ name: compName }))(),
        );
      } else {
        _compareTitleSignal.set('');
      }
    });

    // Trigger draw when allStores changes
    effect(() => {
      const stores = this.allStores();
      if (stores.length > 0 && !this.isLoadingChart()) {
        setTimeout(() => this.draw(), 100);
      }
    });
  }

  readonly chartStoreCount = computed(() => this.chartFilteredStores().length);
  readonly compareName = computed<string | null>(() => this.compareStore()?.store.name ?? null);

  readonly chartFilteredStores = computed(() => {
    let list = [...this.filteredStores()];
    const cat = this.chartCategory();
    if (cat) list = list.filter((s) => this.languageService.categoryMatches(s.store.category, cat));
    return list;
  });

  onCatFilterChange(cat: string): void {
    this.chartCategory.set(cat);
    this.draw();
  }

  onCompareChange(id: string): void {
    this.compareStoreId.set(id || '');
    this.draw();
  }

  resetFilters(): void {
    this.chartCategory.set('');
    this.compareStoreId.set('');
    this.draw();
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.draw(), 200);
  }

  ngOnDestroy(): void {
    chartInstances.forEach((c) => c.destroy?.());
    chartInstances = [];
  }

  private async draw(): Promise<void> {
    const stores = this.chartFilteredStores();
    if (!stores || stores.length === 0) {
      this.isLoadingChart.set(false);
      return;
    }

    // Destroy old instances before creating new ones
    chartInstances.forEach((c) => c.destroy?.());
    chartInstances = [];

    const colors = ['#ffd93d', '#6bcb77', '#4d96ff', '#ef4444', '#8b5cf6', '#f97316'];
    const chartLabelShops = this.translate.translate('sidebar.stats.stores')();

    // Format y-axis ticks: values are already in €M (data sent as raw€/1M)
    const fmtAxis = (v: number | string): string => {
      const m = Number(v); // value is already €M
      if (m >= 1) return '€' + m.toFixed(m % 1 === 0 ? 0 : 1) + 'M';
      if (m > 0) return '€' + (m * 1000).toFixed(0) + 'K';
      return '€0';
    };

    // --- Chart 1: Revenue by category (bar) ---
    const catRev: Record<string, number> = {};
    stores.forEach((s) => {
      const c = s.store.category.toLowerCase();
      catRev[c] = (catRev[c] ?? 0) + (s.revenue.annual_revenue_most_likely ?? 0);
    });
    const sorted = Object.entries(catRev).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0) {
      const ctx = this.revenueChartCanvas?.nativeElement?.getContext('2d');
      if (ctx)
        chartInstances.push(
          new Chart(ctx, {
            type: 'bar',
            data: {
              labels: sorted.map(([k]) => k),
              datasets: [
                {
                  label: '€M',
                  data: sorted.map(([, v]) => v / 1_000_000), // bars in €M → aligns with tick scale
                  backgroundColor: colors.slice(0, sorted.length).map((c) => c + 'cc'),
                  borderRadius: 4,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                y: {
                  ticks: {
                    color: '#94a3b8',
                    callback: (v: string | number) => fmtAxis(v),
                  },
                  grid: { color: 'rgba(148,163,184,.1)' },
                },
              },
            },
          }),
        );
    }

    // --- Chart 2: Top stores comparison (line) ---
    const topStores = [...stores]
      .map((s) => {
        const rev = s.revenue.annual_revenue_most_likely;
        return { name: s.store.name || '?', rev: typeof rev === 'number' ? rev : 0 };
      })
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 15);

    if (topStores.length > 0) {
      const ctx = this.topStoresChartCanvas?.nativeElement?.getContext('2d');
      if (ctx)
        chartInstances.push(
          new Chart(ctx, {
            type: 'line',
            data: {
              labels: topStores.map((s) => s.name),
              datasets: [
                {
                  label: '€M',
                  data: topStores.map((s) => (s.rev ?? 0) / 1_000_000), // dots in €M → aligns with tick scale
                  borderColor: '#4d96ff',
                  backgroundColor: 'rgba(77,150,255,0.15)',
                  fill: true,
                  tension: 0.3,
                  pointRadius: topStores.length > 10 ? 3 : 5,
                  pointBackgroundColor: topStores.map(
                    (_, i) => ['#4d96ff', '#ffd93d', '#6bcb77', '#ef4444', '#8b5cf6'][i % 5],
                  ),
                  borderWidth: 2,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                x: {
                  ticks: { color: '#94a3b8', font: { size: 9 }, maxRotation: 45 },
                  grid: { display: false },
                },
                y: {
                  ticks: {
                    color: '#94a3b8',
                    callback: (v: string | number) => fmtAxis(v),
                  },
                  grid: { color: 'rgba(148,163,184,.1)' },
                },
              },
            },
          }),
        );
    }

    // --- Chart 3: Category distribution (doughnut) ---
    const catCount: Record<string, number> = {};
    stores.forEach((s) => {
      const c = s.store.category.toLowerCase();
      catCount[c] = (catCount[c] ?? 0) + 1;
    });
    if (Object.keys(catCount).length > 0) {
      const ctx = this.categoryChartCanvas?.nativeElement?.getContext('2d');
      if (ctx)
        chartInstances.push(
          new Chart(ctx, {
            type: 'doughnut',
            data: {
              labels: Object.keys(catCount),
              datasets: [
                {
                  data: Object.values(catCount),
                  backgroundColor: colors
                    .slice(0, Object.keys(catCount).length)
                    .map((c) => c + 'cc'),
                  borderWidth: 2,
                  borderColor: '#0d1117',
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutout: '55%',
              plugins: {
                legend: {
                  position: 'bottom',
                  labels: { color: '#e2e8f0', font: { size: 10 }, padding: 8 },
                },
              },
            },
          }),
        );
    }

    // --- Chart 4: Sales area distribution (histogram) ---
    const areaGroups = ['<100m²', '100-200m²', '200-500m²', '500-1K m²', '>1K m²'];
    const areaVals = [0, 0, 0, 0, 0];
    stores.forEach((s) => {
      const a = s.sales_area.area_most_likely_m2 ?? 0;
      if (a < 100) areaVals[0]++;
      else if (a < 200) areaVals[1]++;
      else if (a < 500) areaVals[2]++;
      else if (a < 1000) areaVals[3]++;
      else areaVals[4]++;
    });
    const ctx = this.areaChartCanvas?.nativeElement?.getContext('2d');
    if (ctx)
      chartInstances.push(
        new Chart(ctx, {
          type: 'bar',
          data: {
            labels: areaGroups,
            datasets: [
              {
                label: chartLabelShops,
                data: areaVals,
                backgroundColor: '#4d96ff80',
                borderColor: '#4d96ff',
                borderWidth: 1,
                borderRadius: 4,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
              y: {
                ticks: { color: '#94a3b8', stepSize: 1 },
                grid: { color: 'rgba(148,163,184,.1)' },
              },
            },
          },
        }),
      );

    this.isLoadingChart.set(false);
  }

  totalRevenue(stores: StoreWithEstimates[]): number {
    return stores.reduce((sum, s) => sum + (s.revenue.annual_revenue_most_likely ?? 0), 0);
  }
  avgRevenue(stores: StoreWithEstimates[]): number {
    return stores.length > 0 ? this.totalRevenue(stores) / stores.length : 0;
  }
  formatCurrency(n: number): string {
    if (n >= 1e6) return '€' + (n / 1e6).toFixed(2) + 'M';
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
}
