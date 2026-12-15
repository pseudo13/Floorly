# Architektur der Hanau Flächenproduktivität-Analyse

## Überblick

Diese Anwendung schätzt Verkaufsfläche (Verkaufsfläche) und Flächenproduktivität (Umsatz je m² pro Jahr) für Supermärkte und Discounter in Hanau, Deutschland.

```
┌─────────────────────┐     HTTP/REST      ┌──────────────────┐
│   Angular 22        │ ◄────────────────► │  Open Liberty    │
│   + Leaflet +       │                    │  Java 21 /       │
│   Chart.js          │                    │  Jakarta EE 10   │
└─────────────────────┘                    └────────┬─────────┘
                                                     │
                      ┌──────────────────────────────┼──────────────────────┐
                      │                              │                      │
              ┌───────▼───────┐            ┌─────────▼─────────┐   ┌────────▼────────┐
              │ CityGML LoD2  │            │    DOM1 + DGM1    │   │  OSM / Overpass │
              │ GML Parser    │            │  GeoTools Raster  │   │  JSON           │
              └───────────────┘            └───────────────────┘   └─────────────────┘
                      │                              │                      │
              ┌───────▼──────────────────────────────▼──────────────────────▼────────┐
              │                     HanauDataBean (CDI Singleton)                     │
              │  CityGML-Buildings │ Raster-Heights │ Store-Matches │ Caching        │
              └───────────────────────────────────────────────────────────────────────┘
```

## Backend — Schichten

### 1. JAX-RS API Layer (`resources/`)

| Resource | Pfad | Verantwortung |
|----------|------|---------------|
| `HealthResource` | `/api/health` | Ladeprüfung, Daten-Status |
| `StoreResource` | `/api/stores`, `/api/stores/{id}` | Store-Daten, Filterung (`?category=`, `?q=`) |
| `BuildingResource` | `/api/buildings`, `/api/buildings/{id}/*` | Gebäude-Lookup, Footprint-GeoJSON, Höhenstatistiken |
| `MapResource` | `/api/map/geojson` | FeatureCollection mit Store-Footprints + Building-Contours |
| `OverviewResource` | `/api/overview` | Aggregierte Kennzahlen (Store Count, Sales Area, Revenue Ranges) |
| `DatasetResource` | `/api/datasets`, `/api/datasets/inspect` | Datenverfügbarkeit, Dateigrößen, Raster-Metadaten |

**Entry Point:** `RestConfig.java` — `@ApplicationPath("/api")` aktiviert JAX-RS Resource Discovery.

### 2. Data Layer (`HanauDataBean`)

Singleton CDI Bean (`HanauDataBean.java`) mit lazy Loading:

```
First API Request → HanauDataBean.load()
    ├─ StoreLoader.load(json)       — Overpass JSON parsen (Jackson)
    ├─ CityGMLProcessor.load(gml)   — citygml4j GML Parser
    ├─ RasterProcessor.load(tiff)×N — GeoTools GeoTIFF reader pro Tile
    └─ matchStoresToBuildings()     — Geocoding & Association
```

Der Default-Pfad ist **`C:/data/hanau/`** (hardcoded). Überschreibbar via `HANAU_DATA_PATH` Umgebungsvariable. Unterverzeichnisse: `gml/`, `DOM1/`, `DGM1/`, `json/`.

### 3. GIS Processing Pipeline

| Komponente | Bibliothek | Aufgabe |
|-----------|------------|---------|
| CityGML Parser | citygml4j 3.2.4 | Parse `.gml` → Building-Footprints + LoD2-Höhen |
| CRS Transform | GeoTools gt-referencing | EPSG:25832 (UTM32N, metrisch) → EPSG:4326 (WGS84, Karte) |
| Raster Reader | GeoTools gt-geotiff, gt-image | DOM1/DGM1 GeoTIFF tiles lesen |
| Höhen-Diff | Eigenständig | `DOM1[lat,lon] - DGM1[lat,lon]` innerhalb Buildings |

### 4. Estimation Engine (`model/SalesEstimate.java`)

```
Verkaufsfläche:
  footprint_area   = CityGML Polygon Fläche (EPSG:25832)
  estimated_floors = ceil(building_height_m / 3.5)
  gross_floor_area = footprint_area × floors
  sales_area       = gross_floor_area × retail_factor (formatabhängig 55–90%)

Umsatz:
  annual_revenue   = sales_area × revenue_per_sqm_benchmark (operator-specific)

Unsicherheit: min = likely×0.7, max = likely×1.3
```

