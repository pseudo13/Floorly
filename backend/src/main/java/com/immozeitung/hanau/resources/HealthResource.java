package com.immozeitung.hanau.resources;

import com.immozeitung.hanau.HanauDataBean;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import java.time.Instant;
import java.util.Map;

@Path("/health")
public class HealthResource {
    private final HanauDataBean bean = HanauDataBean.getInstance();

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String,Object> health() {
        return Map.of("status","ok","timestamp",Instant.now().toString(),
            "data_loaded", bean.getStores().size()>0);
    }
}
