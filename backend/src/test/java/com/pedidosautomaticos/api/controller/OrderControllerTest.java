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

import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CustomerDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.TierDto;
import com.pedidosautomaticos.api.dto.order.UserSummary;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.config.SecurityConfig;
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
              "items": [{"kind": "cake", "people": 20, "shape": "round",
                         "tiers": [{"flavor": "Vainilla", "filling": "Fresa"}]}],
              "extras": ["Velas"],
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
                List.of(new CakeDto(20, "round", List.of(new TierDto("Vainilla", "Fresa")))),
                List.of("Velas"),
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
                // Los productos y la entrega salen con su campo "kind" y "method", como en TypeScript.
                .andExpect(jsonPath("$.items[0].kind").value("cake"))
                .andExpect(jsonPath("$.delivery.method").value("delivery"))
                .andExpect(jsonPath("$.deliveryAt").value("2026-12-20T18:00:00Z"));
    }

    @Test
    void rechazaUnPedidoSinNombreNiProductos() throws Exception {
        String invalid = VALID_ORDER
                .replace("\"name\": \"Lucía Prueba\"", "\"name\": \" \"")
                .replaceAll("(?s)\"items\": \\[.*?\\]}\\],", "\"items\": [],");

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Datos no válidos"))
                .andExpect(jsonPath("$.errors['customer.name']").value("Falta el nombre del cliente."))
                .andExpect(jsonPath("$.errors.items").value("El pedido necesita al menos un producto."));
        // Con datos inválidos el controlador ni siquiera llama al servicio.
        verifyNoInteractions(orderService);
    }

    @Test
    void aceptaTelefonoSaborYRellenoVacios() throws Exception {
        given(orderService.create(any())).willReturn(sampleResponse(UUID.randomUUID()));
        // El formulario de la app deja estos campos vacíos y manda "".
        String noFilling = VALID_ORDER
                .replace("\"filling\": \"Fresa\"", "\"filling\": \"\"")
                .replace("\"flavor\": \"Vainilla\"", "\"flavor\": \"\"")
                .replace("\"phone\": \"55 1122 3344\"", "\"phone\": \"\"");

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(noFilling))
                .andExpect(status().isCreated());
    }

    @Test
    void rechazaUnTipoDeProductoQueNoExiste() throws Exception {
        String invalid = VALID_ORDER.replace("\"kind\": \"cake\"", "\"kind\": \"pizza\"");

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
