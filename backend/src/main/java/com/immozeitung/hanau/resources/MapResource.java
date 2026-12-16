package com.immozeitung.hanau.resources;

import com.immozeitung.hanau.HanauDataBean;
import com.immozeitung.hanau.model.Building;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.*;

/** MapResource: GeoJSON mit footprint Polygone fuer Leaflet-Map */
@Path("/map")
public class MapResource {
    private static final boolean SHOW_BUILDING_FOOTPRINTS = false;  // toggle to enable building footprints

    private final HanauDataBean hanauData = HanauDataBean.getInstance();

    private static final Map<String, String> CATEGORY_COLORS = new LinkedHashMap<>();
    static {
        CATEGORY_COLORS.put("supermarket",  "#10b981"); CATEGORY_COLORS.put("supermarkt",  "#10b981");
        CATEGORY_COLORS.put("discount",     "#f59e0b"); CATEGORY_COLORS.put("discounter",  "#f59e0b");
        CATEGORY_COLORS.put("wholesale",    "#3b82f6"); CATEGORY_COLORS.put("grosshandel", "#3b82f6");
        CATEGORY_COLORS.put("convenience",  "#8b5cf6"); CATEGORY_COLORS.put("deli",        "#ef4444");
    }

    @GET
    @Path("/geojson")
    @Produces(MediaType.APPLICATION_JSON)
    public Response geojson() {
        List<Map<String, Object>> features = new ArrayList<>();
        List<Building> buildings;
        List<?> storeResults;

        try {
            buildings = hanauData.getBuildings();
            storeResults = (List<?>) hanauData.getStoreResults();
            System.out.println("[MapResource] Buildings: " + buildings.size() + ", StoreResults: " + storeResults.size());
            if (buildings.isEmpty()) {
                System.err.println("[!] MapResource: KEINE Gebaeude geladen — BASE_PATH evtl. falsch?");
            }
            if (storeResults.isEmpty() && !buildings.isEmpty()) {
                System.err.println("[!] MapResource: Gebaeude da aber KEINE StoreResults — storeFilter evtl. zu streng?");
            }
        } catch (Exception e) {
            System.err.println("[!] HanauDataBean load failed: " + e.getMessage());
            e.printStackTrace();
            return Response.ok(Map.of("type", "FeatureCollection", "features", Collections.emptyList())).build();
        }

        // === Buildings als Polygone (optional) ===
        if (SHOW_BUILDING_FOOTPRINTS && buildings != null) {
            for (Building bld : buildings) {
                List<Building.Point> footprint = bld.getFootprint();
                if (footprint == null || footprint.isEmpty()) continue;

                List<List<Double>> ring = new ArrayList<>();
                for (Building.Point pt : footprint) {
                    ring.add(List.of(round(pt.x(), 6), round(pt.y(), 6)));
                }
                if (ring.isEmpty()) continue;
                ring.add(ring.get(0));

                if (ring.size() > 8) {
                    ring = simplifyDouglasPeucker(ring, 0.00001);
                }

                Map<String, Object> props = new LinkedHashMap<>();
                props.put("type", "building");
                props.put("fillOpacity", 0.15);

                Map<String, Object> geo = new LinkedHashMap<>();
                geo.put("type", "Polygon");
                geo.put("coordinates", Collections.singletonList(ring));

                features.add(Map.of(
                    "type", "Feature",
                    "geometry", geo,
                    "properties", props));
            }
        }

        // === Stores als minimales Feature mit centroid (keine Polygon-Geometrie mehr) ===
        for (Object resultObj : storeResults) {
            Map<String, Object> result = (Map<String, Object>) resultObj;

            double salesAreaM2 = 0;
            double revenueMostLikely = 0;
            Object saObj = result.get("sales_area");
            if (saObj instanceof Map sa) {
                salesAreaM2 = ((Number) sa.getOrDefault("area_most_likely_m2", 0.0)).doubleValue();
            }
            Object rvObj = result.get("revenue");
            if (rvObj instanceof Map rev) {
                revenueMostLikely = ((Number) rev.getOrDefault("annual_revenue_most_likely", 0.0)).doubleValue();
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> storeMap = (Map<String, Object>) result.get("store");
            if (storeMap == null || storeMap.get("lat") == null || storeMap.get("lon") == null) continue;

            double lat = ((Number) storeMap.get("lat")).doubleValue();
            double lon = ((Number) storeMap.get("lon")).doubleValue();
            String shopType = (String) storeMap.getOrDefault("category", "");
            String color = CATEGORY_COLORS.getOrDefault(shopType, "#64748b");

            // Minimal properties — centroid replaces footprint geometry
            Map<String, Object> props = new LinkedHashMap<>();
            props.put("type", "store_footprint");
            props.put("id", storeMap.get("id"));
            props.put("name", storeMap.get("name"));
            props.put("brand", storeMap.getOrDefault("brand", ""));
            props.put("category", shopType);
            props.put("fillColor", color);
            props.put("sales_area_m2", Math.round(salesAreaM2 * 100) / 100.0);
            props.put("revenue_most_likely", Math.round(revenueMostLikely));
            // centroid als [lon, lat] — Frontend braucht es fuer Kreis-Marker
            props.put("centroid", List.of(lon, lat));

            // Kein geometry mehr — das Frontend platziert circleMarkers ueber den centroid
            Map<String, Object> geo = new LinkedHashMap<>();
            geo.put("type", "Point");
            geo.put("coordinates", List.of(lon, lat));

            features.add(Map.of(
                "type", "Feature",
                "geometry", geo,
                "properties", props));
        }

        // Debug: show coordinate ranges
        if (!buildings.isEmpty()) {
            double bMinLat = Double.MAX_VALUE, bMaxLat = -Double.MAX_VALUE;
            double bMinLon = Double.MAX_VALUE, bMaxLon = -Double.MAX_VALUE;
            for (Building b : buildings) {
                bMinLat = Math.min(bMinLat, b.getCentroidLat());
                bMaxLat = Math.max(bMaxLat, b.getCentroidLat());
                bMinLon = Math.min(bMinLon, b.getCentroidLon());
                bMaxLon = Math.max(bMaxLon, b.getCentroidLon());
            }
            System.out.println("[MapResource] Building bounds: lon[" + String.format("%.4f", bMinLon) + "," + String.format("%.4f", bMaxLon) + "] lat[" + String.format("%.4f", bMinLat) + "," + String.format("%.4f", bMaxLat) + "]");
        }

        System.out.println("[MapResource] Total GeoJSON features: " + features.size());
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("type", "FeatureCollection");
        resp.put("features", features);
        return Response.ok(resp).build();
    }

    // --------------------------------------------------
    // Helpers
    // --------------------------------------------------

    private static double round(double value, int decimals) {
        double factor = Math.pow(10, decimals);
        return Math.round(value * factor) / factor;
    }

    /**
     * Douglas-Peucker polygon simplification.
     * Reduces point count while preserving the visual shape of the outline.
     * Tolerance is in degrees (≈ 0.0003 ≈ 33 m for Hanau-scale buildings).
     */
    private static List<List<Double>> simplifyDouglasPeucker(List<List<Double>> ring, double tolerance) {
        if (ring.size() <= 2 || tolerance <= 0) return ring;

        // Find the index of the point with maximum perpendicular distance from the chord line.
        // Skip the first and last points since they're connected (closed ring).
        int maxIdx = -1;
        double maxDist = 0;
        List<Double> start = ring.get(0);
        List<Double> end = ring.get(ring.size() - 1);

        for (int i = 1; i < ring.size() - 1; i++) {
            double d = perpendicularDistance(ring.get(i), start, end);
            if (d > maxDist) {
                maxDist = d;
                maxIdx = i;
            }
        }

        if (maxDist > tolerance && maxIdx >= 0) {
            List<List<Double>> left = simplifyDouglasPeucker(
                ring.subList(0, maxIdx + 1), tolerance);
            List<List<Double>> right = simplifyDouglasPeucker(
                ring.subList(maxIdx, ring.size()), tolerance);

            // Merge — last point of left == first point of right (maxIdx)
            List<List<Double>> merged = new ArrayList<>(left);
            merged.addAll(right.subList(1, right.size()));
            return merged;
        }

        // Keep only start and end
        return List.of(start, end);
    }

    /** Perpendicular distance from point p to line segment ab. */
    private static double perpendicularDistance(List<Double> p, List<Double> a, List<Double> b) {
        double x0 = p.get(0), y0 = p.get(1);
        double x1 = a.get(0), y1 = a.get(1);
        double x2 = b.get(0), y2 = b.get(1);

        double dx = x2 - x1;
        double dy = y2 - y1;
        double lenSq = dx * dx + dy * dy;

        if (lenSq == 0) {
            // a and b are the same point — distance from p to a.
            return Math.hypot(x0 - x1, y0 - y1);
        }

        // Project p onto line ab, clamp to [0, 1].
        double t = ((x0 - x1) * dx + (y0 - y1) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));

        double projX = x1 + t * dx;
        double projY = y1 + t * dy;

        return Math.hypot(x0 - projX, y0 - projY);
    }
}
