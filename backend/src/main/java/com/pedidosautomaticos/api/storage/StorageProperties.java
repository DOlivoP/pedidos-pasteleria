package com.pedidosautomaticos.api.storage;

import java.net.URI;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cómo conectarse al almacenamiento S3 (pedidos.storage en application.properties).
 *
 * @param endpoint la dirección del servicio, por ejemplo http://localhost:8333 para SeaweedFS
 * @param region la región. SeaweedFS no la usa, pero el SDK de AWS la pide para firmar
 * @param bucket el "cajón" donde se guardan las fotos
 * @param accessKey la llave de acceso, que vive en el .env
 * @param secretKey el secreto de esa llave, también en el .env
 */
@ConfigurationProperties(prefix = "pedidos.storage")
public record StorageProperties(URI endpoint, String region, String bucket, String accessKey, String secretKey) {
}
