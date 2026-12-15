package com.pedidosautomaticos.api.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pedidosautomaticos.api.TestProducts;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/**
 * El límite de peticiones con la aplicación completa. Los demás tests usan límites altísimos;
 * este baja el de solicitudes por IP a 2 (properties abajo), así que corre en su propio contexto
 * de Spring y con su propio RateLimiter, sin contadores de otras pruebas.
 */
@SpringBootTest(properties = "pedidos.rate-limit.requests-per-ip=2")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RateLimitIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private TestProducts products;

    @BeforeEach
    void resetDatabase() {
        database.clean();
        Shop shop = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", ZoneId.of("America/Mexico_City")));
        products = TestProducts.create(productRepository, shop.getId());
    }

    private String request(String phone) {
        return """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "%s"},
                  "lines": [LINES],
                  "deliveryAt": "%s",
                  "delivery": {"method": "pickup"}
                }
                """.formatted(phone, Instant.now().plus(3, ChronoUnit.DAYS));
    }

    @Test
    void alTercerEnvioDesdeLaMismaIpResponde429() throws Exception {
        // Teléfonos distintos: lo que se agota es el límite por IP.
        for (String phone : new String[] {"5511111111", "5522222222"}) {
            mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON).content(withLines(request(phone))))
                    .andExpect(status().isCreated());
        }

        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON).content(withLines(request("5533333333"))))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.detail").value("Hiciste demasiados intentos seguidos. Vuelve a intentarlo en 30 minutos."));

        // Otra IP todavía puede mandar.
        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON).content(withLines(request("5544444444")))
                        .with(r -> {
                            r.setRemoteAddr("10.0.0.99");
                            return r;
                        }))
                .andExpect(status().isCreated());
    }

    /** Pone en el JSON un renglón de 12 cupcakes de los productos de prueba. */
    private String withLines(String json) {
        return json.replace("LINES", TestProducts.line(products.cupcakes(), 12));
    }
}
