package com.immozeitung.hanau;

import jakarta.enterprise.context.Dependent;
import jakarta.inject.Singleton;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.immozeitung.hanau.citygml.CityGMLProcessor;
import com.immozeitung.hanau.model.Building;
import com.immozeitung.hanau.model.SalesEstimate;
import com.immozeitung.hanau.model.Store;
import com.immozeitung.hanau.osm.StoreLoader;
import com.immozeitung.hanau.raster.RasterProcessor;

import java.io.File;
import java.util.*;

/**
 * Singleton CDI bean — lazy-loads GIS data (CityGML buildings, OSM stores).
 */
@Singleton
public class HanauDataBean {

    // Datenverzeichnis: zuerst Umgebungsvariable HANAU_DATA_PATH, sonst default
    private static final String BASE_PATH;

    static {
        String env = System.getenv("HANAU_DATA_PATH");
        if (env != null && !env.isEmpty()) {
            BASE_PATH = env.endsWith("/") ? env : env + "/";
        } else {
            BASE_PATH = "C:/data/hanau/";
        }
    }

    private static volatile HanauDataBean instance;
    private List<Store> stores;
    private List<Building> buildings;
    private boolean loaded = false;

    public static HanauDataBean getInstance() {
        if (instance == null)
            synchronized (HanauDataBean.class) {
                if (instance == null)
                    instance = new HanauDataBean();
            }
        return instance;
    }

    private HanauDataBean() {
    }

    public List<Store> getStores() {
        loadIfNecessary();
        return stores;
    }

    public List<Building> getBuildings() {
        loadIfNecessary();
        return buildings;
    }

    /** Pre-computed store results with building associations and estimates */
    public List<Map<String, Object>> getStoreResults() {
        loadIfNecessary();
        return buildStoreResults(stores, buildings);
    }

    private synchronized void loadIfNecessary() {
        if (loaded)
            return;
        load();
        loaded = true;
    }

    private void load() {
        File shopsJson = new File(BASE_PATH + "json/hanau_shops.json");
        System.out.println("[CDI] Laden von OSM Stores aus: " + shopsJson.getAbsolutePath());
        System.out.println("[CDI] Shops JSON existiert: " + shopsJson.exists());
        if (!shopsJson.exists()) {
            System.err.println("[!] BASE_PATH='" + BASE_PATH + "' — json/hanau_shops.json fehlt!");
            stores = Collections.emptyList();
            return;
        }
        StoreLoader loader = new StoreLoader();
        stores = loader.load(shopsJson);
        System.out.println("  [" + (stores.isEmpty() ? "WARNUNG" : "OK") + "] Stores gefunden: " + stores.size());

        System.out.println("[CDI] Laden von CityGML Gebaeuden aus: " + BASE_PATH + "gml/Hanau-LoD2.gml");
        File gmlFile = new File(BASE_PATH + "gml/Hanau-LoD2.gml");
        CityGMLProcessor processor = new CityGMLProcessor();
        if (processor.load(gmlFile)) {
            buildings = processor.getBuildings();
            System.out.println("  [OK] Gebaeude geladen: " + buildings.size());
        } else {
            buildings = Collections.emptyList();
            System.err.println("[!] CityGML konnte nicht geladen werden");
        }

        File[] tiffs = getTiffFiles(BASE_PATH + "tiff/");
        System.out.println("  [" + (tiffs.length > 0 ? "OK" : "INFO") + "] Raster-Kacheln: " + tiffs.length);
    }

    private List<Map<String, Object>> buildStoreResults(List<Store> stores, List<Building> buildings) {
        List<StoreBuildingMatch> matches = matchStoresToBuildings(stores, buildings);
        List<Map<String, Object>> results = new ArrayList<>();

        int count = 0;
        for (StoreBuildingMatch m : matches) {
            SalesEstimate est = new SalesEstimate();
            double floorH = 3.5;
            int floors = estimateFloors(m.building.getLoft2HeightM());

            String shopType = m.store.getShopType() != null ? m.store.getShopType() : "supermarket";
            String shopTypeLower = shopType.toLowerCase();

            // Start with CityGML UTM footprint area; fall back to type-based defaults if
            // missing
            double bArea = m.building.getFootprintAreaM2();
            if (bArea <= 0) {
                if (shopTypeLower.matches(".*(discount|discounter).*"))
                    bArea = 600;
                else if (shopTypeLower.matches(".*(grosshandel|wholesale).*"))
                    bArea = 1200;
                else if (shopTypeLower.matches(".*(deli|feinkost).*"))
                    bArea = 150;
                else
                    bArea = 800;
            }

            est.calculate(
                    m.building.getId(),
                    m.store.getName() != null ? m.store.getName() : "Unbekannt",
                    bArea, // footprint from CityGML UTM area (meters) with type-based fallback
                    floors, floorH, shopType);

            Map<String, Object> result = new LinkedHashMap<>();
            result.put("store", storeToJson(m.store));
            result.put("building", buildingToJson(m.building));
            result.put("sales_area", salesEstimateToJson(est));
            result.put("revenue", revenueEstimateToJson(est));
            results.add(result);

            // Log first 3 stores for debugging
            if (count < 3) {
                String st = m.store.getShopType() != null ? m.store.getShopType() : "null";
                System.out.println(String.format(
                        "[Bean] store=%s type=%s bldgId=%s footprintM2=%.0f floors=%d salesArea=%.0f revenue=%.0f",
                        m.store.getName(), st, m.building.getId(),
                        est.getBuildingFootprintAreaM2(), est.getEstimatedFloors(),
                        est.getSalesAreaM2(), est.getAnnualRevenueMostLikely()));
            }
        }
        return results;
    }

