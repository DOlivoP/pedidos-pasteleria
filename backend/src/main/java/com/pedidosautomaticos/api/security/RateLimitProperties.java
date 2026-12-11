package com.pedidosautomaticos.api.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cuántas veces por hora se puede usar cada endpoint público (pedidos.rate-limit en
 * application.properties).
 *
 * @param requestsPerIp solicitudes del link público desde una misma IP
 * @param requestsPerPhone solicitudes con un mismo WhatsApp, aunque cambie la IP
 * @param codesPerIp códigos para entrar o crear cuenta desde una misma IP
 * @param photosPerIp fotos de referencia que suben los clientes desde una misma IP
 */
@ConfigurationProperties(prefix = "pedidos.rate-limit")
public record RateLimitProperties(int requestsPerIp, int requestsPerPhone, int codesPerIp, int photosPerIp) {
}
