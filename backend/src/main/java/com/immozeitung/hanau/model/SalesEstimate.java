package com.immozeitung.hanau.model;

/**
 * Schaetzung der Verkaufsflaeche und Umsatz fuer ein Geschaefst in einem Gebaeude.
 */
public class SalesEstimate {
    private String buildingId;
    private String storeId;

    // Grundrissflaeche des Gebaeudes (m²)
    private double buildingFootprintAreaM2;

    // Geschätzte Anzahl Geschosse fuer Verkaufsflaeche
    private int estimatedFloors;
    private double floorHeightUsedM;  // Nutzgeschoss-Hoehe in m

    // Bruttogeschossflaeche (BGF) = Grundriss * Geschosse
    private double grossFloorAreaM2;

    // Einstandshandel-Faktor (nur x% der BGF ist Verkaufsfläche)
    private double retailFactor;      // z.B. 0.65 = 65% der BGF ist Verkaufsflaeche
    private String retailFormat;      // "Supermarkt", "Discounter", etc.

    // Geschätzte Verkaufsfläche (NETTO)
    private double salesAreaM2;       // Netto-Verkaufsfläche in m²

    // Umsatz-Schätzung
    private double revenuePerSqmYear;  // EUR/m²/Jahr
    private double annualRevenueMin;   // Unterkante (70% von Schaetzung)
    private double annualRevenueMostLikely;  // Meistwahrscheinlich
    private double annualRevenueMax;   // Obergrenze (130% von Schaetzung)

    public SalesEstimate() {}

    /** Berechnung der Verkaufsfläche und Umsatz */
    public void calculate(String buildingId, String storeName, double buildingFootprintAreaM2, int estimatedFloors,
                        double floorHeightM, String storeType) {
        this.buildingId = buildingId;
        this.storeId = storeName;

        // Footprint area passed from HanauDataBean (UTM-based with type-based fallback already applied)
        this.buildingFootprintAreaM2 = buildingFootprintAreaM2;

        // Mindestens 1 Geschoss (wenn keine Höhe bekannt: Default 2)
        if (estimatedFloors <= 0 && floorHeightM > 0) {
            estimatedFloors = (int) Math.ceil(floorHeightM / 3.5);
        }
        if (estimatedFloors <= 0) {
            estimatedFloors = 2; // Default for commercial buildings
        }
        this.estimatedFloors = estimatedFloors;
        this.floorHeightUsedM = floorHeightM;

        // Bruttogeschossfläche (BGF) = Grundrissfläche * Anzahl Geschosse
        this.grossFloorAreaM2 = buildingFootprintAreaM2 * estimatedFloors;

        // Einstandshandel-Faktor: nur x% der BGF ist Verkaufsfläche
        setRetailFactor(storeType);

        // Netto-Verkaufsfläche = BGF * retail_factor
        this.salesAreaM2 = grossFloorAreaM2 * retailFactor;

        // Umsatz/m²/Jahr based on store type
        this.revenuePerSqmYear = getRevenuePerSqmYear(storeType);

        // Umsatz-Schätzung: most likely zuerst, dann min/max
        this.annualRevenueMostLikely = salesAreaM2 * revenuePerSqmYear;
        this.annualRevenueMin = annualRevenueMostLikely * 0.7;
        this.annualRevenueMax = annualRevenueMostLikely * 1.3;
    }

    private void setRetailFactor(String storeType) {
        String lower = (storeType != null) ? storeType.toLowerCase() : "supermarket";
        switch (lower) {
            case "supermarkt", "supermarket" -> {
                this.retailFactor = 0.65;
                this.retailFormat = "Supermarkt";
            }
            case "discount", "discounter" -> {
                this.retailFactor = 0.70;  // Discounter haben hoeheren Anteil
                this.retailFormat = "Discounter";
            }
            case "grosshandel", "wholesale" -> {
                this.retailFactor = 0.55;  // Grosshandel weniger Verkaufsfläche
                this.retailFormat = "Grosshandel";
            }
            case "deli", "feinkost" -> {
                this.retailFactor = 0.60;
                this.retailFormat = "Feinkost";
            }
            default -> {
                this.retailFactor = 0.65;
                this.retailFormat = "Gemischt";
            }
        }
    }

    private double getRevenuePerSqmYear(String storeType) {
        String lower = (storeType != null) ? storeType.toLowerCase() : "supermarket";
        return switch (lower) {
            case "supermarkt", "supermarket" -> 4200.0;   // Rewe, Edeka: ~4000-5000 EUR/m²/Jahr
            case "discount", "discounter" -> 3500.0;       // Aldi, Lidl, Norma: ~3000-4000
            case "grosshandel", "wholesale" -> 1800.0;     // Metro etc.: ~1500-2500
            case "deli", "feinkost" -> 3200.0;             // Feinkost: ~2500-4000
            default -> 3500.0;                              // Durchschnitt LEH
        };
    }

    public String getExplanation() {
        return String.format("Berechnung: %.0fm² Grundriss * %d Geschosse = %.0fm² BGF * %.0f%% Einstandshandel = %.0fm² Verkaufsfläche. Umsatz: €%.0f/m²/Jahr",
            buildingFootprintAreaM2, estimatedFloors, grossFloorAreaM2, retailFactor * 100, salesAreaM2, revenuePerSqmYear);
    }

    // Getters & Setters
    public String getBuildingId() { return buildingId; }
    public void setBuildingId(String buildingId) { this.buildingId = buildingId; }

    public String getStoreId() { return storeId; }
    public void setStoreId(String storeId) { this.storeId = storeId; }

    public double getBuildingFootprintAreaM2() { return buildingFootprintAreaM2; }
    public void setBuildingFootprintAreaM2(double buildingFootprintAreaM2) { this.buildingFootprintAreaM2 = buildingFootprintAreaM2; }

    public int getEstimatedFloors() { return estimatedFloors; }
    public void setEstimatedFloors(int estimatedFloors) { this.estimatedFloors = estimatedFloors; }

    public double getFloorHeightUsedM() { return floorHeightUsedM; }
    public void setFloorHeightUsedM(double floorHeightUsedM) { this.floorHeightUsedM = floorHeightUsedM; }

    public double getGrossFloorAreaM2() { return grossFloorAreaM2; }
    public void setGrossFloorAreaM2(double grossFloorAreaM2) { this.grossFloorAreaM2 = grossFloorAreaM2; }

    public double getRetailFactor() { return retailFactor; }
    public String getRetailFormat() { return retailFormat; }

    public double getSalesAreaM2() { return salesAreaM2; }
    public void setSalesAreaM2(double salesAreaM2) { this.salesAreaM2 = salesAreaM2; }

    public double getRevenuePerSqmYear() { return revenuePerSqmYear; }
    public double getAnnualRevenueMin() { return annualRevenueMin; }
    public double getAnnualRevenueMostLikely() { return annualRevenueMostLikely; }
    public double getAnnualRevenueMax() { return annualRevenueMax; }

    @Override
    public String toString() {
        return String.format("SalesEstimate{building=%s, salesArea=%.0fm², revenue=€%.0f/Jahr}",
            buildingId, salesAreaM2, annualRevenueMostLikely);
    }
}
