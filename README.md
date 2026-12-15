# Floorly — Hanau Flächenproduktivität

Ein Full-Stack-Prototyp, der für Supermärkte und Discounter in **Hanau, Deutschland** die Verkaufsfläche und die Flächenproduktivität (Umsatz je m² Verkaufsfläche pro Jahr) schätzt.

> **Probeaufgabe Full-Stack-Developer** — Ziel: nachvollziehbare Annahmen, ehrlicher Blick auf Modellgrenzen, sauberer Code.

## Was macht die App?

Die Anwendung kombiniert drei Geodaten-Quellen, um für jeden Supermarkt/Discounter in Hanau eine Schätzung zu produzieren:

```
Verkaufsfläche = Gebäudegrundriss × geschätzte Geschosse × Einzelhandelsfaktor
Umsatz         = Verkaufsfläche × Branchen-Kennzahl (EUR/m²/Jahr)
```

Die **Web-Oberfläche** visualisiert Ergebnisse auf einer interaktiven Karte, listet alle Märkte mit Filterung und Suche, zeigt detaillierte Berechnungen pro Markt und aggregiert Kennzahlen im Dashboard.

### Ansichten

| Ansicht | Inhalt |
|---------|--------|
| **Dashboard** | Gesamtkennzahlen: Anzahl Märkte, geschätzte Verkaufsfläche, Umsatzspanne, Produktivität |
| **Karte** | Interaktive Leaflet-Karte mit Gebäude-Footprints und Shop-Lozungen (Farbe = Zuverlässigkeit) |
| **Märkte** | Suchbare/Filterbare Liste aller Supermärkte und Discounter mit Schätzwerten |
| **Details** | Komplette Berechnung pro Markt: Grundriss → Geschosse → Verkaufsfläche → Umsatz |
| **Datenquelle** | Inspektion der verarbeiteten Datenquellen (Dateigrößen, Raster-Auflösung, Feature-Anzahl) |

## Tech-Stack

| Schicht | Technologie | Details |
|---------|------------|---------|
| **Backend API** | Java 21, Jakarta EE 10 (JAX-RS) | Open Liberty Server auf Port **9001** |
| **GIS-Pipeline** | GeoTools 34.0, CityGML4j 3.2.4 | CRS-Transformation, GeoTIFF-Verarbeitung, GML-Parsing |
| **Frontend** | Angular 22, Leaflet 1.9, Chart.js 4.6 | `ng serve` auf Port **4200**, Proxy → Backend :9001 |

## Schnelleinstieg

### Voraussetzungen

- **Java 21+** (JDK)
- **Maven 3.8+**
- **Node.js 20+** und Angular CLI
- Datenquellen (siehe unten)

### Backend starten

```bash
cd backend
mvn liberty:run
```

Der Open Liberty Server lädt beim ersten API-Aufruf CityGML, GeoTIFFs und OSM-Daten lazy in den Speicher.  
Verfügbar unter: `http://localhost:9001/api/*`

### Frontend starten

```bash
cd frontend
ng serve --port 4200
```

Das Angular-Dev-Server proxyt `/api/*`-Anfragen automatisch an das Backend (`proxy.conf.json`).  
Verfügbar unter: `http://localhost:4200`

## Daten einrichten

Die App liest Daten aus einem über die Umgebungsvariable `$HANAU_DATA_PATH` konfigurierten Verzeichnis. Fehlt diese Variable, wird der Hardcoded-Default **`C:/data/hanau/`** verwendet.

### PowerShell (Windows)

```powershell
$env:HANAU_DATA_PATH = "F:\Projects\Floorly\data"
```

### Bash (Linux/Mac)

```bash
export HANAU_DATA_PATH=/path/to/hanau/data
```

### Erforderliche Verzeichnisstruktur

