package com.pedidosautomaticos.api.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Lo que la API necesita para mandar los códigos por correo, además de la conexión SMTP (esa la configura
 * Spring con las líneas spring.mail.* de application.properties).
 *
 * @param enabled si los códigos se mandan por correo. Con false solo se escriben en el log,
 *     que es lo que usan las pruebas.
 * @param from quién aparece como remitente, por ejemplo "Pedidos &lt;codigos@ejemplo.com&gt;".
 *     Gmail y la mayoría de los servicios solo dejan mandar desde la cuenta con la que se entra.
 */
@ConfigurationProperties(prefix = "pedidos.mail")
public record CodeMailProperties(boolean enabled, String from) {
}
