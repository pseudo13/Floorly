package com.immozeitung.hanau.citygml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.immozeitung.hanau.model.Building;

import java.io.*;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/**
 * Extrahiert Gebaeude aus CityGML (LoD2).
 * Liest chunkweise (kein OOM bei grossen Dateien).
 * Suche: <bldg:Building> → <bldg:GroundSurface> → <gml:posList>.
 */
public class CityGMLProcessor {

    private final List<Building> buildings = new ArrayList<>();
    private static final String CACHE_FILE = "citygml_buildings_cache.json";

    // Min area in m² for a valid building footprint (filters out architectural fragments)
    private static final double MIN_BUILDING_AREA_M2 = 50.0;

    // EPSG:25832 (ETRS89 / UTM zone 32N) parameters
    private static final double UTM_A = 6378137.0;
    private static final double UTM_E2 = 0.00669437999013;
    private static final double UTM_FALSE_E = 500000.0;
    private static final double UTM_K0 = 0.9996;
    private static final double UTM_LON0 = Math.toRadians(9.0);

    public boolean load(File gmlFile) {
        System.out.println("  Lade CityGML: " + gmlFile.getAbsolutePath());
        if (!gmlFile.exists()) { System.err.println("[!] GML fehlt"); return false; }

        File cacheDir = gmlFile.getParentFile();
        File jsonCache = new File(cacheDir, CACHE_FILE);

        // Cache laden falls vorhanden und aktueller
        if (jsonCache.exists() && jsonCache.length() > 10) {
            return loadFromCache(jsonCache);
        }

        System.out.println("  Extrahiere Gebaeude chunkweise...");
        extractChunked(gmlFile);

        // Filtere: nur Buildings mit vernuenftiger Grundrissflaeche
        buildings.removeIf(b -> b.getFootprintAreaM2() < MIN_BUILDING_AREA_M2);

        if (buildings.isEmpty()) {
            System.err.println("[!] Keine Gebaeude gefunden");
        } else {
            // Cache schreiben
            try {
                ObjectMapper mapper = new ObjectMapper();
                com.fasterxml.jackson.databind.node.ArrayNode arr = mapper.createArrayNode();
                for (Building b : buildings) {
                    JsonNode node = mapper.createObjectNode()
                        .put("id", b.getId())
                        .put("centroid_lon", b.getCentroidLon())
                        .put("centroid_lat", b.getCentroidLat())
                        .put("area_m2", Math.round(b.getFootprintAreaM2()))
                        .put("height_m", b.getLoft2HeightM() != null ? b.getLoft2HeightM() : 3.5)
                        .put("roof_type", b.getRoofType());

                    if (b.getFootprint() != null && !b.getFootprint().isEmpty()) {
                        com.fasterxml.jackson.databind.node.ArrayNode fp = mapper.createArrayNode();
                        for (Building.Point p : b.getFootprint()) {
                            fp.add(mapper.createArrayNode().add(p.x()).add(p.y()));
                        }
                        ((com.fasterxml.jackson.databind.node.ObjectNode) node).set("footprint_wgs84", fp);
                    }
                    arr.add(node);
                }
                Files.writeString(jsonCache.toPath(), mapper.writerWithDefaultPrettyPrinter().writeValueAsString(arr));
                System.out.println("  [OK] Gebaeude extrahiert: " + buildings.size());
            } catch (Exception e) {
                System.err.println("[!] Cache write failed: " + e.getMessage());
            }
        }

        return !buildings.isEmpty();
    }

    private void extractChunked(File gmlFile) {
        try (BufferedReader reader = new BufferedReader(new FileReader(gmlFile), 1 << 20)) {
            StringBuilder buf = new StringBuilder(5_000_000);
            int ch;
            while ((ch = reader.read()) != -1) {
                buf.append((char) ch);
                if (buf.length() > 5_000_000) {
                    extractFromBuffer(buf);
                    // Halte letztes Ende um Buffer-Grenzen zu schonen
                    int lastBldg = buf.lastIndexOf("</bldg:Building>");
                    if (lastBldg > -50000) {
                        buf.delete(0, lastBldg + "</bldg:Building>".length());
                    } else {
                        buf.setLength(0);
                    }
                }
            }
            if (buf.length() > 0) extractFromBuffer(buf);
        } catch (Exception e) {
            System.err.println("[!] Chunk-Parse Fehler: " + e.getMessage());
        }
    }

