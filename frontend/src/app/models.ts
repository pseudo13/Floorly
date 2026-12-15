// ============================================================
// Hanau Retail Analysis — TypeScript interfaces
// ============================================================

export interface Store {
  id: string;
  name: string;
  brand?: string;
  operator?: string;
  category: string;
  address?: string;
  postcode?: string;
  street?: string;
  lat?: number;
  lon?: number;
  association_confidence?: string;
}

export interface SalesAreaEstimate {
  area_min_m2: number;
  area_most_likely_m2: number;
  area_max_m2: number;
  gross_floor_area_m2: number;
  footprint_area_m2: number;
  estimated_floors: number;
  retail_factor: number;
  retail_format: string;
  floor_height_used_m?: number;
  explanation: string;
}

export interface RevenueEstimate {
  productivity_per_sqm: number;
  annual_revenue_min: number;
  annual_revenue_most_likely: number;
  annual_revenue_max: number;
  explanation: string;
}

export interface BuildingInfo {
  id: string;
  footprint?: PolygonCoordinate[] | null;
  height_lo_d2?: number;
  roof_type?: string;
  area_m2?: number;
}

export type PolygonCoordinate = [number, number];

export interface StoreWithEstimates {
  store: Store;
  building: BuildingInfo | null;
  sales_area: SalesAreaEstimate;
  revenue: RevenueEstimate;
  confidence_breakdown?: Record<string, number>;
}

export interface OverviewData {
  total_stores: number;
  supermarkets: number;
  discounters: number;
  verified_associations: number;
  total_sales_area_m2: number;
  avg_productivity_per_sqm: number;
  total_revenue_min_eur: number;
  total_revenue_most_likely_eur: number;
  total_revenue_max_eur: number;
}

export interface DatasetInspect {
  osm_store_count: number;
  store_format_breakdown: Record<string, number>;
  processed_at: string;
  datasets?: {
    citygml?: Record<string, unknown>;
    dom1?: Record<string, unknown>;
    dgm1?: Record<string, unknown>;
  };
}

/** GeoJSON feature with typed properties for store footprints and buildings */
export interface StoreFootprintProperties {
  id: string;
  name: string;
  brand: string;
  category: string;
  fillColor: string;
  sales_area_m2: number;
  revenue_most_likely: number;
  type: 'store_footprint';
}

export interface BuildingFootprintProperties {
  id: string;
  type: 'building';
  fillOpacity: number;
}

/** GeoJSON Feature as returned from the API — loosely typed geometry, typed properties */
export interface GeoJSONFeature<P = Record<string, unknown>> {
  type: 'Feature';
  properties: P;
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
}

/** Response shape of GET /api/stores */
export interface StoresApiResponse {
  stores: StoreWithEstimates[];
}

/** Response shape of GET /api/map/geojson */
export type MapGeoJSONResponse = { features: GeoJSONFeature[] };

/** Response shape of GET /api/buildings */
export type BuildingsApiResponse = { features: GeoJSONFeature<Record<string, unknown>>[] };
