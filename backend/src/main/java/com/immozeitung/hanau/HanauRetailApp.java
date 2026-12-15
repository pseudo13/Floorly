package com.immozeitung.hanau;

import com.immozeitung.hanau.citygml.CityGMLProcessor;
import com.immozeitung.hanau.model.Building;
import com.immozeitung.hanau.model.SalesEstimate;
import com.immozeitung.hanau.model.Store;
import com.immozeitung.hanau.osm.StoreLoader;
import com.immozeitung.hanau.raster.RasterProcessor;

import java.io.File;
import java.util.*;

/**
 * Startet die Analyse lokal als Konsolen-Tool (ohne Webserver).
 * Für den lokalen Dev-Server mit Payara Micro: mvn payara-micro:run
 *
 * Alternativ standalone: java -jar target/hanau-retail-analysis-1.0.0.jar
 */
public class HanauRetailApp {

    private static final String BASE_PATH = System.getenv("HANAU_DATA_PATH") != null
            ? System.getenv("HANAU_DATA_PATH") : "C:/data/hanau/";

    public static void main(String[] args) {
        System.out.println("╔══════════════════════════════════════════════════╗");
        System.out.println("║   Hanau Retail Analysis - Flächenermittlung      ║");
        System.out.println("║   Supermarkt/Discounter Umsatzmodell             ║");
        System.out.println("╚══════════════════════════════════════════════════╝\n");

        // 1. OSM Stores laden
        System.out.println("\n─".repeat(60));
        System.out.println("1. Lade OSM Supermärkte/Discounter...");
        System.out.println("─".repeat(60));

        File shopsJson = new File(BASE_PATH + "json/hanau_shops.json");
        StoreLoader storeLoader = new StoreLoader();
        List<Store> stores = storeLoader.load(shopsJson);
        System.out.println("  Stores gefunden: " + stores.size());

        // 2. CityGML Gebäude laden
        System.out.println("\n─".repeat(60));
        System.out.println("2. Lade CityGML Gebäude...");
        System.out.println("─".repeat(60));

        File gmlFile = new File(BASE_PATH + "gml/Hanau-LoD2.gml");
        CityGMLProcessor cityGMLProcessor = new CityGMLProcessor();
        boolean cityGmlLoaded = cityGMLProcessor.load(gmlFile);

        if (!cityGmlLoaded) {
            System.err.println("[!] CityGML konnte nicht geladen werden. Analyse abgebrochen.");
            return;
        }

        List<Building> buildings = cityGMLProcessor.getBuildings();
        System.out.println("  Gebäude gesamt: " + buildings.size());

        // 3. GeoTIFF Raster laden (DOM1)
        System.out.println("\n─".repeat(60));
        System.out.println("3. Lade DOM1/Raster Daten...");
        System.out.println("─".repeat(60));

        File[] tiffFiles = getTiffFiles(BASE_PATH + "tiff/");
        int rasterCount = 0;
        for (File f : tiffFiles) {
            RasterProcessor raster = new RasterProcessor();
            if (raster.load(f)) rasterCount++;
        }
        System.out.println("  Raster-Kacheln: " + rasterCount);

        // 4. Stores mit Buildings verknüpfen und Estimates berechnen
        System.out.println("\n─".repeat(60));
        System.out.println("4. Verknüpfe Stores mit Gebäuden...");
        System.out.println("─".repeat(60));

        List<StoreBuildingMatch> matches = matchStoresToBuildings(stores, buildings);

        // 5. Umsatz-Schätzungen berechnen und Ergebnisse ausgeben
        System.out.println("\n" + "═".repeat(80));
        System.out.println("ERGEBNISSE:");
        System.out.println("═".repeat(80));

        double totalSalesArea = 0;
        double totalRevenueLikely = 0;

        for (StoreBuildingMatch match : matches) {
            SalesEstimate est = calculateSalesEstimate(match);

            totalSalesArea += est.getSalesAreaM2();
            totalRevenueLikely += est.getAnnualRevenueMostLikely();

            System.out.printf("\n  [%s] %s%n", est.getRetailFormat(), match.store.getName());
            System.out.printf("      Grundriss: %.0f m² | Geschosse: %d | Verkaufsfläche: %.0f m²%n",
                match.building.getFootprintAreaM2(), est.getEstimatedFloors(), est.getSalesAreaM2());
            System.out.printf("      Umsatz geschaetzt: €%,.0f/Jahr (Produktivität: €%,.0f/m²/Jahr)%n",
                est.getAnnualRevenueMostLikely(), est.getRevenuePerSqmYear());
        }

        // Zusammenfassung
        System.out.println("\n" + "═".repeat(80));
        System.out.println("ZUSAMMENFASSUNG:");
        System.out.println("═".repeat(80));
        System.out.printf("  Stores gesamt:     %d%n", stores.size());
        System.out.printf("  Gebaeude geladen:  %d%n", buildings.size());
        System.out.printf("  Raster-Kacheln:    %d%n", rasterCount);
        System.out.printf("  Gesamt-Verkaufsfl.: %.0f m²%n", totalSalesArea);
        System.out.printf("  Gesamt-Umsatz (gesch.): €%,.0f/Jahr%n", totalRevenueLikely);
        double avgProd = totalSalesArea > 0 ? totalRevenueLikely / totalSalesArea : 0;
        System.out.printf("  Durchschnitt/m²:   €%,.0f/Jahr%n", avgProd);
        System.out.println("\n═".repeat(80) + "\n");
    }

    private static List<StoreBuildingMatch> matchStoresToBuildings(List<Store> stores, List<Building> buildings) {
        List<StoreBuildingMatch> matches = new ArrayList<>();
        for (Store store : stores) {
            double minDist = Double.MAX_VALUE;
            Building closest = null;
            for (Building bld : buildings) {
                double dx = (store.getLon() - bld.getCentroidLon()) * 111320 * Math.cos(Math.toRadians(store.getLat()));
                double dy = (store.getLat() - bld.getCentroidLat()) * 111320;
                double dist = Math.sqrt(dx*dx + dy*dy);
                if (dist < minDist) { minDist = dist; closest = bld; }
            }
            if (closest != null) matches.add(new StoreBuildingMatch(store, closest, minDist));
        }
        return matches;
    }

    private static SalesEstimate calculateSalesEstimate(StoreBuildingMatch match) {
        Building bldg = match.building();
        Store store = match.store();
        double floorHeightM = 3.5;
        int estimatedFloors = estimateFloors(bldg.getLoft2HeightM());

        SalesEstimate estimate = new SalesEstimate();
        String shopType = store.getShopType() != null ? store.getShopType() : "supermarket";
        estimate.calculate(
            bldg.getId(),
            store.getName() != null ? store.getName() : "Unbekannt",
            bldg.getFootprintAreaM2(),
            estimatedFloors, floorHeightM, shopType
        );
        return estimate;
    }

    private static int estimateFloors(Double heightM) {
        if (heightM == null || heightM <= 0) return 2;
        return Math.max(1, (int) Math.ceil(heightM / 3.5));
    }

    private static File[] getTiffFiles(String dirPath) {
        File tiffDir = new File(dirPath);
        if (!tiffDir.exists()) return new File[0];
        return tiffDir.listFiles((d, name) -> name.matches(".*\\.(tif|tiff)$")) != null
                ? tiffDir.listFiles((d, name) -> name.matches(".*\\.(tif|tiff)$"))
                : new File[0];
    }

    public record StoreBuildingMatch(Store store, Building building, double distanceM) {}
}
