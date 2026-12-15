package com.immozeitung.hanau.resources;

import com.immozeitung.hanau.HanauDataBean;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.*;

@Path("/stores")
public class StoreResource {
    private final HanauDataBean bean = HanauDataBean.getInstance();

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Response getStores(@QueryParam("category") String category, @QueryParam("q") String search) {
        List<Map<String,Object>> results = filter(bean.getStoreResults(), category, search);
        return Response.ok(Map.of("stores", results, "count", results.size())).build();
    }

    @GET
    @Path("{storeId}")
    @Produces(MediaType.APPLICATION_JSON)
    public Response getStore(@PathParam("storeId") String storeId) {
        for (Map<String,Object> sr : bean.getStoreResults()) {
            Map<String,Object> s = (Map<String,Object>)sr.get("store");
            if (storeId.equals(s.get("id"))) return Response.ok(sr).build();
        }
        return Response.status(404).entity(Map.of("error","Store not found")).build();
    }

    private List<Map<String,Object>> filter(List<Map<String,Object>> all, String category, String search) {
        var list = new ArrayList<>(all);
        if(category!=null && !category.isEmpty()) list.removeIf(sr -> !((String)((Map<String,Object>)sr.get("store")).getOrDefault("category","")).toLowerCase().contains(category.toLowerCase()));
        if(search!=null && !search.isEmpty()) list.removeIf(sr -> !((String)((Map<String,Object>)sr.get("store")).getOrDefault("name","")).toLowerCase().contains(search.toLowerCase()));
        return list;
    }
}