    private void extractFromBuffer(StringBuilder buf) {
        String block = buf.toString();
        int idx = 0;
        while ((idx = block.indexOf("<bldg:Building gml:id=", idx)) >= 0) {
            int endBldg = block.indexOf("</bldg:Building>", idx);
            if (endBldg < 0) break;

            String bBlock = block.substring(idx, endBldg + "</bldg:Building>".length());
            idx += 1;

            String id = getId(bBlock);
            if (id == null || id.isEmpty()) continue;

            // GroundSurface-Polygon extrahieren
            List<double[]> footprintUTM = findGroundFootprint(bBlock);
            if (footprintUTM.size() < 3) continue;

            // UTM → WGS84 + Centroid
            List<Building.Point> footprintWGS84 = new ArrayList<>();
            double sumX = 0, sumY = 0;
            for (double[] pt : footprintUTM) {
                double[] wgs = utmToWgs84(pt[0], pt[1]);
                if (wgs != null) {
                    footprintWGS84.add(new Building.Point(wgs[0], wgs[1]));
                    sumX += pt[0];
                    sumY += pt[1];
                }
            }
            if (footprintWGS84.isEmpty()) continue;

            double centerX = sumX / footprintUTM.size();
            double centerY = sumY / footprintUTM.size();
            double[] centroidWgs = utmToWgs84(centerX, centerY);
            if (centroidWgs == null) continue;

            double areaM2 = calcArea(footprintUTM);
            double heightM = extractHeight(bBlock);
            String roofType = getRoofType(bBlock);

            Building building = new Building(id, centroidWgs[1], centroidWgs[0], footprintWGS84, areaM2);
            building.setLoft2HeightM(heightM);
            building.setRoofType(roofType);
            buildings.add(building);
        }
    }

    private String getId(String block) {
        int start = block.indexOf("gml:id=\"");
        if (start < 0) return null;
        start += 8;
        int end = block.indexOf("\"", start);
        return (end > start) ? block.substring(start, end) : null;
    }

    private List<double[]> findGroundFootprint(String bldg) {
        int idx = 0;
        while ((idx = bldg.indexOf("<bldg:GroundSurface", idx)) >= 0) {
            int endGS = bldg.indexOf("</bldg:GroundSurface>", idx);
            if (endGS < 0) break;

            String gsBlock = bldg.substring(idx, endGS + "</bldg:GroundSurface>".length());

            // posList im GroundSurface suchen
            int pi = 0;
            while ((pi = gsBlock.indexOf("<gml:posList", pi)) >= 0) {
                int pe = gsBlock.indexOf("</gml:posList>", pi);
                if (pe < 0) break;

                int cs = gsBlock.indexOf(">", pi);
                if (cs < 0) break;

                String content = gsBlock.substring(cs + 1, pe).trim();
                String[] parts = content.split("\\s+");

                // srsDimension aus dem Tag lesen
                int dim = 3;
                String tagBefore = gsBlock.substring(pi, cs);
                for (String word : tagBefore.split(">")[0].split(" ")) {
                    if (word.startsWith("srsDimension")) {
                        dim = Integer.parseInt(word.replaceAll("[^0-9]", ""));
                    }
                }

                // Koordinaten extrahieren
                List<double[]> points = new ArrayList<>();
                for (int i = 0; i + dim - 1 < parts.length; i += dim) {
                    try {
                        double x = Double.parseDouble(parts[i]);
                        double y = Double.parseDouble(parts[i + 1]);
                        points.add(new double[]{x, y});
                    } catch (NumberFormatException ignored) {}
                }

                if (!points.isEmpty()) return points;
                pi = pe + "</gml:posList>".length();
            }

            idx = endGS + "</bldg:GroundSurface>".length();
        }

        return new ArrayList<>();
    }

    private double extractHeight(String bldg) {
        double maxZ = Double.MIN_VALUE;
        double minZ = Double.MAX_VALUE;

        int idx = 0;
        while ((idx = bldg.indexOf("<gml:posList", idx)) >= 0) {
            int pe = bldg.indexOf("</gml:posList>", idx);
            if (pe < 0) break;

            int cs = bldg.indexOf(">", idx);
            if (cs < 0) break;

            String content = bldg.substring(cs + 1, pe).trim();
            String[] parts = content.split("\\s+");

            for (int i = 0; i + 2 < parts.length; i += 3) {
                try {
                    double z = Double.parseDouble(parts[i + 2]);
                    if (z > maxZ) maxZ = z;
                    if (z < minZ) minZ = z;
                } catch (NumberFormatException ignored) {}
            }

            idx = pe + "</gml:posList>".length();
        }

        return Math.max(3.5, (maxZ > Double.MIN_VALUE && minZ < Double.MAX_VALUE) ? maxZ - minZ : 3.5);
    }

