import { Component, OnInit, AfterViewInit, OnDestroy, signal, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import type { OverviewData, StoreWithEstimates, BuildingInfo } from './models';
import { LanguageSelectorComponent } from './components/language-selector.component';
import { DesktopView } from './components/desktop-view.component';
import { MobileView } from './components/mobile-view.component';
import { LanguageService } from './services/language.service';

/** App root — pure view switcher. All layout/UI logic lives in DesktopView/MobileView. */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, TranslatePipe, LanguageSelectorComponent, DesktopView, MobileView],
  templateUrl: './app.html',
  styleUrls: ['./app.css'],
})
export class App implements OnInit, AfterViewInit, OnDestroy {
  // ====== State signals (synced between mobile/desktop views) ======
  readonly overview = signal<OverviewData | null>(null);
  readonly loading = signal(true);
  readonly allStores = signal<StoreWithEstimates[]>([]);
  readonly selectedStore = signal<StoreWithEstimates | null>(null);
  readonly buildingInfo = signal<BuildingInfo | null>(null);

  /** True when viewport is mobile (<= 768px) */
  readonly isMobile = signal(window.innerWidth <= 768);

  private languageService = inject(LanguageService);
  constructor(private apiService: ApiService) {}

  ngOnInit(): void {
    this.languageService.init();
    this.loadOverview();
    this.loadStores();
  }

  ngAfterViewInit(): void {
    window.addEventListener('resize', this.onResize);
    this.updateMobileSignal();
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.onResize);
  }

  private onResize = (): void => this.updateMobileSignal();
  private updateMobileSignal(): void { this.isMobile.set(window.innerWidth <= 768); }

  // ====== Event handlers (bridge between view components and map state) ======
  private onListSelect(item: StoreWithEstimates): void {
    this.selectStore(item.store.id).catch(() => {});
  }

  private onFocusMap(_item: StoreWithEstimates): void {
    // Map highlight handled by each view's own service (DesktopView has no map; MobileView highlights directly)
  }

  private onOpenCharts(): void {
    // Desktop/Mobile views handle charts internally
  }

  private onMapMarkerClick(storeOrData: StoreWithEstimates | string): void {
    if (!storeOrData) return;
    this.selectStore(storeOrData).catch(() => {});
  }

  private onCloseDetail(): void {
    this.selectedStore.set(null);
    this.buildingInfo.set(null);
  }

  // ====== Data loading ======
  private async loadOverview(): Promise<void> {
    try {
      const data = await firstValueFrom(this.apiService.getOverview());
      if (data) this.overview.set(data);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadStores(): Promise<void> {
    try {
      const data = await firstValueFrom(this.apiService.getStores('', ''));
      if (data?.stores) {
        this.allStores.set(data.stores);
      } else if (Array.isArray(data)) {
        this.allStores.set(data as StoreWithEstimates[]);
      }
    } catch {
      // Keep empty stores — map still renders buildings
    }
  }

  private async selectStore(input: string | StoreWithEstimates): Promise<void> {
    // Fast path: full store object (from map click or sidebar) — already has all data
    if (typeof input !== 'string') {
      const data = input;
      this.selectedStore.set(data);

      const rawBuilding = data.building;
      if (rawBuilding?.id) {
        const fp = this.normalizeFootprint(rawBuilding.footprint);
        this.buildingInfo.set({
          id: rawBuilding.id,
          footprint: fp,
          height_lo_d2: rawBuilding.height_lo_d2,
          roof_type: rawBuilding.roof_type,
          area_m2: rawBuilding.area_m2,
        });

        if (!fp || fp.length === 0) {
          firstValueFrom(this.apiService.getBuildingFootprint(rawBuilding.id))
            .then((fp2) => {
              const normalized = this.normalizeFootprint(fp2);
              if (normalized && normalized.length > 0) {
                this.buildingInfo.update(b => b ? { ...b, footprint: normalized } : null);
              }
            })
            .catch(console.error);
        }
      } else {
        this.buildingInfo.set(null);
      }
      return;
    }

    // Slow path: store ID — fetch from API
    const data = await firstValueFrom(this.apiService.getStore(input));
    if (!data) return;

    this.selectedStore.set(data);

    const rawBuilding = data.building;
    if (rawBuilding?.id) {
      const fp = this.normalizeFootprint(rawBuilding.footprint);
      this.buildingInfo.set({
        id: rawBuilding.id,
        footprint: fp,
        height_lo_d2: rawBuilding.height_lo_d2,
        roof_type: rawBuilding.roof_type,
        area_m2: rawBuilding.area_m2,
      });

      if (!fp || fp.length === 0) {
        firstValueFrom(this.apiService.getBuildingFootprint(rawBuilding.id))
          .then((fp2) => {
            const normalized = this.normalizeFootprint(fp2);
            if (normalized && normalized.length > 0) {
              this.buildingInfo.update(b => b ? { ...b, footprint: normalized } : null);
            }
          })
          .catch(console.error);
      }
    } else {
      this.buildingInfo.set(null);
    }
  }

  private normalizeFootprint(raw: unknown): [number, number][] | undefined {
    if (!raw) return undefined;
    if (Array.isArray(raw) && raw.length > 0) {
      const first = raw[0];
      if (Array.isArray(first) && typeof first[0] === 'number' && typeof first[1] === 'number') {
        return raw as [number, number][];
      }
    }
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      const coords = obj['coordinates'];
      if (Array.isArray(coords) && coords.length > 0 && Array.isArray(coords[0])) {
        const ring = coords[0] as unknown[];
        return ring
          .filter((c): c is [number, number] => Array.isArray(c) && c.length >= 2)
          .map(([lon, lat]) => [lon as number, lat as number]);
      }
    }
    return undefined;
  }
}
