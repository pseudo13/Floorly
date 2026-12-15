package com.immozeitung.hanau.resources;

import com.immozeitung.hanau.HanauDataBean;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.*;

@Path("/overview")
public class OverviewResource {
    private final HanauDataBean data = HanauDataBean.getInstance();
    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Response overview() {
        var results = data.getStoreResults();
        int totalStores = results.size();
        int supermarkets = 0;
        double totalSalesArea = 0, totalRevMin = 0, totalRevLikely = 0, totalRevMax = 0;
        List<Double> productivities = new ArrayList<>();
        int verified = 0, uncertain = 0;

        for (var sr : results) {
            var s = (Map<String, Object>) sr.get("store");
            String category = ((String)s.getOrDefault("category", "")).toLowerCase();
            if ("supermarket".equals(category)) supermarkets++;

            var sa = (Map<String, Object>) sr.get("sales_area");
            var rv = (Map<String, Object>) sr.get("revenue");
            double saM2 = ((Number)sa.getOrDefault("area_most_likely_m2", 0)).doubleValue();
            totalSalesArea += saM2;
            totalRevMin += ((Number)rv.getOrDefault("annual_revenue_min", 0)).doubleValue();
            totalRevLikely += ((Number)rv.getOrDefault("annual_revenue_most_likely", 0)).doubleValue();
            totalRevMax += ((Number)rv.getOrDefault("annual_revenue_max", 0)).doubleValue();
            if (saM2 > 0) productivities.add(((Number)rv.getOrDefault("annual_revenue_most_likely",0)).doubleValue() / saM2);

            String conf = (String)s.getOrDefault("association_confidence", "");
            if ("verified".equals(conf) || "high".equals(conf)) verified++;
            else if ("uncertain".equals(conf) || "none".equals(conf)) uncertain++;
        }

        double avgProd = productivities.isEmpty() ? 0 : productivities.stream().mapToDouble(Double::doubleValue).average().orElse(0);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("total_stores", totalStores);
        resp.put("supermarkets", supermarkets);
        resp.put("discounters", totalStores - supermarkets);
        resp.put("total_sales_area_m2", Math.round(totalSalesArea));
        resp.put("total_revenue_min_eur", Math.round(totalRevMin));
        resp.put("total_revenue_most_likely_eur", Math.round(totalRevLikely));
        resp.put("total_revenue_max_eur", Math.round(totalRevMax));
        resp.put("avg_productivity_per_sqm", Math.round(avgProd));
        resp.put("verified_associations", verified);
        resp.put("uncertain_associations", uncertain);
        return Response.ok(resp).build();
    }
}