    private String getRoofType(String bldg) {
        int s = bldg.indexOf("name=\"DACHFORM");
        if (s >= 0) {
            int cs = bldg.indexOf(">", s);
            if (cs > 0) {
                int te = bldg.indexOf("</", cs + 1);
                if (te > cs) {
                    String v = bldg.substring(cs + 1, te).trim();
                    if (!v.isEmpty() && !v.equals("Dachform") && !v.equals("DACHFORM")) return v;
                }
            }
        }

        s = bldg.indexOf("<bim:roofType>");
        if (s >= 0) {
            int cs = bldg.indexOf(">", s);
            if (cs > 0) {
                int te = bldg.indexOf("</bim:roofType>", cs + 1);
                if (te > cs) return bldg.substring(cs + 1, te).trim();
            }
        }

        return "?";
    }

    private double calcArea(List<double[]> coords) {
        int n = coords.size();
        if (n < 3) return 0;
        double sum = 0;
        for (int i = 0; i < n - 1; i++) {
            sum += coords.get(i)[0] * coords.get((i + 1) % n)[1];
            sum -= coords.get((i + 1) % n)[0] * coords.get(i)[1];
        }
        return Math.abs(sum / 2);
    }

    private double[] utmToWgs84(double easting, double northing) {
        try {
            // EPSG:25832 (ETRS89/UTM zone 32N) → WGS84
            double mu = northing / (UTM_A * (1 - UTM_E2/4 - 3*Math.pow(UTM_E2,2)/64 - 5*Math.pow(UTM_E2,3)/256));
            double rLat = mu + (3*UTM_E2/8 + 3*Math.pow(UTM_E2,2)/32 + 45*Math.pow(UTM_E2,3)/1024) * Math.sin(2*mu)
                          + (15*Math.pow(UTM_E2,2)/256 + 45*Math.pow(UTM_E2,3)/1024) * Math.sin(4*mu)
                          + 35*Math.pow(UTM_E2,3)/3072 * Math.sin(6*mu);

            double sinL = Math.sin(rLat);
            double cosL = Math.cos(rLat);
            double tanL = Math.tan(rLat);
            double N = UTM_A / Math.sqrt(1 - UTM_E2 * sinL * sinL);
            double eP2 = UTM_E2 / (1 - UTM_E2);
            double eta2 = eP2 * cosL * cosL;
            double dN = (easting - UTM_FALSE_E) / (N * UTM_K0);
            double b1 = (1 + 2*tanL*tanL + eta2) / (6*N*UTM_K0);
            double b2 = (5 + 28*Math.pow(tanL,4) + 24*Math.pow(tanL,2)) / (120*Math.pow(N,3)*UTM_K0);

            double lonR = UTM_LON0 + (dN - b1*Math.pow(dN,3) + b2*Math.pow(dN,5)) / cosL;
            return new double[]{Math.toDegrees(lonR), Math.toDegrees(rLat)};
        } catch (Exception e) {
            return null;
        }
    }

    private boolean loadFromCache(File jsonFile) {
        try {
            ObjectMapper mapper = new ObjectMapper();
            JsonNode root = mapper.readTree(jsonFile);
            if (!root.isArray() || root.isEmpty()) return false;

            buildings.clear();
            int count = 0;

            for (JsonNode node : root) {
                String id = node.get("id").asText();
                double clon = node.get("centroid_lon").asDouble();
                double clad = node.get("centroid_lat").asDouble();
                double area = node.has("area_m2") ? node.get("area_m2").asDouble() : 0;
                double height = node.has("height_m") ? node.get("height_m").asDouble() : 3.5;
                String roofType = node.has("roof_type") ? node.get("roof_type").asText() : "?";

                List<Building.Point> footprint = new ArrayList<>();
                if (node.has("footprint_wgs84")) {
                    JsonNode cn = node.get("footprint_wgs84");
                    for (int i = 0; i < cn.size(); i++) {
                        JsonNode c = cn.get(i);
                        if (c.isArray() && c.size() >= 2) {
                            footprint.add(new Building.Point(c.get(0).asDouble(), c.get(1).asDouble()));
                        }
                    }
                }

                Building b = new Building(id, clad, clon, footprint, area);
                b.setLoft2HeightM(height);
                b.setRoofType(roofType);
                buildings.add(b);
                count++;
            }

            System.out.println("  Geladen: " + count + " Gebaeude (WGS84)");
            return true;
        } catch (Exception e) {
            System.err.println("[!] Cache Lesefehler: " + e.getMessage());
            return false;
        }
    }

    public List<Building> getBuildings() { return buildings; }
}
