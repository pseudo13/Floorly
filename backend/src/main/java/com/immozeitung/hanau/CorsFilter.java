package com.immozeitung.hanau;

import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerResponseContext;
import jakarta.ws.rs.container.ContainerResponseFilter;
import jakarta.ws.rs.ext.Provider;
import java.io.IOException;
import java.util.Set;

/** Enables CORS for Angular dev server on port 4200 */
@Provider
public class CorsFilter implements ContainerResponseFilter {

    private static final Set<String> ALLOWED_ORIGINS = Set.of(
        "http://localhost:4200",
        "http://127.0.0.1:4200"
    );

    @Override
    public void filter(ContainerRequestContext reqCtx, ContainerResponseContext resCtx) throws IOException {
        String origin = reqCtx.getHeaderString("Origin");
        if (origin != null && ALLOWED_ORIGINS.contains(origin)) {
            // Handle preflight OPTIONS request
            if ("OPTIONS".equals(reqCtx.getMethod())) {
                resCtx.getHeaders().add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
                resCtx.getHeaders().add("Access-Control-Allow-Headers", "Content-Type, Authorization");
                reqCtx.abortWith(jakarta.ws.rs.core.Response.status(jakarta.ws.rs.core.Response.Status.NO_CONTENT).build());
                return;
            }
            // Normal request: add CORS headers to response
            resCtx.getHeaders().add("Access-Control-Allow-Origin", origin);
            resCtx.getHeaders().add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
            resCtx.getHeaders().add("Access-Control-Allow-Headers", "Content-Type, Authorization");
        }
    }
}
