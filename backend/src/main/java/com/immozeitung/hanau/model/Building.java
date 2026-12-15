package com.immozeitung.hanau.model;

import java.util.List;

/**
 * Repräsentiert ein Gebäude aus CityGML mit Grundriss, Hoehe und Dachtyp.
 */
public class Building {
    private String id;
    private double centroidLat;
    private double centroidLon;
    private List<Point> footprint;  // Polygon-Koordinaten
    private double footprintAreaM2;
    private Double loft2HeightM;
    private String roofType;

    public static record Point(double x, double y) {}

    public Building() {}

    public Building(String id, double centroidLat, double centroidLon,
                   List<Point> footprint, double footprintAreaM2) {
        this.id = id;
        this.centroidLat = centroidLat;
        this.centroidLon = centroidLon;
        this.footprint = footprint;
        this.footprintAreaM2 = footprintAreaM2;
    }

    // Getters & Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public double getCentroidLat() { return centroidLat; }
    public void setCentroidLat(double centroidLat) { this.centroidLat = centroidLat; }

    public double getCentroidLon() { return centroidLon; }
    public void setCentroidLon(double centroidLon) { this.centroidLon = centroidLon; }

    public List<Point> getFootprint() { return footprint; }
    public void setFootprint(List<Point> footprint) { this.footprint = footprint; }

    public double getFootprintAreaM2() { return footprintAreaM2; }
    public void setFootprintAreaM2(double footprintAreaM2) { this.footprintAreaM2 = footprintAreaM2; }

    public Double getLoft2HeightM() { return loft2HeightM; }
    public void setLoft2HeightM(Double loft2HeightM) { this.loft2HeightM = loft2HeightM; }

    public String getRoofType() { return roofType; }
    public void setRoofType(String roofType) { this.roofType = roofType; }

    @Override
    public String toString() {
        return String.format("Building{id='%s', area=%.0fm², height=%sm}",
            id, footprintAreaM2, loft2HeightM);
    }
}
