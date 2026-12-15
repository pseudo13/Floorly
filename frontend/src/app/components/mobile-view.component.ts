import { Component, effect, input, output, signal, ViewChild } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import type { StoreWithEstimates, BuildingInfo, OverviewData } from '../models';

import { StoreListComponent } from './store-list.component';
import { MapViewComponent } from './map-view.component';
import { StoreDetailComponent } from './store-detail.component';
import { DashboardComponent } from './dashboard.component';

/** Active bottom tab on mobile */
type PhoneTab = 'list' | 'detail' | 'diagramm';

@Component({
  selector: 'app-mobile-view',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    StoreListComponent,
    MapViewComponent,
    StoreDetailComponent,
    DashboardComponent,
  ],
  templateUrl: './mobile-view.component.html',
  styleUrl: './mobile-view.component.css',
})
export class MobileView {
  // ============================================================
  // Inputs
  // ============================================================

  readonly allStores = input.required<StoreWithEstimates[]>();
  readonly overview = input<OverviewData | null>(null);
  readonly loading = input<boolean>(true);

  // ============================================================
  // Child components
  // ============================================================

  @ViewChild(MapViewComponent)
  private mapView?: MapViewComponent;

  // ============================================================
  // Local state
  // ============================================================

  readonly selectedStore = signal<StoreWithEstimates | null>(null);
  readonly buildingInfo = input<BuildingInfo | null>(null);

  readonly activeTab = signal<PhoneTab>('list');
  readonly focusStore = signal<object | undefined>(undefined);

  // ============================================================
  // Outputs
  // ============================================================

  readonly onListSelect = output<StoreWithEstimates>();
  readonly onFocusMap = output<StoreWithEstimates>();
  readonly onOpenCharts = output<void>();
  readonly onMapMarkerClick = output<StoreWithEstimates>();
  readonly onCloseDetail = output<void>();

  // ============================================================
  // Tab compatibility
  // ============================================================

  get activePhoneTab(): PhoneTab {
    return this.activeTab();
  }

  set activePhoneTab(tab: PhoneTab) {
    this.activeTab.set(tab);
  }

  // ============================================================
  // Constructor
  // ============================================================

  constructor() {
    /**
     * Navigate to the selected shop whenever:
     * - The detail tab becomes active.
     * - Another shop is selected while the detail tab is active.
     *
     * The timeout allows Angular to render the visible map first.
     */
    effect(() => {
      const tab = this.activeTab();
      const store = this.selectedStore();

      if (tab !== 'detail' || !store) {
        return;
      }

      setTimeout(() => {
        // Make sure this navigation request is still current.
        if (this.activeTab() !== 'detail' || this.selectedStore() !== store) {
          return;
        }

        this.mapView?.highlightStoreOnMap(store);
      }, 300);
    });
  }

  // ============================================================
  // Store selection
  // ============================================================

  /**
   * Select a shop from the store list.
   * Opens the detail tab and navigates the map to the shop.
   */
  selectFromList(item: StoreWithEstimates): void {
    if (!item) return;

    this.selectedStore.set(item);

    this.onListSelect.emit(item);

    this.activeTab.set('detail');
  }

  /**
   * Select a shop by clicking its map marker.
   * Updates the selected shop without changing the active tab.
   */
  handleMapMarkerClick(item: StoreWithEstimates): void {
    if (!item) return;

    this.selectedStore.set(item);

    this.onMapMarkerClick.emit(item);
  }

  /**
   * Navigate to a shop on the map.
   * Opens the detail tab if necessary.
   */
  focusMapOnStore(item: StoreWithEstimates): void {
    if (!item) return;

    this.selectedStore.set(item);

    this.onFocusMap.emit(item);

    this.activeTab.set('detail');
  }

  // ============================================================
  // Charts
  // ============================================================

  /** Toggle diagram view */
  openCharts(): void {
    if (this.activeTab() === 'diagramm') {
      this.activeTab.set('list');
    } else {
      this.activeTab.set('diagramm');

      this.onOpenCharts.emit();
    }
  }

  // ============================================================
  // Detail
  // ============================================================

  /** Close detail card */
  closeDetailView(): void {
    this.onCloseDetail.emit();
  }

  selectShopTab() {
    this.activePhoneTab = 'list';
    const lastShop = this.selectedStore();
    if (lastShop) {
      this.focusStore.set({});
    }
  }
}
