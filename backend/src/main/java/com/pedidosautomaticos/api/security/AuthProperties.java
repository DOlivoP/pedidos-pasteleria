package com.pedidosautomaticos.api.security;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * La configuración del inicio de sesión, leída de application.properties (las líneas que
 * empiezan con pedidos.auth). Con @ConfigurationProperties, Spring llena este record al
 * arrancar y convierte cada texto al tipo del campo: "30d" se vuelve un Duration de 30 días.
 *
 * @param jwtSecret la llave para firmar los tokens, en Base64 (viene de JWT_SECRET en .env)
 * @param tokenTtl cuánto dura un token antes de vencer
 * @param exposeCode si la respuesta incluye el código. Solo en desarrollo, para probar sin correo.
 */
@ConfigurationProperties(prefix = "pedidos.auth")
public record AuthProperties(String jwtSecret, Duration tokenTtl, boolean exposeCode) {
}
