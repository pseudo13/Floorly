package com.immozeitung.hanau.data;

import jakarta.persistence.*;

/** JPA Entity für Gebäude mit footprint Polygon (als WKT in SQLite) */
@Entity
@Table(name = "buildings")
public class BuildingEntity {

    @Id
    private String id;
    private Double centroidLon;
    private Double centroidLat;
    private Double areaM2;
    private String roofType;

    // Footprint-Polygon als WKT (Well-Known Text) in SQLite
    @Lob
    private String footprintWKT;

    // Transformierte WGS84 Koordinaten für Leaflet-Map (als JSON Array)
    @Lob
    private String footprintGeoJSON;

    protected BuildingEntity() {}

    public BuildingEntity(String id, Double centroidLon, Double centroidLat, Double areaM2, String roofType, String footprintWKT, String footprintGeoJSON) {
        this.id = id;
        this.centroidLon = centroidLon;
        this.centroidLat = centroidLat;
        this.areaM2 = areaM2;
        this.roofType = roofType;
        this.footprintWKT = footprintWKT;
        this.footprintGeoJSON = footprintGeoJSON;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Double getCentroidLon() { return centroidLon; }
    public void setCentroidLon(Double centroidLon) { this.centroidLon = centroidLon; }

    public Double getCentroidLat() { return centroidLat; }
    public void setCentroidLat(Double centroidLat) { this.centroidLat = centroidLat; }

    public Double getAreaM2() { return areaM2; }
    public void setAreaM2(Double areaM2) { this.areaM2 = areaM2; }

    public String getRoofType() { return roofType; }
    public void setRoofType(String roofType) { this.roofType = roofType; }

    public String getFootprintWKT() { return footprintWKT; }
    public void setFootprintWKT(String footprintWKT) { this.footprintWKT = footprintWKT; }

    public String getFootprintGeoJSON() { return footprintGeoJSON; }
    public void setFootprintGeoJSON(String footprintGeoJSON) { this.footprintGeoJSON = footprintGeoJSON; }
}
