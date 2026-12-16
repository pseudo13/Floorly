import {
  Component,
  input,
  output,
  OnDestroy,
  signal,
  effect,
  viewChild,
  ElementRef,
  inject,
} from '@angular/core';

import { firstValueFrom, Subscription } from 'rxjs';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ApiService } from '../api.service';
import type { StoreWithEstimates, GeoJSONFeature } from '../models';
import { MapService } from '../map.service';
import type {
  FeatureGroup,
  Marker,
  IconOptions as LeafletIconOptions,
  Map as LeafletMap,
  IconOptions,
} from 'leaflet';

interface ILeafletGlobal {
  map(el: HTMLDivElement): LeafletMap;

  tileLayer(url: string, opts: Record<string, unknown>): { addTo(layer: unknown): unknown };

  featureGroup(): FeatureGroup;

  circleMarker(latlng: [number, number], opts: Record<string, unknown>): CircleMarkerLike;

  polygon(coords: [number, number][], opts: Record<string, unknown>): PolygonLike;

  marker(
    latlng: [number, number],
    opts: { icon: LeafletIconOptions | null; zIndexOffset?: number },
  ): Marker;

  icon(opts: LeafletIconOptions): LeafletIconOptions;
}

interface CircleMarkerLike {
  addTo(layer: unknown): CircleMarkerLike;
  bindPopup(html: string): CircleMarkerLike;
  on(event: string, handler: () => void): CircleMarkerLike;
  getLatLng(): [number, number];
}

interface PolygonLike {
  addTo(layer: unknown): PolygonLike;
  bindPopup(html: string): PolygonLike;
}

/** Access the global L object (CDN loaded in index.html). */
function getL(): ILeafletGlobal {
  const win = window as unknown as Record<string, unknown>;
  const leaflet = win['L'] || win['Leaflet'];
  if (!leaflet) throw new Error('Leaflet not loaded');
  return leaflet as ILeafletGlobal;
}

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const HANAU_CENTER: [number, number] = [50.2481, 8.9681];

const INITIAL_ZOOM = 14;
const SELECTED_ZOOM = 17;
const MAX_BUILDINGS = 5000;

// --------------------------------------------------
// GeoJSON properties
// --------------------------------------------------

interface StoreFootprintProps {
  id: string;
  name: string;
  brand: string;
  category: string;
  fillColor: string;
  sales_area_m2: number;
  revenue_most_likely: number;
  type: 'store_footprint';
}

interface BuildingFootprintProps {
  id: string;
  type: 'building';
  fillOpacity: number;
}

interface StoreMarkerData {
  id: string;
  name: string;
  brand: string;
  category: string;
  lat: number;
  lon: number;
  salesAreaM2: number;
  revenueMostLikely: number;
}

// --------------------------------------------------
// Property helpers
// --------------------------------------------------

function asStoreFootprintProps(obj: Record<string, unknown>): StoreFootprintProps | null {
  if (obj['type'] !== 'store_footprint') return null;

  return obj as unknown as StoreFootprintProps;
}

function asBuildingFootprintProps(obj: Record<string, unknown>): BuildingFootprintProps | null {
  if (obj['type'] !== 'building') return null;

  return obj as unknown as BuildingFootprintProps;
}

// --------------------------------------------------
// Colors
// --------------------------------------------------

function getStoreColor(category: string | undefined): string {
  if (!category) return '#ff6b6b';

  const value = category.toLowerCase();

  if (value.includes('discount')) return '#ffd93d';

  if (value.includes('supermarkt') || value.includes('supermarket')) {
    return '#6bcb77';
  }

  return '#4d96ff';
}

// --------------------------------------------------
// HTML security
// --------------------------------------------------

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };

    return entities[char];
  });
}

// --------------------------------------------------
// GeoJSON geometry helpers
// --------------------------------------------------

/**
 * Returns the exterior ring of every Polygon/MultiPolygon.
 *
 * GeoJSON coordinates:
 * [longitude, latitude]
 */