**Retail Factor:**

| Format | Faktor | Beispiel |
|--------|--------|---------|
| Discounter (Lidl, Aldi, Norma, etc.) | 70% | Fast gesamte Fläche = Regal |
| Supermarkt (Rewe, Edeka) | 65% | Teilfläche = Lager/Büro |
| Großhandel | 55% | Mehrstöckig + Service |
| Feinkost | 60% | Theken/Lager-Anteil |

**Revenue Benchmarks** (`Store.java` / `SalesEstimate.java`):

| Operator Type | EUR/m²/Jahr |
|--------------|-------------|
| Supermarket | ~4.200 |
| Discount | ~3.500 |
| Wholesale | ~1.800 |
| Delikatesse | ~3.200 |
| Default | ~3.500 |

### 5. Frontend — Angular Komponenten

```
AppComponent (Root)
├── DashboardComponent  — Kennzahlen-Kacheln
├── MapViewComponent    — Leaflet-Karte mit GeoJSON-Layer
├── StoreListComponent — Suchbare/Filterbare Marktliste
├── StoreDetailComponent — Detailansicht pro Markt
├── MobileViewComponent — Responsive Layout
└── LanguageSelectorComponent — i18n (de/en)
```

**Mapping-Daten:** Leaflet zeigt `GET /api/map/geojson` Features. Store-Footprints werden als Polygon-Lozungen gerendert, fallback Kreise mit area-basiertem Radius. Farben kommen aus der Zuordnung `CATEGORY_COLORS` in MapResource.java.

## Datenfluss

1. **Start**: Backend lädt CityGML, GeoTIFFs und OSM-Daten lazy beim ersten API-Aufruf via `HanauDataBean`
2. **Building Extraction**: GML wird mit citygml4j geparst → Fußabdrücke + LoD2-Höhen für ~55k Gebäude
3. **Raster Analysis**: DOM1 - DGM1 berechnet innerhalb der Gebäudetypen mit GeoTools
4. **Association**: Nahesteigendes matching Store ↔ Building (euklidische Distanz in Metern)
5. **Estimation**: `SalesEstimate.calculate()` → Verkaufsfläche + Umsatz-Range (min/likely/max)
6. **API/FE**: GeoJSON für Leaflet-Karte, JSON für Angular-Komponenten

## Konfiguration

Alle Schätzwerte sind **Java-Konstanten** in den Model-Klassen:

| Datei | Variable | Beispielwert |
|-------|----------|-------------|
| `SalesEstimate.java` | `floorHeightUsedM` | 3.5 m/Geschosse |
| `SalesEstimate.java` | `retailFactor` (switch-case) | 0.70 (Discounter), 0.65 (Supermarkt) |
| `Store.java` | `getRevenuePerSqmYear()` | 3500–4200 EUR/m²/Jahr |
| `HanauRetailApp.java` | `BASE_PATH` | `C:/data/hanau/` oder `$HANAU_DATA_PATH` |

## Daten-Pfade (Hardcoded)

```
HanauDataBean:
  gml → BASE_PATH + "gml/Hanau-LoD2.gml"
  dom1 → BASE_PATH + "DOM1/" (*.tif)
  dgm1 → BASE_PATH + "DGM1/" (*.tif)
  shops → BASE_PATH + "json/hanau_shops.json"

DatasetResource (inspect):
  gleiche Pfade wie oben für Metadaten-Lesung
```

## Grenzen des Modells

- **Kein ALKIS**: Fußabdrücke stammen aus CityGML LoD2, nicht aus offiziellen Katasterdaten
- **DOM1-DGM1 Höhe**: Enthält Vegetation und Infrastruktur (Bäume, Zäune) → robuste Statistiken (Median/P95) verwendet
- **Verkaufsfläche**: Geschätzt aus Gebäudegrundriss × Faktor, nicht gemessen
- **Umsatz**: Branchen-Kennzahlen, keine tatsächlichen Unternehmensdaten
- **Zuverlässigkeit**: Schwankt mit Datenqualität; LoD2-Daten sind zuverlässiger als rasterbasierte Schätzungen