    private List<StoreBuildingMatch> matchStoresToBuildings(List<Store> stores, List<Building> buildings) {
        List<StoreBuildingMatch> matches = new ArrayList<>();
        for (Store store : stores) {
            double minDist = Double.MAX_VALUE;
            Building closest = null;
            for (Building bld : buildings) {
                double dx = (store.getLon() - bld.getCentroidLon()) * 111320 * Math.cos(Math.toRadians(store.getLat()));
                double dy = (store.getLat() - bld.getCentroidLat()) * 111320;
                double dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < minDist) {
                    minDist = dist;
                    closest = bld;
                }
            }
            if (closest != null)
                matches.add(new StoreBuildingMatch(store, closest, minDist));
        }
        return matches;
    }

    private int estimateFloors(Double heightM) {
        if (heightM == null || heightM <= 0)
            return 2;
        return Math.max(1, (int) Math.ceil(heightM / 3.5));
    }

    private Map<String, Object> storeToJson(Store s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("name", s.getName());
        m.put("brand", s.getBrand());
        m.put("operator", null);
        m.put("category", s.getShopType() != null ? s.getShopType() : "convenience");
        m.put("address", s.getAddress());
        m.put("lat", s.getLat());
        m.put("lon", s.getLon());
        m.put("association_confidence", "high");
        return m;
    }

    private Map<String, Object> buildingToJson(Building b) {
        if (b == null)
            return null;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getId());
        m.put("height_lo_d2", b.getLoft2HeightM());
        m.put("roof_type", b.getRoofType());
        m.put("area_m2", b.getFootprintAreaM2());
        m.put("centroid_lat", b.getCentroidLat());
        m.put("centroid_lon", b.getCentroidLon());

        // Footprint als GeoJSON [lon, lat] (Point.x=lon, Point.y=lat)
        List<Building.Point> fp = b.getFootprint();
        if (fp != null && !fp.isEmpty()) {
            List<List<Double>> coords = new ArrayList<>();
            for (Building.Point pt : fp) {
                coords.add(List.of(pt.x(), pt.y())); // footprint Point(x≈lon, y≈lat) → GeoJSON [lon, lat]
            }
            m.put("footprint", coords);
        }

        return m;
    }

    private Map<String, Object> salesEstimateToJson(SalesEstimate e) {
        double ml = e.getSalesAreaM2();
        return Map.of(
                "area_min_m2", Math.round(ml * 0.85 * 100.0) / 100.0,
                "area_most_likely_m2", ml,
                "area_max_m2", Math.round(ml * 1.15 * 100.0) / 100.0,
                "gross_floor_area_m2", e.getGrossFloorAreaM2(),
                "footprint_area_m2", e.getBuildingFootprintAreaM2(),
                "estimated_floors", e.getEstimatedFloors(),
                "retail_factor", e.getRetailFactor(),
                "retail_format", e.getRetailFormat(),
                "floor_height_used_m", e.getFloorHeightUsedM(),
                "explanation", e.getExplanation());
    }

    private Map<String, Object> revenueEstimateToJson(SalesEstimate e) {
        double salesArea = e.getSalesAreaM2(); // use actual calculated sales area
        double revenueLikely = salesArea * e.getRevenuePerSqmYear();
        return Map.of(
                "sales_area_m2", salesArea,
                "productivity_per_sqm", e.getRevenuePerSqmYear(),
                "source_operator", "",
                // min=70%, max=130% vom gleichen Basiswert
                "annual_revenue_min", Math.round(revenueLikely * 0.7),
                "annual_revenue_most_likely", Math.round(revenueLikely),
                "annual_revenue_max", Math.round(revenueLikely * 1.3),
                "explanation", "Estimated using industry benchmark: EUR "
                        + String.format("%,.0f", e.getRevenuePerSqmYear()) + "/m2/year");
    }

    private File[] getTiffFiles(String dirPath) {
        File tiffDir = new File(dirPath);
        if (!tiffDir.exists())
            return new File[0];
        return tiffDir.listFiles((d, name) -> name.matches(".*\\.(tif|tiff)$")) != null
                ? tiffDir.listFiles((d, name) -> name.matches(".*\\.(tif|tiff)$"))
                : new File[0];
    }

    public record StoreBuildingMatch(Store store, Building building, double distanceM) {
    }
}
