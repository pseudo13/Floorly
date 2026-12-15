# Datenquellen

## 1. CityGML LoD2 Gebäude (HVBG Hessen)

- **Quelle**: HVBG Hessen (https://www.hvbg.de/), Produktblatt 3D-Gebäudemodell
- **Datei**: `PKT_Kreisfreie Stadt Hanau/Hanau-LoD2/Hanau-LoD2.gml`
- **Größe**: ~1.1 GB
- **Format**: CityGML v1.0 (nicht v2!)
- **Namespace**: `http://www.opengis.net/citygml/1.0` mit `bldg:Building` Elementen
- **CRS**: ETRS89 / UTM32 DE DHHN2016 NH (`urn:adv:crs:ETRS89_UTM32*DE_DHHN2016_NH`) ≈ EPSG:25832
- **Umfang**: ~75,000 Gebäude in Hanau
- **Koordinatenbereich**: 490146–502162 (Easting), 5547010–5560375 (Northing)

### Aufbau der GML

Jedes Gebäude enthält:
- `gml:id` (z.B. `DEHE05970000goO1`) — ALKIS-OID als ID
- `gen:stringAttribute name="ALKISOID"` — identische OID
- `gen:intAttribute name="LAGEZURERD"` — Lage zur Erde (0 = im Erdgeschoss)
- `gen:intAttribute name="GFK"` — Geschosszahl-Faktor
- Geometrie: Polygon in LoD2 (Gebäudefußabdruck als extrudierte Fläche)
- Dachinformationen optional (plattdach, walmdach, satteldach, pultdach)

###坐标系转换

Da CityGML EPSG:25832 verwendet (UTM Zone 32N, Metri), können Flächen direkt in m² berechnet werden. Für die Darstellung auf der Karte muss nach EPSG:4326 (WGS84) transformiert werden.

## 2. DOM1 — Digitales Oberflächensmodell

- **Quelle**: HVBG Hessen / Landesvermessungsamt Hessen
- **Datei**: `Hanau-DOM1/` (GeoTIFF, ~315 MB)
- **Auflösung**: 0.5m (typisch für DOM1 in Hessen)
- **Inhalt**: Höhe der Erdoberfläche inkl. Gebäude, Vegetation, Infrastruktur

## 3. DGM1 — Digitales Geländemodell

- **Quelle**: HVBG Hessen / Landesvermessungsamt Hessen
- **Datei**: `Hanau-DGM1/` (GeoTIFF, ~226 MB)
- **Auflösung**: 1m (typisch für DGM1 in Hessen)
- **Inhalt**: Höhe der Erdoberfläche OHNE Gebäude und Vegetation (Bodenmodell)

### DOM1 - DGM1 = Gebäudenhöhe

Die Differenz bildet die Objektgröße:
```python
building_height[lat,lon] = DOM1[lat,lon] - DGM1[lat,lon]
```

Nur Werte innerhalb der Gebäudepolygone werden berücksichtigt. Vegetationspixel (hohe positive Werte) werden durch robuste Statistiken (Median, P75, P95) herausgefiltert.

## 4. OpenStreetMap / Overpass API

- **URL**: https://overpass-api.de/api/interpreter
- **Lokale Daten**: `hanau_shops.json` (~102 KB)
- **Abfrage**: `shop=supermarket`, `shop=discount` innerhalb von Hanau
- **Lizenz**: ODbL (https://opendatacommons.org/licenses/odbl/1.0/)
- **Namensnennung erforderlich**

### Gefundene Geschäftstypen in Hanau:
- **Discounter**: Lidl, Aldi Süd, Netto Marken-Discount, Norma, Penny
- **Supermärkte**: Rewe Center, Edeka, Nahkauf
- **Bio/Spezialität**: Denns BioMarkt, Reformhaus Brunzel, Weltladen
- **International**: Firat Center, Meena Bazar, verschiedene Importgeschäfte

### ALKIS (HVBG Hessen)

- **Quelle**: https://www.gds.hessen.de/, https://www.geoportal.hessen.de/
- **Verfügbarkeit**: HVBG stellt ALKIS-Daten als Open Data bereit (WFS/Download)
- **In dieser Analyse**: Gebäudegrundrisse stammen aus CityGML LoD2 (enthält bereits ALKIS-basierte Polygone)

## 5. PKT_Kreisfreie Stadt Hanau

- Enthält den verlinkten CityGML Download (`Hanau-LoD2.gml`)
- XML-Metadaten: `415000-Hanau_20261207_1von1_490146_5547010.xml` (Download-Bestätigung)

## Lizenzhinweise

| Quelle | Lizenz | Hinweis |
|--------|--------|---------|
| OSM/Overpass | ODbL 1.0 | Namensnennung erforderlich, Weitergabe unter gleicher Lizenz |
| CityGML LoD2 | HVBG Open Data | Nutzungsbedingungen der HVBG prüfen |
| DOM1/DGM1 | HVBG Open Data | Nutzungsbedingungen der HVBG prüfen |
