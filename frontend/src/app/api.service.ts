import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  OverviewData,
  DatasetInspect,
  StoreWithEstimates,
  BuildingInfo,
  MapGeoJSONResponse,
  StoresApiResponse,
  BuildingsApiResponse,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly baseUrl = '/api';

  constructor(private http: HttpClient) {}

  getOverview(): Observable<OverviewData> {
    return this.http.get<OverviewData>(`${this.baseUrl}/overview`);
  }

  /** Fetch paginated/filtered store list. Response typed as StoresApiResponse. */
  getStores(filter?: string, search?: string): Observable<StoresApiResponse> {
    let params = new HttpParams();
    if (filter) params = params.set('category', filter);
    if (search) params = params.set('q', search);
    return this.http.get<StoresApiResponse>(`${this.baseUrl}/stores`, { params });
  }

  getStore(storeId: string): Observable<StoreWithEstimates> {
    return this.http.get<StoreWithEstimates>(`${this.baseUrl}/stores/${storeId}`);
  }

  /** Fetch map GeoJSON — features are loosely typed because the backend geometry is unknown. */
  getMapGeoJSON(): Observable<MapGeoJSONResponse> {
    return this.http.get<MapGeoJSONResponse>(`${this.baseUrl}/map/geojson`);
  }

  /** Fetch building GeoJSON for a given bbox. */
  getBuildings(bbox?: string): Observable<BuildingsApiResponse> {
    let p = new HttpParams();
    if (bbox) p = p.set('bbox', bbox);
    return this.http.get<BuildingsApiResponse>(`${this.baseUrl}/buildings`, { params: p });
  }

  getBuilding(id: string): Observable<BuildingInfo> {
    return this.http.get<BuildingInfo>(`${this.baseUrl}/buildings/${id}`);
  }

  /** Fetch building footprint as [[lon, lat], ...] polygon ring */
  getBuildingFootprint(id: string): Observable<[number, number][]> {
    return this.http
      .get<MapGeoJSONResponse>(`${this.baseUrl}/buildings/${id}/footprint`)
      .pipe(
        map((res) => {
          const features = res?.features ?? [];
          const firstFeature = features[0];
          if (!firstFeature) return [] as [number, number][];
          const ring = firstFeature.geometry?.coordinates;
          if (!Array.isArray(ring)) return [] as [number, number][];
          const exterior = ring[0];
          return Array.isArray(exterior) ? (exterior as unknown as [number, number][]) : [];
        }),
      );
  }

  getInspect(): Observable<DatasetInspect> {
    return this.http.get<DatasetInspect>(`${this.baseUrl}/datasets/inspect`);
  }
}
