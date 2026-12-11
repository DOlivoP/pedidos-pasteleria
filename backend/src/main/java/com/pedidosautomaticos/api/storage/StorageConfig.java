package com.pedidosautomaticos.api.storage;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;

/** Arma el cliente de S3 con los datos de StorageProperties. */
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class StorageConfig {

    /**
     * destroyMethod = "close": al apagar la API, Spring cierra el cliente y sus conexiones.
     */
    @Bean(destroyMethod = "close")
    S3Client s3Client(StorageProperties properties) {
        if (isBlank(properties.accessKey()) || isBlank(properties.secretKey())) {
            throw new IllegalStateException("Faltan S3_ACCESS_KEY y S3_SECRET_KEY en el .env. Revisa .env.example.");
        }
        return S3Client.builder()
                .endpointOverride(properties.endpoint())
                .region(Region.of(properties.region()))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(properties.accessKey(), properties.secretKey())))
                // AWS arma la dirección como bucket.servidor; los servicios locales esperan
                // servidor/bucket. "Path style" usa la segunda forma.
                .forcePathStyle(true)
                // Las sumas de verificación solo cuando la operación las exige. Las que AWS agrega
                // por defecto desde 2025 no las entienden todos los servicios compatibles.
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .build();
    }

    @Bean
    PhotoStorage photoStorage(S3Client s3, StorageProperties properties) {
        S3PhotoStorage storage = new S3PhotoStorage(s3, properties.bucket());
        storage.ensureBucket();
        return storage;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
