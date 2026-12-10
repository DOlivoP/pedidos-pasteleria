package com.pedidosautomaticos.api;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/**
 * Arranca la aplicación completa contra PostgreSQL. Si falta un bean, una migración falla
 * o una entidad no coincide con su tabla, esta prueba lo detecta.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class PedidosApplicationTests {

    @Test
    void contextLoads() {
    }
}
