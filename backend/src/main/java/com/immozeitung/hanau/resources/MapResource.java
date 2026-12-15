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
        } catch (Exception e) {
            System.err.println("[!] HanauDataBean load failed: " + e.getMessage());
            return Response.ok(Map.of("type", "FeatureCollection", "features", Collections.emptyList())).build();
        }

        // === Buildings als Polygone (Footprint bereits WGS84 aus CityGML-Cache) ===
        for (Building bld : buildings) {
            List<Building.Point> footprint = bld.getFootprint();
            if (footprint == null || footprint.isEmpty()) continue;

            // Building-Footprint als GeoJSON [lon, lat] (Point.x=lon, Point.y=lat)
            List<List<Double>> ring = new ArrayList<>();
            for (Building.Point pt : footprint) {
                ring.add(List.of(pt.x(), pt.y())); // footprint Point(x≈lon, y≈lat) → GeoJSON [lon, lat]
            }
            if (ring.isEmpty()) continue;
            ring.add(ring.get(0)); // close ring

            Map<String, Object> props = new LinkedHashMap<>();
            props.put("id", bld.getId());
            props.put("type", "building");
            props.put("fillColor", "rgba(148,163,184,0.15)");
            props.put("strokeColor", "#94a3b8");
            props.put("strokeWidth", 1);
            props.put("height_lo_d2", bld.getLoft2HeightM());
            props.put("roof_type", bld.getRoofType());
            props.put("area_m2", Math.round(bld.getFootprintAreaM2() * 100) / 100.0);

            Map<String, Object> geo = new LinkedHashMap<>();
            geo.put("type", "Polygon");
            geo.put("coordinates", Collections.singletonList(ring));

            features.add(Map.of(
                "type", "Feature",
                "geometry", geo,
                "properties", props));
        }

        // === Store footprint Polygone (actual building footprint shape) ===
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

            // Nutze das matched Gebaude als Polygon-Shape (Footprint bereits WGS84 [lon,lat])
            @SuppressWarnings("unchecked")
            Map<String, Object> buildingMap = (Map<String, Object>) result.get("building");
            if (buildingMap != null) {
                Object footprintObj = buildingMap.get("footprint");
                if (footprintObj instanceof List<?> footprintList && !footprintList.isEmpty()) {
                    List<List<Double>> ring = new ArrayList<>();
                    for (Object pt : footprintList) {
                        if (pt instanceof List<?> coords && coords.size() >= 2) {
                            // Footprint-Koordinaten: ggf. BigDecimal → double casten (Jackson serialisiert Zahlen als BigDecimal)
                            Object x0 = coords.get(0);
                            System.out.println("x0: " + x0);
                            Object y1 = coords.get(1);
                            double xVal, yVal;
                            if (x0 instanceof Number n) xVal = n.doubleValue(); else xVal = Double.parseDouble(x0.toString());
                            if (y1 instanceof Number n) yVal = n.doubleValue(); else yVal = Double.parseDouble(y1.toString());
                            ring.add(List.of(xVal, yVal)); // footprint from buildingToJson already GeoJSON [lon, lat]
                        }
                    }
                    if (!ring.isEmpty()) {
                        ring.add(ring.get(0)); // close ring

                        Map<String, Object> props = new LinkedHashMap<>();
                        props.put("id", storeMap.get("id"));
                        props.put("name", storeMap.get("name"));
                        props.put("brand", storeMap.getOrDefault("brand", ""));
                        props.put("category", shopType);
                        props.put("type", "store_footprint");
                        props.put("fillColor", color);
                        props.put("strokeColor", color);
                        props.put("fillOpacity", 0.35);
                        props.put("strokeWidth", 2.5);
                        props.put("sales_area_m2", Math.round(salesAreaM2 * 100) / 100.0);
                        props.put("revenue_most_likely", Math.round(revenueMostLikely));

                        Map<String, Object> geo = new LinkedHashMap<>();
                        geo.put("type", "Polygon");
                        geo.put("coordinates", Collections.singletonList(ring));

                        features.add(Map.of(
                            "type", "Feature",
                            "geometry", geo,
                            "properties", props));
                        continue;
                    }
                }
            }

            // Fallback: Kreis mit korrekter Flaeche als Polygon (32 Segmente)
            double radiusMeters = Math.sqrt(salesAreaM2 / Math.PI);
            List<List<Double>> ring = new ArrayList<>();
            for (int i = 0; i < 32; i++) {
                double angle = (2 * Math.PI * i) / 32;
                double dLat = radiusMeters * Math.cos(angle) / 111320;
                double dLon = radiusMeters * Math.sin(angle) / (111320 * Math.cos(Math.toRadians(lat)));
                ring.add(List.of(lon + dLon, lat + dLat)); // GeoJSON [lon, lat]
            }
            ring.add(ring.get(0));

            Map<String, Object> props = new LinkedHashMap<>();
            props.put("id", storeMap.get("id"));
            props.put("name", storeMap.get("name"));
            props.put("brand", storeMap.getOrDefault("brand", ""));
            props.put("category", shopType);
            props.put("type", "store_footprint");
            props.put("fillColor", color);
            props.put("strokeColor", color);
            props.put("fillOpacity", 0.35);
            props.put("strokeWidth", 2.5);
            props.put("sales_area_m2", Math.round(salesAreaM2 * 100) / 100.0);
            props.put("revenue_most_likely", Math.round(revenueMostLikely));

            Map<String, Object> geo = new LinkedHashMap<>();
            geo.put("type", "Polygon");
            geo.put("coordinates", Collections.singletonList(ring));

            features.add(Map.of(
                "type", "Feature",
                "geometry", geo,
                "properties", props));
        }

        System.out.println("[MapResource] Total GeoJSON features: " + features.size());
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("type", "FeatureCollection");
        resp.put("features", features);
        return Response.ok(resp).build();
    }
}
