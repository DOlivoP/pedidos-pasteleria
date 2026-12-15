package com.pedidosautomaticos.api.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pedidosautomaticos.api.config.SecurityConfig;
import com.pedidosautomaticos.api.dto.order.CustomerDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderLineDto;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.UserSummary;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.security.ProblemAuthenticationEntryPoint;
import com.pedidosautomaticos.api.security.UserAuthenticationConverter;
import com.pedidosautomaticos.api.service.ConnectionKeyService;
import com.pedidosautomaticos.api.service.OrderService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Revisa la parte HTTP: que el JSON se lea y se escriba con la forma que espera la app, que
 * Bean Validation detenga los datos malos y que cada error llegue con su código y su mensaje.
 */
@WebMvcTest(OrderController.class)
// @WebMvcTest no carga las clases @Configuration propias; sin esta línea usaría la seguridad
// que Spring Boot trae por defecto, no la de la API.
@Import({SecurityConfig.class, ProblemAuthenticationEntryPoint.class})
// Todas las pruebas corren como si ya hubiera una sesión. El servicio es un mock, así que
// no importa de quién.
@WithMockUser
class OrderControllerTest {

    private static final String VALID_ORDER = """
            {
              "customer": {"name": "Lucía Prueba", "phone": "55 1122 3344", "channel": "in-person"},
              "lines": [{"productId": "6f1c2a7e-0d4b-4a8e-9c35-1b2d3e4f5a60", "quantity": 1,
                         "optionIds": ["0a9b8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d"]}],
              "design": "Flores lila",
              "deliveryAt": "2026-12-20T18:00:00Z",
              "delivery": {"method": "delivery", "address": "Calle Ejemplo 123"},
              "totalPrice": 1200,
              "deposit": 500
            }
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OrderService orderService;

    // SecurityConfig lo pide para leer el rol de la base. Aquí no se usa: @WithMockUser ya pone a
    // alguien con sesión sin pasar por un JWT.
    @MockitoBean
    private UserAuthenticationConverter userConverter;

    // También lo pide SecurityConfig, para la cadena del servidor MCP. Estas pruebas no llegan a /mcp.
    @MockitoBean
    private ConnectionKeyService connectionKeys;

    private OrderResponse sampleResponse(UUID id) {
        return new OrderResponse(
                id,
                new CustomerDto("Lucía Prueba", "55 1122 3344", "in-person"),
                List.of(new OrderLineDto(UUID.randomUUID(), UUID.randomUUID(), "Pastel redondo", 1, new BigDecimal("900"),
                        List.of(new OrderLineDto.Option(UUID.randomUUID(), "Tamaño", "20 personas", new BigDecimal("900"))))),
                "Flores lila",
                Instant.parse("2026-12-20T18:00:00Z"),
                new HomeDeliveryDto("Calle Ejemplo 123"),
                new BigDecimal("1200.00"),
                List.of(),
                List.of(),
                "pending",
                new UserSummary(UUID.randomUUID(), "Ana"),
                Instant.parse("2026-12-10T18:00:00Z"),
                0);
    }

    @Test
    void creaUnPedidoYRespondeConSuDireccion() throws Exception {
        UUID id = UUID.randomUUID();
        given(orderService.create(any())).willReturn(sampleResponse(id));

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(VALID_ORDER))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/orders/" + id))
                // Los renglones llevan su copia del producto; la entrega sale con su campo "method", como en TypeScript.
                .andExpect(jsonPath("$.lines[0].productName").value("Pastel redondo"))
                .andExpect(jsonPath("$.lines[0].options[0].group").value("Tamaño"))
                .andExpect(jsonPath("$.delivery.method").value("delivery"))
                .andExpect(jsonPath("$.deliveryAt").value("2026-12-20T18:00:00Z"));
    }

    @Test
    void rechazaUnPedidoSinNombreNiProductos() throws Exception {
        String invalid = VALID_ORDER
                .replace("\"name\": \"Lucía Prueba\"", "\"name\": \" \"")
                .replaceAll("(?s)\"lines\": \\[.*?\\]}\\],", "\"lines\": [],");

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Datos no válidos"))
                .andExpect(jsonPath("$.errors['customer.name']").value("Falta el nombre del cliente."))
                .andExpect(jsonPath("$.errors.lines").value("El pedido necesita al menos un producto."));
        // Con datos inválidos el controlador ni siquiera llama al servicio.
        verifyNoInteractions(orderService);
    }

    @Test
    void aceptaTelefonoVacioYRenglonSinOpciones() throws Exception {
        given(orderService.create(any())).willReturn(sampleResponse(UUID.randomUUID()));
        // El formulario de la app manda "" si no hay teléfono. Un producto sin grupos no lleva opciones.
        String noFilling = VALID_ORDER
                .replaceAll("(?s)\"optionIds\": \\[.*?\\]", "\"optionIds\": []")
                .replace("\"phone\": \"55 1122 3344\"", "\"phone\": \"\"");

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(noFilling))
                .andExpect(status().isCreated());
    }

    @Test
    void rechazaUnProductoQueNoEsUuid() throws Exception {
        String invalid = VALID_ORDER.replace("6f1c2a7e-0d4b-4a8e-9c35-1b2d3e4f5a60", "pastel");

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La petición trae datos con un formato que no se entiende."));
    }

    @Test
    void respondeNotFoundConMensajeEnEspanol() throws Exception {
        UUID id = UUID.randomUUID();
        given(orderService.find(id)).willThrow(new NotFoundException("No encontramos ese pedido."));

        mockMvc.perform(get("/api/orders/" + id))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No encontramos ese pedido."));
    }

    @Test
    void respondeConflictCuandoLaVersionYaCambio() throws Exception {
        UUID id = UUID.randomUUID();
        given(orderService.update(eq(id), any())).willThrow(new ConflictException(OrderService.STALE_MESSAGE));
        String update = VALID_ORDER.replace("\"deposit\": 500", "\"version\": 0");

        mockMvc.perform(put("/api/orders/" + id).contentType(MediaType.APPLICATION_JSON).content(update))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value(OrderService.STALE_MESSAGE));
    }

    @Test
    void rechazaUnIdQueNoEsUuid() throws Exception {
        mockMvc.perform(get("/api/orders/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Revisa el valor de id."));
    }

    @Test
    @WithAnonymousUser
    void sinSesionResponde401EnEspanolYNoLlegaAlServicio() throws Exception {
        mockMvc.perform(get("/api/orders/" + UUID.randomUUID()))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("WWW-Authenticate", "Bearer"))
                .andExpect(jsonPath("$.detail").value("Tu sesión terminó. Entra de nuevo."));

        verifyNoInteractions(orderService);
    }
}
