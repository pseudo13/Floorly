# Schätzmethodik (Estimation Methodology)

## Verkaufsfläche (Verkaufsfläche)

### Grundprinzip

```
Verkaufsfläche = Grundrissfläche × Anzahl_Geschosse × Einzelhandelsfaktor
```

### Schritt 1: Grundrissfläche

Die Grundrissfläche wird aus der CityGML LoD2-Geometrie berechnet:
- Das Polygon der Gebäudekante wird in EPSG:25832 (UTM Zone 32N, meter) gemessen
- Bei Fehlen von CityGML: OSM `building` Way Fläche als Näherung

### Schritt 2: Geschossaabschätzung

```
Anzahl_Geschosse = round(Gebäudehöhe / 3.5m)
```

**Höhenquelle** (Priorität):
1. **LoD2 Höhe**: Direkter Wert aus CityGML `genericAttribute` — zuverlässigste Quelle
2. **DOM1-DGM1 Median**: Robuste Schätzung aus rasterbasierten Höhenstatistiken innerhalb der Polygon
3. **Standard 3.5m**: Fallback ohne Gebäudehöhen

**Warum Median statt Maximum?** DOM1-DGM1 enthält Vegetations-Höhen (Bäume auf dem Dach), Antennen und andere Artefakte. Das Maximum wäre unrealistisch. Der Median oder P95 ist robuster.

### Schritt 3: Einzelhandelsfaktor (Retail Area Factor)

Nicht jede Fläche eines Gebäudes ist Verkaufsfläche! Lager, Büros, Technikräume, Eingänge reduzieren den Anteil.

| Format | Faktor | Begründung |
|--------|--------|-----------|
| Discount (Lidl, Aldi, Netto, Norma, Penny) | 90% | Einfachgeschossig, fast gesamte Fläche ist Regal |
| Standard-Supermarkt (Rewe, Edeka, Nahkauf) | 70% | Teilfläche in gemischt-genutztem Gebäude; Lager/Büro-Flächen |
| Hypermarkt (Kaufland etc.) | 50% | Große Fläche, aber oft mehrstöckig oder mit Service-Bereich |
| Bio-Markt (Denns, Reformhaus) | 60% | Kleinere Läden, höherer Anteil an Theke/Lager |
| Convenience/International | 40% | Sehr kleine Flächen in größeren Gebäuden |

### Unsicherheitsintervall

Für jede Schätzung: `min = point × (1 - range)`, `max = point × (1 + range)`
- Mit LoD2 Daten: ±15% (höhere Sicherheit durch reale Höhen)
- Ohne GebäudeDaten: ±30%

## Umsatzschätzung

### Grundprinzip

```
Umsatz = Verkaufsfläche × Umsatz_pro_m²_jahr
```

### Branchenkennzahlen (Umsatz je m² Verkaufsfläche pro Jahr)

| Betreiber | EUR/m²/Jahr | Quelle |
|-----------|-------------|--------|
| Lidl | 18.000 | Branchen benchmarks (DE Lebensmitteleinzelhandel) |
| Aldi Süd | 17.500 | Branchen benchmarks |
| Netto Marken-Discount | 16.000 | Branchen benchmarks |
| Norma | 14.000 | Branchen benchmarks |
| Penny | 13.500 | Branchen benchmarks |
| Rewe Center | 20.000 | Branchen benchmarks |
| Edeka | 21.000 | Branchen benchmarks |
| Nahkauf | 18.500 | Branchen benchmarks |
| Denns BioMarkt | 19.000 | Bio-Supermarkt benchmark |
| **Default** | **17.000** | Branchendurchschnitt DE |

### Wichtige Hinweise

- Diese Kennzahlen beziehen sich auf **einzelne Filialen**, nicht auf Konzernumsatz!
- Quelle: Öffentliche Branchenberichte, Unternehmensangaben, Handelsstudien (DE)
- Die Werte sind **geschätzt** und können je nach Standort, Kaufkraft, Wettbewerb erheblich abweichen
- Kein offizielles Statistisches Bundesamt Datum — rein berechnete Näherungswerte

### Unsicherheitsintervall Umsatz

```
min = sales_area_min × revenue_per_sqm
max = sales_area_max × revenue_per_sqm
```

## Konfigurationsmöglichkeiten

Alle Faktoren sind als Java-Konstanten in den Model-Klassen definiert:

| Klasse | Variable / Methode | Typ | Beispielwert |
|--------|-------------------|-----|-------------|
| `SalesEstimate.java` | `floorHeightUsedM` | double | 3.5 (Höhe pro Geschoss) |
| `SalesEstimate.java` | `retailFactor` (switch-case) | double | 0.70 (Discounter), 0.65 (Supermarkt) |
| `Store.java` | `getRevenuePerSqmYear()` | switch-case | 3500–4200 EUR/m²/Jahr je Typ |

Änderungen an den Schätzwerten erfolgen direkt im Java-Quellcode.

## Grenzen

1. **Keine gemessene Verkaufsfläche** — alles geschätzt aus Gebäudegeometrie
2. **Keine tatsächlichen Umsatzzahlen** — Branchenkennzahlen als Proxy
3. **Gebäudezuordnung unsicher** bei mehreren Märkten im selben Gebäude
4. **Vegetations-Artefakte** in DOM1-DGM1 können Höhen verfälschen
5. **Standortfaktoren** (Kaufkraft, Wettbewerb) werden nicht berücksichtigt