function getOuterRings(feature: GeoJSONFeature): number[][][] {
  const geometry = feature.geometry as unknown as {
    type?: string;
    coordinates?: unknown;
  };

  const coordinates = geometry?.coordinates;

  if (!Array.isArray(coordinates)) return [];

  if (geometry.type === 'Polygon') {
    const rings = coordinates as unknown[];

    if (!Array.isArray(rings[0])) return [];

    return [rings[0] as number[][]];
  }

  if (geometry.type === 'MultiPolygon') {
    const polygons = coordinates as unknown[][];

    return polygons
      .filter((polygon) => Array.isArray(polygon) && Array.isArray(polygon[0]))
      .map((polygon) => polygon[0] as number[][]);
  }

  return [];
}

/**
 * Validate GeoJSON coordinates.
 */
function validateHanauBounds(ring: number[][]): boolean {
  if (!Array.isArray(ring) || ring.length < 4) {
    return false;
  }

  for (const coordinate of ring) {
    if (!Array.isArray(coordinate) || coordinate.length < 2) {
      return false;
    }

    const lon = coordinate[0];
    const lat = coordinate[1];

    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < 5 ||
      lon > 12 ||
      lat < 45 ||
      lat > 55
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Calculate approximate polygon area.
 */
function getRingArea(ring: number[][]): number {
  let area = 0;

  for (let i = 0; i < ring.length; i++) {
    const current = ring[i];
    const next = ring[(i + 1) % ring.length];

    area += current[0] * next[1] - next[0] * current[1];
  }

  return Math.abs(area / 2);
}

/**
 * Calculate polygon centroid using the shoelace formula.
 *
 * Returns [latitude, longitude].
 */
function computeCentroid(ring: number[][]): [number, number] {
  let area = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < ring.length - 1; i++) {
    const x1 = ring[i][0];
    const y1 = ring[i][1];

    const x2 = ring[i + 1][0];
    const y2 = ring[i + 1][1];

    const cross = x1 * y2 - x2 * y1;

    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  if (Math.abs(area) < 1e-12) {
    // Fallback for degenerate polygons.
    const count = ring.length - 1;

    const lon = ring.slice(0, count).reduce((sum, p) => sum + p[0], 0) / Math.max(count, 1);

    const lat = ring.slice(0, count).reduce((sum, p) => sum + p[1], 0) / Math.max(count, 1);

    return [lat, lon];
  }

  return [cy / (3 * area), cx / (3 * area)];
}

/**
 * Find the largest exterior ring.
 */
function getLargestOuterRing(feature: GeoJSONFeature): number[][] | null {
  const rings = getOuterRings(feature).filter(validateHanauBounds);

  if (!rings.length) return null;

  return rings.sort((a, b) => getRingArea(b) - getRingArea(a))[0];
}

// --------------------------------------------------
// Angular component
// --------------------------------------------------

@Component({
  selector: 'app-map-view',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './map-view.component.html',
  styleUrl: './map-view.component.css',
})
export class MapViewComponent implements OnDestroy {
  private readonly translate = inject(TranslateService);

  readonly mapContainerRef = viewChild<ElementRef<HTMLDivElement>>('mapContainerRef');

  // Inputs / outputs

  readonly allStores = input<StoreWithEstimates[]>([]);

  readonly onStoreSelect = output<StoreWithEstimates>();

  // Layer visibility

  readonly showBuildings = signal(true);
  readonly showStores = signal(true);

  readonly selectedStoreId = signal<string | null>(null);

  readonly filteredCount = signal(0);

  // Loading progress (0-100) during map initialization.

  readonly loadingProgress = signal(0);

  /** Rounded display value for the progress indicator. */

  get displayProgress(): number {
    const value = this.loadingProgress();

    return value >= 0 ? Math.round(value) : 0;
  }

  /** Whether the loading overlay should be visible. */

  get showLoading(): boolean {
    return this.loadingProgress() >= 0;
  }

  layerLabel = this.translate.translate('sidebar.storeCount', () => ({
    count: this.allStores().length,
  }));

  // Leaflet state (real types from @types/leaflet)

  private mapInstance: LeafletMap | null = null;

  private storeLayerGroup: FeatureGroup | null = null;

  private buildingLayerGroup: FeatureGroup | null = null;

  private focusedStoreMarker: Marker | null = null;

  private initialized = false;

  private destroyed = false;

  /** Track visibility for Leaflet invalidateSize on tab switch */
  private mapVisible = false;

  private highlightSub?: Subscription;

  private pinIcons = new Map<string, unknown>();

  // Called from template to notify visibility changes (tab switching)
  onMapVisibilityChanged(visible: boolean): void {
    if (visible === this.mapVisible) return;
    this.mapVisible = visible;
    if (visible && this.mapInstance) {
      // Leaflet caches container dimensions while hidden (display:none).
      setTimeout(() => this.mapInstance?.invalidateSize(), 10);
    }
  }

  constructor(
    private readonly apiService: ApiService,
    private readonly mapService: MapService,
  ) {
    // Listen for selected stores from the sidebar.

    this.highlightSub = this.mapService.getHighlight$().subscribe((item: StoreWithEstimates) => {
      if (this.mapInstance) {
        this.highlightStoreOnMap(item);
      }
    });

    // Initialize when the map container is available.

    effect(() => {
      const element = this.mapContainerRef();

      if (!element || this.initialized || this.destroyed) {
        return;
      }

      this.initialized = true;

      void this.initMap(element.nativeElement);
    });
  }

  // ------------------------------------------------
  // Lifecycle
  // ------------------------------------------------

  ngOnDestroy(): void {
    this.destroyed = true;

    this.highlightSub?.unsubscribe();

    if (this.mapInstance) {
      this.mapInstance.remove();
      this.mapInstance = null;
    }

    this.storeLayerGroup = null;
    this.buildingLayerGroup = null;
    this.focusedStoreMarker = null;

    this.pinIcons.clear();
  }

  // ------------------------------------------------
  // Initialize map
  // ------------------------------------------------

  async initMap(el: HTMLDivElement): Promise<void> {
    const L = getL();

    if (this.destroyed) return;

    // Start loading.

    this.loadingProgress.set(5);

    // Create map — shows base tile layer immediately (~15%).

    this.mapInstance = L.map(el).setView(HANAU_CENTER, INITIAL_ZOOM);

    this.loadingProgress.set(15);

    // OpenStreetMap tiles.

    L.tileLayer(TILE_URL, {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(this.mapInstance);

    // Tiles loaded (~30%).

    this.loadingProgress.set(30);

    // Create independent layer groups.

    this.storeLayerGroup = L.featureGroup();
    this.buildingLayerGroup = L.featureGroup();

    // Load GeoJSON and populate layers.
    await this.loadMapData(el);

    if (this.destroyed || !this.mapInstance) return;

    // Map fully ready (~100%).

    this.loadingProgress.set(100);

    // Add layer groups to the map in a single step.

    this.storeLayerGroup.addTo(this.mapInstance);
    this.buildingLayerGroup.addTo(this.mapInstance);

    // Center the map on the extent of all loaded store markers.

    if (this.destroyed || !this.mapInstance) return;

    const bounds = this.storeLayerGroup.getBounds();

    if (bounds) {
      const sw = bounds.getSouthWest?.() || { lat: NaN, lng: NaN };
      const ne = bounds.getNorthEast?.() || { lat: NaN, lng: NaN };
      const inHanauRange =
        Number.isFinite(sw.lat) &&
        Number.isFinite(sw.lng) &&
        Number.isFinite(ne.lat) &&
        Number.isFinite(ne.lng) &&
        sw.lat >= 45 &&
        sw.lat <= 55 &&
        ne.lat >= 45 &&
        ne.lat <= 55 &&
        sw.lng >= 5 &&
        sw.lng <= 12 &&
        ne.lng >= 5 &&
        ne.lng <= 12;

      if (inHanauRange) {
        this.mapInstance.fitBounds(bounds, { padding: [30, 30] });
      } else {
        this.mapInstance.setView(HANAU_CENTER, INITIAL_ZOOM);
      }
    } else {
      this.mapInstance.setView(HANAU_CENTER, INITIAL_ZOOM);
    }

    // Invalidate size after the map frame is established.

    this.mapInstance.invalidateSize();

    // Clear progress after a short delay so the user sees 100%.

    setTimeout(() => {
      if (!this.destroyed) {
        this.loadingProgress.set(-1);
      }
    }, 400);
  }

  public focusStore(store: StoreWithEstimates): void {
    if (!this.mapInstance || !store) return;

    const lat = Number(store.store?.lat);
    const lon = Number(store.store?.lon);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      console.warn('[MapView] Invalid shop coordinates:', store);
      return;
    }

    this.mapInstance.invalidateSize({ animate: false });

    this.mapInstance.flyTo([lat, lon], 17, {
      animate: true,
      duration: 0.8,
    });
  }

  // ------------------------------------------------
  // Load GeoJSON
  // ------------------------------------------------

  async loadMapData(_el?: HTMLDivElement): Promise<void> {
    const L = getL();

    if (!this.mapInstance || !this.storeLayerGroup || !this.buildingLayerGroup) {
      return;
    }

    try {
      const data = await firstValueFrom(this.apiService.getMapGeoJSON()).catch(console.error);

      if (this.destroyed || !data?.features) {
        console.warn('[Map] No GeoJSON features found');
        return;
      }

      // Clear existing layers to prevent duplicates.

      this.storeLayerGroup.clearLayers();
      this.buildingLayerGroup.clearLayers();

      let storeCount = 0;
      let buildingCount = 0;
      let invalidCount = 0;

      for (const feature of data.features) {
        const props = feature.properties as Record<string, unknown> | null;

        if (!props) continue;

        // ==========================================
        // Store footprints
        // ==========================================

        const store = asStoreFootprintProps(props);

        if (store) {
          // Backend may provide centroid directly — skip polygon math for new endpoints.
          let lat: number, lon: number;

          const centroid = props['centroid'] as [number, number] | undefined;
          if (centroid && Array.isArray(centroid)) {
            lon = centroid[0];
            lat = centroid[1];
          } else {
            // Fallback for old backends without centroid field.
            const ring = getLargestOuterRing(feature);
            if (!ring) {
              invalidCount++;
              console.warn('[Map] Invalid store geometry:', store.name);
              continue;
            }
            [lat, lon] = computeCentroid(ring);
          }

          if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
            invalidCount++;
            continue;
          }

          const markerData: StoreMarkerData = {
            id: store.id || `store_${lat}_${lon}`,
            name: store.name || 'Unbekannt',
            brand: store.brand || '',
            category: store.category || 'unknown',
            lat,
            lon,
            salesAreaM2: store.sales_area_m2 ?? 0,
            revenueMostLikely: store.revenue_most_likely ?? 0,
          };

          const color = store.fillColor || getStoreColor(store.category);

          const revenueLabel = this.translate.translate('mapPopups.revenue')();

          const areaLabel = this.translate.translate('mapPopups.area')();

          const popupHtml = `
            <div class="store-popup">
              <strong>${escapeHtml(markerData.name)}</strong>

              ${
                markerData.brand
                  ? `<div style="color:#58a6ff">
                       ${escapeHtml(markerData.brand)}
                     </div>`
                  : ''
              }

              <hr>

              <div>
                ${escapeHtml(revenueLabel)}:
                €${markerData.revenueMostLikely.toLocaleString('de-DE')}/ Jahr
              </div>

              <div>
                ${escapeHtml(areaLabel)}:
                ${markerData.salesAreaM2.toLocaleString('de-DE')} m²
              </div>
            </div>
          `;

          // Create and ADD marker to store layer.

          const matched = this.allStores().find(
            (item) => item.store.name?.toLowerCase() === markerData.name.toLowerCase(),
          );

          const circle = L.circleMarker([lat, lon], {
            radius: 8,
            fillColor: color,
            fillOpacity: 0.9,
            color: '#ffffff',
            weight: 2,
          }) as unknown as CircleMarkerLike & { storeRef?: StoreWithEstimates };

          circle.storeRef = matched;

          circle
            .bindPopup(popupHtml)
            .on('click', () => {
              if (circle.storeRef || matched) {
                this.onStoreSelect.emit(circle.storeRef ?? matched!);
              }
            })
            .addTo(this.storeLayerGroup as FeatureGroup);

          storeCount++;

          continue;
        }

        // ==========================================
        // Building footprints
        // ==========================================

        const building = asBuildingFootprintProps(props);

        if (!building || buildingCount >= MAX_BUILDINGS) {
          continue;
        }

        const rings = getOuterRings(feature);

        let addedBuilding = false;

        for (const ring of rings) {
          if (!validateHanauBounds(ring)) {
            continue;
          }

          const coordinates = ring.map(([lon, lat]): [number, number] => [lat, lon]);

          L.polygon(coordinates, {
            fillColor: '#94a3b8',
            fillOpacity: building.fillOpacity ?? 0.15,
            color: '#64748b',
            weight: 1,
          })
            .addTo(this.buildingLayerGroup as FeatureGroup)
            .bindPopup(
              `${escapeHtml(
                this.translate.translate('mapPopups.building')(),
              )}: ${escapeHtml(building.id ?? '?')}`,
            );

          addedBuilding = true;
        }

        if (addedBuilding) {
          buildingCount++;
        }
      }

      this.filteredCount.set(storeCount);

      console.log(
        `[Map] Loaded ${storeCount} stores, ` +
          `${buildingCount} buildings, ` +
          `${invalidCount} invalid features`,
      );
    } catch (error) {
      console.error('[Map] Error loading GeoJSON:', error);
    }
  }

  // ------------------------------------------------
  // Layer visibility
  // ------------------------------------------------

  toggleStores(): void {
    this.showStores.update((value) => !value);

    if (!this.mapInstance || !this.storeLayerGroup) {
      return;
    }

    if (this.showStores()) {
      this.storeLayerGroup.addTo(this.mapInstance);
    } else {
      this.storeLayerGroup.removeFrom(this.mapInstance);
    }
  }

  toggleBuildings(): void {
    this.showBuildings.update((value) => !value);

    if (!this.mapInstance || !this.buildingLayerGroup) {
      return;
    }

    if (this.showBuildings()) {
      this.buildingLayerGroup.addTo(this.mapInstance);
    } else {
      this.buildingLayerGroup.removeFrom(this.mapInstance);
    }
  }

  // ------------------------------------------------
  // Highlight selected store
  // ------------------------------------------------

  highlightStoreOnMap(item: StoreWithEstimates): void {
    if (!item || !this.mapInstance) return;

    const L = getL();

    const lat = Number(item.store?.lat);
    const lon = Number(item.store?.lon);

    // Never invent fallback coordinates.

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < 45 ||
      lat > 55 ||
      lon < 5 ||
      lon > 12
    ) {
      console.warn('[Map] Invalid selected store coordinates:', item.store);

      return;
    }

    // Remove previous highlighted marker.

    if (this.focusedStoreMarker) {
      this.mapInstance.removeLayer(this.focusedStoreMarker);

      this.focusedStoreMarker = null;
    }

    const color = getStoreColor(item.store?.category);

    const popupHtml = `
      <div class="shop-tooltip">
        <strong>
          ${escapeHtml(item.store?.name ?? 'Unbekannt')}
        </strong>

        ${
          item.store?.brand
            ? `<div style="color:#58a6ff">
                 ${escapeHtml(item.store.brand)}
               </div>`
            : ''
        }

        ${
          item.store?.address
            ? `<small style="color:#8b949e">
                 ${escapeHtml(item.store.address)}
               </small>`
            : ''
        }
      </div>
    `;

    // Create highlighted pin.

    const marker = L.marker([lat, lon], {
      icon: this.createPinIcon(color),
      zIndexOffset: 1000,
    });

    marker
      .addTo(this.mapInstance)
      .bindTooltip(popupHtml, {
        direction: 'top',
        offset: [0, -25],
        className: 'shop-tooltip',
      })
      .openTooltip();

    this.focusedStoreMarker = marker;

    this.selectedStoreId.set(item.store.id);

    // Zoom to selected store.

    this.mapInstance.setView([lat, lon], SELECTED_ZOOM, { animate: true });
  }

  // ------------------------------------------------
  // Pin icon creation
  // ------------------------------------------------

  private createPinIcon(color: string): IconOptions {
    const L = getL();

    const svg = `
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="32"
        height="46"
        viewBox="0 0 32 46">

        <path
          d="
            M16 1
            C7.7 1 1 7.7 1 16
            C1 26.5 16 45 16 45
            S31 26.5 31 16
            C31 7.7 24.3 1 16 1Z
          "
          fill="${color}"
          stroke="#fff"
          stroke-width="2"
        />

        <circle
          cx="16"
          cy="16"
          r="6"
          fill="#fff"
        />

      </svg>
    `;

    const icon = L.icon({
      iconUrl: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      iconSize: [32, 46],
      iconAnchor: [16, 46],
      className: '',
    });

    this.pinIcons.set(color, icon);

    return icon;
  }
}
