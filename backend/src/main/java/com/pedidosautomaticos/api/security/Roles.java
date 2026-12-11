package com.pedidosautomaticos.api.security;

/**
 * Las reglas de @PreAuthorize en un solo lugar, para no repetir el texto en cada endpoint.
 * Son expresiones de Spring (SpEL) que Spring evalúa antes de llamar al método.
 */
public final class Roles {

    /** Solo la dueña. Spring agrega el prefijo ROLE_ y lo compara con la autoridad de la persona. */
    public static final String OWNER_ONLY = "hasRole('OWNER')";

    private Roles() {
    }
}
