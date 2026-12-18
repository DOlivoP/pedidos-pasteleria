package com.pasteleria.pedidos.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.AdditionalAnswers.returnsFirstArg;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.pasteleria.pedidos.dto.order.CreateOrderRequest;
import com.pasteleria.pedidos.dto.order.CustomerDto;
import com.pasteleria.pedidos.dto.order.LineInput;
import com.pasteleria.pedidos.dto.order.OrderLineInput;
import com.pasteleria.pedidos.dto.order.OrderResponse;
import com.pasteleria.pedidos.dto.order.PaymentRequest;
import com.pasteleria.pedidos.dto.order.PickupDto;
import com.pasteleria.pedidos.dto.order.UpdateOrderRequest;
import com.pasteleria.pedidos.exception.ConflictException;
import com.pasteleria.pedidos.exception.InvalidRequestException;
import com.pasteleria.pedidos.exception.NotFoundException;
import com.pasteleria.pedidos.mapper.OrderMapper;
import com.pasteleria.pedidos.model.Channel;
import com.pasteleria.pedidos.model.Customer;
import com.pasteleria.pedidos.model.Delivery;
import com.pasteleria.pedidos.model.Order;
import com.pasteleria.pedidos.model.OrderLine;
import com.pasteleria.pedidos.model.Payment;
import com.pasteleria.pedidos.model.Role;
import com.pasteleria.pedidos.model.Shop;
import com.pasteleria.pedidos.model.User;
import com.pasteleria.pedidos.repository.OrderRepository;
import com.pasteleria.pedidos.repository.ShopRepository;
import com.pasteleria.pedidos.repository.UserRepository;
import com.pasteleria.pedidos.security.CurrentUser;
import com.pasteleria.pedidos.security.CurrentUserProvider;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * Prueba unitaria: sin Spring y sin base de datos. Los repositorios son objetos falsos de
 * Mockito (@Mock) y la prueba decide qué responden. Así se revisan solo las reglas del
 * servicio, y la prueba tarda milisegundos.
 */
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    private static final Instant TOMORROW = Instant.now().plus(1, ChronoUnit.DAYS);

    @Mock
    private OrderRepository orders;

    @Mock
    private ShopRepository shops;

    @Mock
    private UserRepository users;

    @Mock
    private CurrentUserProvider currentUser;

    @Mock
    private RequestService requests;

    @Mock
    private PhotoService photos;

    @Mock
    private CatalogService catalog;

    @Mock
    private LinePricing pricing;

    private OrderService service;
    private final CurrentUser me = new CurrentUser(UUID.randomUUID(), UUID.randomUUID(), Role.OWNER);
    private final Shop shop = new Shop("Pastelería de prueba", "prueba", ZoneId.of("America/Mexico_City"));
    private final User ana = new User(shop, "Ana", "ana@ejemplo.com", Role.OWNER);
    private final UUID cupcakes = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        // El mapeador no tiene dependencias: se usa el de verdad.
        service = new OrderService(orders, shops, users, currentUser, new OrderMapper(), requests, photos, catalog, pricing);
        // Mockito avisa si una prueba prepara una respuesta que nunca se usa. Aquí es normal:
        // algunas reglas rechazan los datos antes de preguntar quién es el usuario.
        lenient().when(currentUser.get()).thenReturn(me);
        // LinePricing tiene sus propias pruebas; aquí arma un renglón fijo de 12 cupcakes.
        lenient().when(pricing.line(any(), any(LineInput.class)))
                .thenAnswer(call -> new OrderLine(cupcakes, "Cupcakes", 12, new BigDecimal("30"), List.of()));
    }

    private CreateOrderRequest createRequest(String price, String deposit) {
        return new CreateOrderRequest(
                new CustomerDto("Lucía Prueba", "55 1122 3344", "whatsapp"),
                List.of(new LineInput(cupcakes, 12, List.of())),
                "Sin decoración extra.",
                TOMORROW,
                new PickupDto(),
                new BigDecimal(price),
                deposit == null ? null : new BigDecimal(deposit),
                null);
    }

    private UpdateOrderRequest updateRequest(String price, long version) {
        return updateRequest(price, version, List.of(new OrderLineInput(null, cupcakes, 12, List.of())));
    }

    private UpdateOrderRequest updateRequest(String price, long version, List<OrderLineInput> lines) {
        return new UpdateOrderRequest(
                new CustomerDto("Lucía Prueba", "55 1122 3344", "whatsapp"),
                lines,
                "",
                TOMORROW,
                new PickupDto(),
                new BigDecimal(price),
                version);
    }

    /** Un pedido de 1000 pesos que ya tiene 600 pagados. */
    private Order existingOrder() {
        Order order = new Order(shop, new Customer("Lucía Prueba", "55 1122 3344", Channel.WHATSAPP),
                "", TOMORROW, Delivery.pickup(), new BigDecimal("1000"), ana);
        order.addPayment(new Payment(new BigDecimal("600"), Instant.now(), ana));
        return order;
    }

    @Test
    void creaElPedidoConElAnticipoComoPrimerPago() {
        given(users.getReferenceById(me.userId())).willReturn(ana);
        given(orders.saveAndFlush(any())).will(returnsFirstArg());

        OrderResponse created = service.create(createRequest("500", "200"));

        assertThat(created.status()).isEqualTo("pending");
        assertThat(created.lines()).singleElement()
                .satisfies(line -> assertThat(line.productName()).isEqualTo("Cupcakes"));
        assertThat(created.payments()).singleElement()
                .satisfies(payment -> assertThat(payment.amount()).isEqualByComparingTo("200"));
    }

    @Test
    void sinAnticipoNoRegistraPagos() {
        given(users.getReferenceById(me.userId())).willReturn(ana);
        given(orders.saveAndFlush(any())).will(returnsFirstArg());

        assertThat(service.create(createRequest("500", null)).payments()).isEmpty();
    }

    @Test
    void rechazaUnAnticipoMayorAlPrecio() {
        assertThatThrownBy(() -> service.create(createRequest("500", "600")))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("mayor al precio");
        verify(orders, never()).saveAndFlush(any());
    }

    @Test
    void rechazaEditarSobreUnaVersionVieja() {
        given(orders.findByIdAndShopId(any(), any())).willReturn(Optional.of(existingOrder()));

        // El pedido está en la versión 0 y la app manda la 3.
        assertThatThrownBy(() -> service.update(UUID.randomUUID(), updateRequest("1000", 3)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void rechazaUnPrecioMenorALoYaPagado() {
        given(orders.findByIdAndShopId(any(), any())).willReturn(Optional.of(existingOrder()));

        assertThatThrownBy(() -> service.update(UUID.randomUUID(), updateRequest("500", 0)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("ya pagaron");
    }

    @Test
    void rechazaUnRenglonConProductoYConRenglonGuardadoALaVez() {
        given(orders.findByIdAndShopId(any(), any())).willReturn(Optional.of(existingOrder()));
        OrderLineInput both = new OrderLineInput(UUID.randomUUID(), cupcakes, 12, List.of());

        assertThatThrownBy(() -> service.update(UUID.randomUUID(), updateRequest("1000", 0, List.of(both))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("no los dos");
    }

    @Test
    void rechazaConservarUnRenglonDeOtroPedido() {
        given(orders.findByIdAndShopId(any(), any())).willReturn(Optional.of(existingOrder()));
        OrderLineInput foreign = new OrderLineInput(UUID.randomUUID(), null, null, null);

        assertThatThrownBy(() -> service.update(UUID.randomUUID(), updateRequest("1000", 0, List.of(foreign))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("ya no es de este pedido");
    }

    @Test
    void rechazaUnPagoMayorALoQueFalta() {
        given(orders.findByIdAndShopId(any(), any())).willReturn(Optional.of(existingOrder()));

        assertThatThrownBy(() -> service.addPayment(UUID.randomUUID(), new PaymentRequest(new BigDecimal("401"))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("más de lo que falta");
    }

    @Test
    void buscaSoloEnLaPasteleriaDeQuienPregunta() {
        UUID id = UUID.randomUUID();
        given(orders.findByIdAndShopId(id, me.shopId())).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.find(id)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void rechazaUnRangoDeFechasAlReves() {
        assertThatThrownBy(() -> service.findBetween(TOMORROW, TOMORROW.minus(1, ChronoUnit.DAYS)))
                .isInstanceOf(InvalidRequestException.class);
    }
}
