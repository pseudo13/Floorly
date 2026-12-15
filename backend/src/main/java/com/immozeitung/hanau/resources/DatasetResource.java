package com.immozeitung.hanau.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.immozeitung.hanau.HanauDataBean;
import com.immozeitung.hanau.raster.RasterProcessor;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

import java.io.File;
import java.util.*;

@Path("/datasets")
public class DatasetResource {
    private static final String BASE_PATH = System.getenv("HANAU_DATA_PATH") != null
            ? System.getenv("HANAU_DATA_PATH") : "C:/data/hanau/";

    private final HanauDataBean bean = HanauDataBean.getInstance();

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> datasets() {
        var gmlFile = new File(BASE_PATH + "gml/Hanau-LoD2.gml");
        Map<String, Object> citygml = gmlFile.exists()
                ? Map.of("name", "CityGML (LoD2)", "exists", true, "file_size_bytes", gmlFile.length())
                : Map.of("name", "CityGML", "exists", false);

        var result = new LinkedHashMap<String, Object>();
        result.put("osm_stores", bean.getStores().size());
        result.put("citygml_buildings", bean.getBuildings().size());
        result.put("raster_heights_computed", 0);
        result.put("citygml", citygml);
        result.put("dom1_rasters", listRasterInfo(BASE_PATH + "DOM1/"));
        result.put("dgm1_rasters", listRasterInfo(BASE_PATH + "DGM1/"));
        return result;
    }

    @GET
    @Path("/inspect")
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> inspect() {
        File shopsJson = new File(BASE_PATH + "json/hanau_shops.json");
        int storeCount = 0;
        var formatBreakdown = new LinkedHashMap<String, Integer>();

        if (shopsJson.exists()) {
            try {
                ObjectMapper mapper = new ObjectMapper();
                JsonNode root = mapper.readTree(shopsJson);
                JsonNode elements = root.get("elements");
                if (elements != null) {
                    storeCount = elements.size();
                    for (int i = 0; i < elements.size(); i++) {
                        JsonNode tags = elements.get(i).get("tags");
                        if (tags != null && tags.has("shop"))
                            formatBreakdown.merge(tags.get("shop").asText(), 1, Integer::sum);
                    }
                }
            } catch (Exception e) { storeCount = -1; }
        }

        var citygmlInfo = new LinkedHashMap<String, Object>();
        File gmlFile = new File(BASE_PATH + "gml/Hanau-LoD2.gml");
        if (gmlFile.exists()) {
            try { byte[] header = new byte[64 * 1024]; var fis = new java.io.FileInputStream(gmlFile); fis.read(header); fis.close();
                citygmlInfo.put("file_size_mb", Math.round(gmlFile.length() / (1024.0 * 1024) * 10) / 10.0); }
            catch (Exception e) { citygmlInfo.put("error", e.getMessage()); }
        }

        var dom1Info = new LinkedHashMap<String, Object>();
        for (File f : listTiffFiles(BASE_PATH + "DOM1/")) { var rp = new RasterProcessor(); if(rp.load(f)) dom1Info.put(f.getName(), rp.getDataType()); }
        var dgm1Info = new LinkedHashMap<String, Object>();
        for (File f : listTiffFiles(BASE_PATH + "DGM1/")) { var rp = new RasterProcessor(); if(rp.load(f)) dgm1Info.put(f.getName(), rp.getDataType()); }

        var result = new LinkedHashMap<String, Object>();
        result.put("datasets", Map.of("citygml", citygmlInfo, "dom1", dom1Info, "dgm1", dgm1Info));
        result.put("osm_store_count", storeCount);
        result.put("store_format_breakdown", formatBreakdown);
        result.put("processed_at", java.time.Instant.now().toString());
        return result;
    }

    private List<File> listTiffFiles(String dirPath) {
        File dir = new File(dirPath);
        if (!dir.exists()) return List.of();
        File[] files = dir.listFiles((d, n) -> n.matches(".*\\.(tif|tiff)$"));
        return files != null ? List.of(files) : List.of();
    }

    private List<Map<String, Object>> listRasterInfo(String dirPath) {
        for (File f : listTiffFiles(dirPath)) { var rp = new RasterProcessor(); if(rp.load(f)) return List.of(Map.of("name",f.getName(),"width",rp.getWidth(),"height",rp.getHeight())); }
        return List.of();
    }
}
