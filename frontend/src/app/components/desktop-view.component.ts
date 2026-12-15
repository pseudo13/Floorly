import { Component, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import type { StoreWithEstimates, BuildingInfo, OverviewData } from '../models';
import { StoreListComponent } from './store-list.component';
import { MapViewComponent } from './map-view.component';
import { StoreDetailComponent } from './store-detail.component';
import { DashboardComponent } from './dashboard.component';
import { ChartPopupComponent } from './chart-popup.component';

@Component({
  selector: 'app-desktop-view',
  standalone: true,
  imports: [StoreListComponent, MapViewComponent, StoreDetailComponent, ChartPopupComponent],
  templateUrl: './desktop-view.component.html',
  styleUrl: './desktop-view.component.css',
})
export class DesktopView {
  // === Inputs from app.ts ===
  readonly allStores = input.required<StoreWithEstimates[]>();
  readonly selectedStore = input<StoreWithEstimates | null>(null);
  readonly buildingInfo = input<BuildingInfo | null>(null);
  readonly overview = input<OverviewData | null>(null);
  readonly loading = input<boolean>(true);

  // === Outputs to app.ts ===
  readonly onListSelect = output<StoreWithEstimates>();
  readonly onFocusMap = output<StoreWithEstimates>();
  readonly onOpenCharts = output<void>();
  readonly onMapMarkerClick = output<StoreWithEstimates>();
  readonly onCloseDetail = output<void>();

  /** Toggle dashboard popup overlay */
  showDashboardPopup = signal(false);

  toggleChartsPopup(): void {
    this.showDashboardPopup.update(v => !v);
  }

  /** Click from store list — go to details tab and highlight on map */
  selectFromList(item: StoreWithEstimates): void {
    this.onListSelect.emit(item);
  }

  /** Focus map on a specific store from the list sidebar */
  focusMapOnStore(item: StoreWithEstimates): void {
    this.onFocusMap.emit(item);
  }

  /** Close detail panel */
  closeDetailView(): void {
    this.onCloseDetail.emit();
  }
}