```
<HANAU_DATA_PATH>/
├── gml/
│   └── Hanau-LoD2.gml          # CityGML LoD2 Gebäude (~1.1 GB)
│                              (oder .dummy.gml als Fallback)
├── DOM1/
│   └── *.tif                   # DOM1 Raster-Tiles (~315 MB)
├── DGM1/
│   └── *.tif                   # DGM1 Raster-Tiles (~226 MB)
└── json/
    └── hanau_shops.json         # Overpass-Export OSM-Shops (~102 KB)
```

**Wichtig:** `HANAU_DATA_PATH` und die Unterverzeichnisse (`gml/`, `DOM1/`, `DGM1/`, `json/`) müssen übereinstimmen — die Pfade sind im Code (DatasetResource.java, HanauRetailApp.java) hardkodiert.

### Bestehende Daten im Repo

Dieses Repo enthält bereits Beispiel-Daten unter `data/`:

```
data/
├── gml/Hanau-LoD2.dummy.gml   # Minimaler CityGML-Fallback
├── gml/Hanau-LoD2.txt          # Metadaten (55.354 Gebäude)
├── tiff/DOM1_*.tif             # DOM1 Raster-Kacheln
└── json/hanau_shops.json       # OSM Stores (Overpass-Export)
```

Zum Testen mit diesen Daten: `export HANAU_DATA_PATH=F:/Projects/Floorly/data` (Pfad an das eigene System anpassen).

## Architektur

```
┌───────────── Angular 22 Frontend ─────────────┐
│  Dashboard │ Leaflet Map │ Store List │ Detail │
│  Port 4200 ← HTTP → Proxy → /api/* ───────────│
└────────────────────────┬───────────────────────┘
                         │
                  ┌──────▼───────┐
              Open Liberty (Port 9001)
              Java 21 · Jakarta EE 10 · JAX-RS
              ├─ HanauDataBean (CDI-Singleton)
              ├─ GeoTools 34.0 (CRS, GeoTIFF)
              └─ CityGML4j 3.2.4 (GML-Parsing)
                         │
              ┌──────────▼──────────────────┐
              │         Datenquellen          │
              │  CityGML LoD2 GML             │
              │  DOM1 + DGM1 GeoTIFF           │
              │  OSM Overpass JSON            │
              └───────────────────────────────┘
```

Siehe [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) für technische Details.

## Datenquellen

| Quelle | Größe | Format | Beschreibung |
|--------|-------|--------|-------------|
| CityGML LoD2 | ~1.1 GB | GML (CityGML v1.0) | 3D-Gebäudemodelle von HVBG Hessen (~55k Gebäude in Hanau) |
| DOM1 | ~315 MB | GeoTIFF | Digitales Oberflächensmodell (0,5 m Auflösung) |
| DGM1 | ~226 MB | GeoTIFF | Digitales Geländemodell (1 m Auflösung) |
| OSM Shops | ~102 KB | JSON | Supermärkte & Discounter in Hanau via Overpass API |

