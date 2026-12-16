import type { GeoJSONFeature } from '../models';

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface StoreFootprintProps {
  id: string;
  name: string;
  brand: string;
  category: string;
  fillColor: string;
  sales_area_m2: number;
  revenue_most_likely: number;
  type: 'store_footprint';
}

export interface BuildingFootprintProps {
  id: string;
  type: 'building';
  fillOpacity: number;
}

export interface StoreMarkerData {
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

export function asStoreFootprintProps(obj: Record<string, unknown>): StoreFootprintProps | null {
  if (obj['type'] !== 'store_footprint') return null;
  return obj as unknown as StoreFootprintProps;
}

export function asBuildingFootprintProps(obj: Record<string, unknown>): BuildingFootprintProps | null {
  if (obj['type'] !== 'building') return null;
  return obj as unknown as BuildingFootprintProps;
}

// --------------------------------------------------
// Colors
// --------------------------------------------------

export function getStoreColor(category: string | undefined): string {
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

export function escapeHtml(value: unknown): string {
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
 * GeoJSON coordinates: [longitude, latitude]
 */
export function getOuterRings(feature: GeoJSONFeature): number[][][] {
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
 * Validate GeoJSON coordinates (approx. Hanau bounds).
 */
export function validateHanauBounds(ring: number[][]): boolean {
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
 * Calculate approximate polygon area (shoelace).
 */
export function getRingArea(ring: number[][]): number {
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
 * Returns [latitude, longitude].
 */
export function computeCentroid(ring: number[][]): [number, number] {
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
export function getLargestOuterRing(feature: GeoJSONFeature): number[][] | null {
  const rings = getOuterRings(feature).filter(validateHanauBounds);

  if (!rings.length) return null;

  return rings.sort((a, b) => getRingArea(b) - getRingArea(a))[0];
}

// --------------------------------------------------
// Centroid helpers
// --------------------------------------------------

/**
 * Extract a [lat, lon] centroid from a GeoJSON feature.
 *
 * Prefers a backend-provided `centroid` property ([lon, lat]) with
 * automatic fallback to polygon-based derivation for older endpoints.
 */
export function getCentroidFromFeature(feature: GeoJSONFeature): [number, number] | null {
  const props = (feature.properties as Record<string, unknown> | null) ?? {};
  const centroid = props['centroid'] as [number, number] | undefined;

  if (centroid && Array.isArray(centroid)) {
    return [centroid[1], centroid[0]]; // backend sends [lon, lat], we return [lat, lon]
  }

  // Fallback: derive from polygon geometry
  const ring = getLargestOuterRing(feature);
  if (!ring) return null;

  return computeCentroid(ring);
}
