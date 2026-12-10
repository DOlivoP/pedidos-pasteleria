package com.pedidosautomaticos.api.config;

import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.context.annotation.Configuration;

/**
 * Le dice a Swagger que la API usa un JWT en el header Authorization. Así aparece el botón
 * "Authorize" en /swagger-ui.html: se pega el token una vez y Swagger lo manda en cada prueba.
 */
@Configuration
@SecurityScheme(name = "bearer", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
public class OpenApiConfig {
}
