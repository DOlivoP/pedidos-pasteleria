package com.pedidosautomaticos.api.mail;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Registra CodeMailProperties para que Spring la llene con las líneas pedidos.mail.*. */
@Configuration
@EnableConfigurationProperties(CodeMailProperties.class)
public class MailConfig {
}
