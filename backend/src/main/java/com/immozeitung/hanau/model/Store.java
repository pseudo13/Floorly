package com.immozeitung.hanau.model;

/**
 * Repraesentiert einen Supermarkt/Discounter aus OpenStreetMap.
 */
public class Store {
    private String id;
    private double lat;
    private double lon;
    private String name;
    private String brand;
    private String shopType;  // supermarket, convenience, wholesale, deli
    private String address;
    private String postcode;

    public Store() {}

    public Store(String id, double lat, double lon, String name, String brand, String shopType) {
        this.id = id;
        this.lat = lat;
        this.lon = lon;
        this.name = name;
        this.brand = brand;
        this.shopType = shopType;
    }

    // Getters & Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }

    public double getLon() { return lon; }
    public void setLon(double lon) { this.lon = lon; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }

    public String getShopType() { return shopType; }
    public void setShopType(String shopType) { this.shopType = shopType; }

    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }

    public String getPostcode() { return postcode; }
    public void setPostcode(String postcode) { this.postcode = postcode; }

    /** Umsatz/m²/Jahr Schaetzung basierend auf shopType (DE Handelsdaten ~1500-6000 EUR/m²) */
    public double getRevenuePerSqmYear() {
        return switch (shopType != null ? shopType.toLowerCase() : "supermarket") {
            case "supermarket" -> 4200;  // Rewe, Edeka, etc.
            case "discount" -> 3500;     // Aldi, Lidl, Norma
            case "convenience" -> 2800;  // Kleinere Geschaeft
            case "wholesale" -> 1800;    // Grosshandel (Metro etc.)
            case "deli" -> 3200;         // Feinkost
            default -> 3500;
        };
    }

    @Override
    public String toString() {
        return String.format("Store{name='%s', brand='%s', type=%s}", name, brand, shopType);
    }
}
