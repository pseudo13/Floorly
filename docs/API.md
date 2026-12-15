# API Reference

Alle Endpunkte sind unter `http://localhost:9001/api` verfügbar.  
Dokumentation in Java-Quelldateien (`backend/src/main/java/com/immozeitung/hanau/resources/`).

## Health & Metadaten

| Methode | Pfad | Beschreibung |
|---------|------|-------------|
| GET | `/api/health` | Service-Status, Daten-Ladeprüfung |
| GET | `/api/datasets` | Verfügbare Datenquellen (Stadt, Anzahl, Dateigrößen) |
| GET | `/api/datasets/inspect` | Detaillierte Pipeline-Inspektion (Debug) |

## Märkte (Stores)

| Methode | Pfad | Beschreibung |
|---------|------|-------------|
| GET | `/api/stores` | Alle Märkte mit Filtern |
| GET | `/api/stores/{storeId}` | Detailansicht eines Marktes |

### Query-Parameter für `GET /api/stores`

| Parameter | Typ | Beschreibung |
|-----------|-----|-------------|
| `category` | string | Filter: `discount`, `supermarket`, `convenience`, `wholesale`, `deli` |
| `q` | string | Freitextsuche im Namen/Brand |

## Gebäude (Buildings)

| Methode | Pfad | Beschreibung |
|---------|------|-------------|
| GET | `/api/buildings` | Alle Gebäude (limitiert, max 50 pro Anfrage) |
| GET | `/api/buildings/{buildingId}` | Einzelnes Gebäude mit Footprint-Array |
| GET | `/api/buildings/{buildingId}/height` | Höhenstatistiken (DOM1-DGM1 innerhalb Building) |
| GET | `/api/buildings/{buildingId}/footprint` | GeoJSON-Fußabdruck des Gebäudes |

### Query-Parameter für `GET /api/buildings`

| Parameter | Typ | Beschreibung |
|-----------|-----|-------------|
| `bbox` | string | Bounding Box: `min_lon,min_lat,max_lon,max_lat` |

## Karte

| Methode | Pfad | Beschreibung |
|---------|------|-------------|
| GET | `/api/map/geojson` | FeatureCollection mit Store-Footprints + Building-Contours für Leaflet |

## Dashboard

| Methode | Pfad | Beschreibung |
|---------|------|-------------|
| GET | `/api/overview` | Aggregierte Kennzahlen (Stores, Sales Area, Revenue Ranges, Produktivität) |

---

### Beispiel: Alle Discounter abrufen

```bash
curl http://localhost:9001/api/stores?category=discount
```

### Beispiel: Markt-Detail

```bash
curl http://localhost:9001/api/stores/osm_node_521541199
```

### Beispiel: Gebäude-Footprint

```bash
curl http://localhost:9001/api/buildings/DEHE05970000goO1/footprint
```
