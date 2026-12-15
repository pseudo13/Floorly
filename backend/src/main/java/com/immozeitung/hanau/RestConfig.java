package com.immozeitung.hanau;

import jakarta.ws.rs.ApplicationPath;
import jakarta.ws.rs.core.Application;

/**
 * JAX-RS 3.0 Annotation-based discovery.
 * Aktiviert automatische Registrierung aller @Path-annotated Resources.
 */
@ApplicationPath("/api")
public class RestConfig extends Application {
    // Keine manuellen Registrierungen notwendig — alle Resource-Klassen werden automatisch entdeckt.
}
