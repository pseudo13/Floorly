package com.immozeitung.hanau.osm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.immozeitung.hanau.model.Store;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Liest OSM Stores aus hanau_shops.json und filtert fuer Supermaerkte/Discounter.
 */
public class StoreLoader {

    /** Liest OSM JSON und filtert Geschaefte mit shop=* oder amenity=restaurant/fuel */
    public List<Store> load(File jsonFile) {
        List<Store> stores = new ArrayList<>();
        try {
            ObjectMapper mapper = new ObjectMapper();
            JsonNode root = mapper.readTree(jsonFile);

            // OSM Format: {"version": ..., "generator": ..., "osm3s": ..., "elements": [...]}
            JsonNode elements = root.get("elements");
            if (elements == null) {
                System.err.println("[!] Kein 'elements' array gefunden");
                return stores;
            }

            int totalElements = elements.size();
            System.out.println("  OSM Elemente gesamt: " + totalElements);

            int storeCount = 0;
            for (JsonNode elem : elements) {
                String type = elem.has("type") ? elem.get("type").asText() : "";
                if (!"node".equals(type)) continue;

                // tags lesen
                JsonNode tags = elem.get("tags");
                if (tags == null) continue;

                String shop = tags.has("shop") ? tags.get("shop").asText() : "";
                String amenity = tags.has("amenity") ? tags.get("amenity").asText() : "";

                // Nur Supermaerkte/Discounter/Grosshandel/Deli
                if (!matchesShopType(shop, amenity)) continue;

                // Koordinaten lesen
                double lat = elem.has("lat") ? elem.get("lat").asDouble() : 0;
                double lon = elem.has("lon") ? elem.get("lon").asDouble() : 0;

                String id = elem.has("id") ? elem.get("id").asText() : "unknown";
                String name = tags.has("name") ? tags.get("name").asText() : "";
                String brand = tags.has("brand") ? tags.get("brand").asText() :
                              (tags.has("operator") ? tags.get("operator").asText() : "");

                // shopType normalisieren
                String normalizedShopType = normalizeShopType(shop, amenity);

                Store s = new Store(id, lat, lon, name, brand, normalizedShopType);
                // Adresse aus OSM-Tags kombinieren (addr:street + addr:housenumber)
                if (tags.has("addr:street") && tags.has("addr:housenumber")) {
                    String street = tags.get("addr:street").asText();
                    String houseno = tags.get("addr:housenumber").asText();
                    s.setAddress(street + " " + houseno);
                } else if (tags.has("addr:full")) {
                    s.setAddress(tags.get("addr:full").asText());
                }

                stores.add(s);
                storeCount++;
            }

            System.out.println("  Supermaerkte/Discounter gefunden: " + storeCount);

        } catch (Exception e) {
            System.err.println("[!] JSON Lesefehler: " + e.getMessage());
            e.printStackTrace();
        }
        return stores;
    }

    private boolean matchesShopType(String shop, String amenity) {
        // shop=* values die wir brauchen
        if ("supermarket".equals(shop)) return true;
        if ("convenience".equals(shop)) return true;
        if ("wholesale".equals(shop)) return true;
        if ("deli".equals(shop)) return true;

        // amenity=* die wir brauchen (manche Maerkte haben amenity statt shop)
        if ("restaurant".equals(amenity)) return false; // nur wenn auch shop=da ist
        if ("fuel".equals(amenity)) {
            // Tankstellen mit Supermarkt (z.B. Shell mit Rewe)
            return shop.equals("supermarket") || shop.equals("convenience");
        }

        return false;
    }

    private String normalizeShopType(String shop, String amenity) {
        if ("supermarket".equals(shop)) return "supermarket";
        if ("discount".equals(shop)) return "discount";
        if ("wholesale".equals(shop)) return "wholesale";
        if ("deli".equals(shop)) return "deli";
        if ("convenience".equals(shop)) return "convenience";

        // Fallback: aus amenity oder name ableiten
        if (amenity != null && !amenity.isEmpty()) {
            return amenity;
        }

        return "unknown";
    }

    public static void main(String[] args) {
        File jsonFile = new File(args.length > 0 ? args[0] : "../hanau/data/json/hanau_shops.json");
        StoreLoader loader = new StoreLoader();
        List<Store> stores = loader.load(jsonFile);

        System.out.println("\n  Stores:");
        for (Store store : stores) {
            System.out.println(String.format("    %-40s %-15s type=%s revenue/m²=€%d/Jahr",
                store.getName() != null ? store.getName() : "Unnamed",
                store.getBrand(),
                store.getShopType(),
                store.getRevenuePerSqmYear()));
        }
    }
}
