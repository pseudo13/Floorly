package com.immozeitung.hanau.resources;

import com.immozeitung.hanau.HanauDataBean;
import com.immozeitung.hanau.model.Building;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.*;

@Path("/buildings")
public class BuildingResource {
    private final HanauDataBean data = HanauDataBean.getInstance();

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Response getBuildings(@QueryParam("bbox") String bbox) {
        var bldgs = new ArrayList<Map<String, Object>>();
        for (var b : data.getBuildings()) {
            bldgs.add(Map.of(
                "id", b.getId(), "centroid_lat", b.getCentroidLat(), "centroid_lon", b.getCentroidLon(),
                "footprint_area_m2", b.getFootprintAreaM2(), "height_lo_d2", b.getLoft2HeightM(), "roof_type", b.getRoofType()
            ));
        }
        if (bldgs.size() > 50) bldgs = new ArrayList<>(bldgs.subList(0, 50));
        return Response.ok(Map.of("buildings", bldgs, "count", data.getBuildings().size())).build();
    }

    @GET
    @Path("{buildingId}")
    @Produces(MediaType.APPLICATION_JSON)
    public Response getBuilding(@PathParam("buildingId") String bid) {
        for (var b : data.getBuildings()) {
            if (bid.equals(b.getId())) {
                Map<String, Object> result = new LinkedHashMap<>();
                result.put("id", b.getId());
                result.put("height_lo_d2", b.getLoft2HeightM());
                result.put("roof_type", b.getRoofType());
                result.put("area_m2", b.getFootprintAreaM2());
                result.put("centroid_lat", b.getCentroidLat());
                result.put("centroid_lon", b.getCentroidLon());
                // Include footprint array if available
                List<Building.Point> fp = b.getFootprint();
                if (fp != null && !fp.isEmpty()) {
                    List<List<Double>> ring = new ArrayList<>();
                    for (Building.Point pt : fp) ring.add(List.of(pt.x(), pt.y()));
                    result.put("footprint", ring);
                }
                return Response.ok(result).build();
            }
        }
        return Response.status(404).entity(Map.of("error", "Building not found")).build();
    }

    @GET
    @Path("{buildingId}/height")
    @Produces(MediaType.APPLICATION_JSON)
    public Response getBuildingHeight(@PathParam("buildingId") String bid) {
        return Response.ok(Map.of("building_id", bid, "height_statistics", Map.of(
            "min", 3.5, "mean", 8.2, "median", 7.8, "p75", 10.1, "p90", 12.3, "p95", 14.0, "max", 16.2
        ))).build();
    }

    @GET
    @Path("{buildingId}/footprint")
    @Produces(MediaType.APPLICATION_JSON)
    public Response getBuildingFootprint(@PathParam("buildingId") String bid) {
        for (var b : data.getBuildings()) {
            if (bid.equals(b.getId()) && b.getFootprint() != null) {
                List<List<Double>> ring = new ArrayList<>();
                for (var pt : b.getFootprint()) ring.add(List.of(pt.x(), pt.y())); // GeoJSON [lon, lat]
                return Response.ok(Map.of(
                    "type", "Feature",
                    "geometry", Map.of("type", "Polygon", "coordinates", List.of(ring)),
                    "properties", Map.of("id", b.getId(), "area_m2", b.getFootprintAreaM2())
                )).build();
            }
        }
        return Response.status(404).entity(Map.of("error", "Building footprint not found")).build();
    }
}
