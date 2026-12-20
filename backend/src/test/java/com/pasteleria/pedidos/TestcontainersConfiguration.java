package com.pasteleria.pedidos;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistrar;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Un PostgreSQL y un SeaweedFS de verdad para las pruebas, en contenedores de Docker que se
 * crean al empezar y se tiran al terminar. @ServiceConnection le pasa a Spring la URL, el
 * usuario y la contraseña de PostgreSQL, en lugar de los de application.properties.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    private static final String S3_KEY = "llave-de-prueba";
    private static final String S3_SECRET = "secreto-de-prueba";

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        // La misma versión que docker-compose.yml, para probar contra lo que se usa.
        return new PostgreSQLContainer("postgres:18-alpine");
    }

    @Bean
    GenericContainer<?> seaweedfs() {
        return new GenericContainer<>("chrislusf/seaweedfs:4.57")
                .withCommand("mini", "-dir=/data")
                .withEnv("AWS_ACCESS_KEY_ID", S3_KEY)
                .withEnv("AWS_SECRET_ACCESS_KEY", S3_SECRET)
                .withExposedPorts(8333)
                .waitingFor(Wait.forHttp("/healthz").forPort(8333));
    }

    /**
     * SeaweedFS no tiene @ServiceConnection, así que sus datos se pasan a mano. Docker escoge un
     * puerto libre al azar; aquí se lee cuál fue, ya con el contenedor arrancado.
     */
    @Bean
    DynamicPropertyRegistrar storageProperties(GenericContainer<?> seaweedfs) {
        return registry -> {
            registry.add("pedidos.storage.endpoint", () -> "http://" + seaweedfs.getHost() + ":" + seaweedfs.getMappedPort(8333));
            registry.add("pedidos.storage.access-key", () -> S3_KEY);
            registry.add("pedidos.storage.secret-key", () -> S3_SECRET);
        };
    }

    @Bean
    DatabaseCleaner databaseCleaner(JdbcTemplate jdbc) {
        return new DatabaseCleaner(jdbc);
    }

    /**
     * Deja la base vacía antes de cada prueba. TRUNCATE ... CASCADE vacía las pastelerías y todas
     * las tablas que dependen de ellas, sin importar en qué orden se llenaron. Los códigos de entrada
     * van aparte porque se guardan por correo y no dependen de una pastelería.
     */
    public static class DatabaseCleaner {

        private final JdbcTemplate jdbc;

        DatabaseCleaner(JdbcTemplate jdbc) {
            this.jdbc = jdbc;
        }

        public void clean() {
            jdbc.execute("TRUNCATE shops, login_codes CASCADE");
        }
    }
}
