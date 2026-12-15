import { Component, input, output, signal, computed, inject } from '@angular/core';
import type { StoreWithEstimates, BuildingInfo } from '../models';
import { FootprintSvgComponent } from './footprint-svg.component';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../services/language.service';

@Component({
  selector: 'app-store-detail',
  standalone: true,
  imports: [FootprintSvgComponent, TranslatePipe],
  templateUrl: './store-detail.component.html',
  styleUrl: './store-detail.component.css',
})
export class StoreDetailComponent {
  readonly store = input<StoreWithEstimates | null>(null);
  readonly building = input.required<BuildingInfo | null>();
  readonly onClose = output<void>();

  activeTab = signal<'uebersicht' | 'berechnung'>('uebersicht');

  private languageService = inject(LanguageService);

  // Computed helpers so template doesn't need deep nesting
  salesArea = computed(() => this.store()?.sales_area! ?? {
    area_min_m2: 0, area_most_likely_m2: 0, area_max_m2: 0, gross_floor_area_m2: 0,
    footprint_area_m2: 0, estimated_floors: 1, retail_factor: 0.65, retail_format: 'Supermarkt', explanation: ''
  });
  revenue = computed(() => this.store()?.revenue! ?? {
    annual_revenue_min: 0, annual_revenue_most_likely: 0, annual_revenue_max: 0,
    productivity_per_sqm: 3500, explanation: ''
  });

  formatCurrency(n: number): string {
    if (n >= 1e6) return '€' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return '€' + (n / 1e3).toFixed(0) + 'K';
    return '€' + n.toFixed(0);
  }

  formatArea(n: number): string { return n.toFixed(0) + ' m²'; }

  getStoreColor(cat: string | undefined): string {
    if (!cat) return '#ff6b6b';
    const c = cat.toLowerCase();
    if (c.includes('discount')) return '#ffd93d';
    if (c.includes('supermarkt') || c.includes('supermarket')) return '#6bcb77';
    return '#4d96ff';
  }

  getStoreGradient(cat: string | undefined): string {
    if (!cat) return 'linear-gradient(135deg, #ff6b6b, #c0392b)';
    const c = cat.toLowerCase();
    if (c.includes('discount')) return 'linear-gradient(135deg, #ffd93d, #f0b429)';
    if (c.includes('supermarkt') || c.includes('supermarket')) return 'linear-gradient(135deg, #6bcb77, #4aa85a)';
    return 'linear-gradient(135deg, #4d96ff, #2b6cb0)';
  }

  getInitials(name: string | undefined): string {
    if (!name) return '?';
    return name.split(/[\s\-]/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  }

  revenuePerSqm(): number {
    const fmt = this.salesArea().retail_format;
    const catKey = this.languageService.mapRetailFormatToCategory(fmt);
    if (catKey === 'discount') return 3500;
    if (catKey === 'grosshandel') return 1800;
    if (catKey === 'feinkost') return 3200;
    return 4200; // supermarket / default
  }
}