Details zu Lizenz und Herkunft: [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Methodik

Siehe [docs/ESTIMATION_METHODOLOGY.md](docs/ESTIMATION_METHODOLOGY.md) für die vollständige Berechnungslogik.

Kurzform:

```
Verkaufsfläche = Grundriss × Geschosse × Einzelhandelsfaktor (formatabhängig 55–90%)
Umsatz         = Verkaufsfläche × Umsatz/m²/Jahr (Branchenkennzahl pro Betreiber)
```

Schätzwerte stehen in Java-Konstanten (`SalesEstimate.java`, `Store.java`) — keine externe Konfigurationsdatei.

## API

Vollständige Endpunkte in [docs/API.md](docs/API.md).  
Base URL: `http://localhost:9001/api/`

| Methode | Pfad | Beschreibung |
|---------|------|-------------|
| GET | `/api/health` | Service-Status und Daten-Ladeprüfung |
| GET | `/api/stores` | Alle Märkte (`?category=`, `?q=`) |
| GET | `/api/stores/{id}` | Detailansicht eines Marktes |
| GET | `/api/buildings` | Gebäude (limitiert, `?bbox=`) |
| GET | `/api/buildings/{id}` | Einzelnes Gebäude + Footprint |
| GET | `/api/buildings/{id}/height` | Höhenstatistiken |
| GET | `/api/buildings/{id}/footprint` | GeoJSON-Fußabdruck |
| GET | `/api/map/geojson` | FeatureCollection für Karte (Stores + Buildings) |
| GET | `/api/overview` | Dashboard-Kennzahlen |
| GET | `/api/datasets` | Verfügbare Datenquellen |
| GET | `/api/datasets/inspect` | Detaillierte Pipeline-Inspektion |

## Projektstruktur

```
Floorly/
├── frontend/                    # Angular 22 Frontend
│   ├── src/app/
│   │   ├── components/          # Dashboard, MapView, StoreList, StoreDetail, ...
│   │   ├── services/            # API-, Language-, Translate-Services
│   │   ├── map.service.ts       # Leaflet-Karten-Logik
│   │   ├── models.ts            # TypeScript-Typen
│   │   └── app.ts               # Angular Root-Component
│   ├── proxy.conf.json          # /api → localhost:9001 Proxy
│   └── package.json
├── backend/
│   ├── pom.xml                  # Maven, Java 21, GeoTools, CityGML4j
│   ├── src/main/java/com/immozeitung/hanau/
│   │   ├── HanauRetailApp.java  # CLI-Start (Konsolen-Tool)
│   │   ├── HanauDataBean.java   # CDI-Singleton: Daten-Loading & Caching
│   │   ├── RestConfig.java      # @ApplicationPath("/api") — JAX-RS Entry Point
│   │   ├── model/               # Store, Building, SalesEstimate (POJOs)
│   │   ├── resources/           # JAX-RS Endpunkte (Store, Building, Map, ...)
│   │   ├── citygml/             # CityGML LoD2 Parser (citygml4j)
│   │   ├── raster/              # GeoTIFF-DOM1/DGM1 Höhenberechnung (GeoTools)
│   │   └── osm/                 # OSM Shop-Loader (Jackson JSON)
│   └── src/main/liberty/config/server.xml  # Open Liberty Server-Konfig (:9001)
├── data/                        # Beispiel-Daten (lokal testen)
│   ├── gml/Hanau-LoD2.dummy.gml
│   ├── tiff/DOM1_*.tif
│   └── json/hanau_shops.json
├── docs/
│   ├── ARCHITECTURE.md          # Systemarchitektur & Datenfluss
│   ├── DATA_SOURCES.md          # Lizenz- und Quellenhinweise
│   ├── ESTIMATION_METHODOLOGY.md # Schätzmethodik & Konstanten
│   └── API.md                   # Vollständige API-Dokumentation
├── README.md                    # ← diese Datei
└── package.json                 # Dev-Hilfe (concurrently für beide Servers)
```

## Grenzen des Modells

Dieser Prototyp verwendet **geschätzte** Werte:

| | Gemessen | Geschätzt |
|--|----------|---------|
| Gebäudegrundriss | ❌ ALKIS nicht integriert | ✅ CityGML LoD2 Polygone |
| Gebäudehöhe | ❌ Keine direkte Messung | ⚠️ LoD2 oder DOM1-DGM1 Differenz |
| Verkaufsfläche | ❌ Nie gemessen | ✅ Formelbasiert (Grundriss × Faktor) |
| Umsatz | ❌ Keine Unternehmensdaten | ✅ Branchen-Kennzahlen |

Die Schätzungen sind **Orientierungswerte**, keine offiziellen Zahlen. Alle Annahmen sind in `SalesEstimate.java`, `Store.java` und [ESTIMATION_METHODOLOGY.md](docs/ESTIMATION_METHODOLOGY.md) dokumentiert.

## Lizenz

- OSM-Daten: © OpenStreetMap Contributors (ODbL)
- CityGML/DOM1/DGM1: HVBG Hessen (Nutzungsbedingungen prüfen)
- Code: eigenständig erstellt, keine restriktive Lizenz
