package com.pedidosautomaticos.api;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Un PostgreSQL de verdad para las pruebas, en un contenedor de Docker que se crea al
 * empezar y se tira al terminar. @ServiceConnection le pasa a Spring la URL, el usuario
 * y la contraseña del contenedor, en lugar de los de application.properties.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        // La misma versión que docker-compose.yml, para probar contra lo que se usa.
        return new PostgreSQLContainer("postgres:18-alpine");
    }
}
