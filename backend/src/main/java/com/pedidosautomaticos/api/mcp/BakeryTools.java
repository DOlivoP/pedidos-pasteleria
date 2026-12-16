package com.pedidosautomaticos.api.mcp;

import com.pedidosautomaticos.api.dto.order.CreateOrderRequest;
import com.pedidosautomaticos.api.dto.order.CustomerDto;
import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.LineInput;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.PickupDto;
import com.pedidosautomaticos.api.dto.shop.ShopResponse;
import com.pedidosautomaticos.api.dto.stats.StatsResponse;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.mapper.OrderMapper;
import com.pedidosautomaticos.api.mcp.ProductInputs.LineRequest;
import com.pedidosautomaticos.api.mcp.Summaries.Catalog;
import com.pedidosautomaticos.api.mcp.Summaries.OrderSummary;
import com.pedidosautomaticos.api.mcp.Summaries.PendingPayments;
import com.pedidosautomaticos.api.mcp.Summaries.Quote;
import com.pedidosautomaticos.api.mcp.Summaries.QuoteLine;
import com.pedidosautomaticos.api.mcp.Summaries.RequestSummary;
import com.pedidosautomaticos.api.service.LinePricing;
import com.pedidosautomaticos.api.service.OrderService;
import com.pedidosautomaticos.api.service.ProductService;
import com.pedidosautomaticos.api.service.RequestService;
import com.pedidosautomaticos.api.service.ShopService;
import com.pedidosautomaticos.api.service.StatsPeriod;
import com.pedidosautomaticos.api.service.StatsService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.List;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

/**
 * Las herramientas del servidor MCP: lo que un cliente de IA, como Claude, puede hacer con los
 * pedidos de la pastelería.
 *
 * Spring AI busca los métodos con {@code @McpTool} en los beans, arma el esquema JSON de sus
 * parámetros y los publica en /mcp. Cuando el modelo llama una herramienta, Spring AI convierte
 * el JSON en los parámetros, llama al método y regresa lo que devuelve como JSON.
 *
 * Esta clase es como un controlador: no tiene reglas de negocio. Llama a los mismos servicios que
 * la app, así que valen los mismos permisos, las mismas validaciones y el mismo aislamiento entre
 * pastelerías. Quién llama lo sabe CurrentUserProvider, a partir de la llave de conexión.
 *
 * Las descripciones van en español porque son instrucciones para el modelo, que conversa en
 * español con la dueña.
 */
@Component
public class BakeryTools {

    private static final int MAX_DAYS = 62;
    private static final int PENDING_DAYS = 14;
    private static final int SEARCH_LIMIT = 20;

    private final OrderService orders;
    private final RequestService requests;
    private final ProductService products;
    private final LinePricing pricing;
    private final ShopService shop;
    private final StatsService stats;
    private final Validator validator;
    private final Clock clock;

    public BakeryTools(
            OrderService orders,
            RequestService requests,
            ProductService products,
            LinePricing pricing,
            ShopService shop,
            StatsService stats,
            Validator validator,
            Clock clock) {
        this.orders = orders;
        this.requests = requests;
        this.products = products;
        this.pricing = pricing;
        this.shop = shop;
        this.stats = stats;
        this.validator = validator;
        this.clock = clock;
    }

    @McpTool(
            name = "list_orders",
            description = """
                    Lista los pedidos con entrega entre dos fechas, incluidas las dos, del más próximo al más \
                    lejano. Para un solo día, manda solo "from". Máximo 62 días.""",
            annotations = @McpTool.McpAnnotations(title = "Pedidos por fecha", readOnlyHint = true, destructiveHint = false))
    public List<OrderSummary> listOrders(
            @McpToolParam(description = "Primer día, como AAAA-MM-DD.") String from,
            @McpToolParam(description = "Último día, como AAAA-MM-DD. Si no se manda, es el mismo que from.", required = false) String to) {
        ZoneId zone = shop.timeZone();
        LocalDate first = date(from, "from");
        LocalDate last = to == null || to.isBlank() ? first : date(to, "to");
        return between(first, last, zone).stream().map(order -> Summaries.of(order, zone)).toList();
    }

    @McpTool(
            name = "search_orders",
            description = """
                    Busca pedidos por el nombre del cliente o por parte de su teléfono. Regresa hasta 20, \
                    del más reciente al más viejo.""",
            annotations = @McpTool.McpAnnotations(title = "Buscar pedidos", readOnlyHint = true, destructiveHint = false))
    public List<OrderSummary> searchOrders(
            @McpToolParam(description = "Parte del nombre o del teléfono, al menos dos caracteres.") String text) {
        ZoneId zone = shop.timeZone();
        return orders.searchByCustomer(text, SEARCH_LIMIT).stream().map(order -> Summaries.of(order, zone)).toList();
    }

    @McpTool(
            name = "pending_payments",
            description = """
                    Los pedidos no cancelados que todavía deben dinero, con lo que falta de cada uno y el \
                    total. Sin fechas, revisa de hoy a 14 días.""",
            annotations = @McpTool.McpAnnotations(title = "Por cobrar", readOnlyHint = true, destructiveHint = false))
    public PendingPayments pendingPayments(
            @McpToolParam(description = "Primer día de entrega, como AAAA-MM-DD. Si no se manda, hoy.", required = false) String from,
            @McpToolParam(description = "Último día de entrega, como AAAA-MM-DD.", required = false) String to) {
        ZoneId zone = shop.timeZone();
        LocalDate first = from == null || from.isBlank() ? LocalDate.now(clock.withZone(zone)) : date(from, "from");
        LocalDate last = to == null || to.isBlank() ? first.plusDays(PENDING_DAYS) : date(to, "to");
        List<OrderSummary> owing = between(first, last, zone).stream()
                .map(order -> Summaries.of(order, zone))
                .filter(order -> !"cancelado".equals(order.status()) && order.remaining().signum() > 0)
                .toList();
        BigDecimal total = owing.stream().map(OrderSummary::remaining).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new PendingPayments(owing, total);
    }

    @McpTool(
            name = "pending_requests",
            description = """
                    Las solicitudes que mandaron los clientes desde el link público y nadie ha revisado. \
                    Para aceptarlas o rechazarlas, se usa la app.""",
            annotations = @McpTool.McpAnnotations(title = "Solicitudes por revisar", readOnlyHint = true, destructiveHint = false))
    public List<RequestSummary> pendingRequests() {
        ZoneId zone = shop.timeZone();
        return requests.inbox().stream()
                .filter(request -> "new".equals(request.status()))
                .map(request -> Summaries.of(request, zone))
                .toList();
    }

    @McpTool(
            name = "sales_summary",
            description = """
                    Las estadísticas de un periodo, las mismas que la pestaña Resumen de la app: pedidos y \
                    venta (por fecha de entrega, sin cancelados), dinero cobrado (por fecha del pago), los \
                    productos y clientes con más venta, los pedidos por canal y lo que anotó y cobró cada \
                    persona del equipo. Cada total trae el del periodo anterior y el cambio en porcentaje. \
                    Usa estos números tal cual en lugar de sumar pedidos. Solo la dueña puede verlas.""",
            annotations = @McpTool.McpAnnotations(title = "Resumen de ventas", readOnlyHint = true, destructiveHint = false))
    public StatsResponse salesSummary(
            @McpToolParam(description = "day, week (de lunes a domingo), month o year. Si no se manda, week.", required = false)
            String period,
            @McpToolParam(description = "Un día dentro del periodo, como AAAA-MM-DD. Si no se manda, hoy.", required = false)
            String date) {
        StatsPeriod chosen = period == null || period.isBlank() ? StatsPeriod.WEEK : ApiEnums.fromApi(StatsPeriod.class, period.trim(), "el periodo");
        return stats.summary(chosen, date == null || date.isBlank() ? null : date(date, "date"));
    }

    @McpTool(
            name = "list_products",
            description = """
                    Los productos de la pastelería con sus grupos de opciones (tamaño, sabor, relleno...) y \
                    sus precios, y lo que cuesta el envío. Úsala antes de cotizar o crear un pedido para usar \
                    los nombres exactos.""",
            annotations = @McpTool.McpAnnotations(title = "Productos", readOnlyHint = true, destructiveHint = false))
    public Catalog listProducts() {
        return new Catalog(products.list().stream().map(Summaries::of).toList(), shop.mine().deliveryFee());
    }

    @McpTool(
            name = "quote_order",
            description = """
                    Calcula el precio sugerido de un pedido con los precios de los productos, renglón por \
                    renglón, más el envío. Úsala antes de crear un pedido si el cliente no acordó otro precio. \
                    Si falta una opción obligatoria, como el tamaño, responde cuál falta.""",
            annotations = @McpTool.McpAnnotations(title = "Cotizar", readOnlyHint = true, destructiveHint = false))
    public Quote quoteOrder(
            @McpToolParam(description = "Los renglones del pedido.") List<LineRequest> lines,
            @McpToolParam(description = "true si se lleva a domicilio.", required = false) Boolean homeDelivery) {
        return quote(ProductInputs.toLines(lines, products.list()), Boolean.TRUE.equals(homeDelivery));
    }

    @McpTool(
            name = "create_order",
            description = """
                    Crea un pedido nuevo, como el formulario de la app. Antes de llamarla, confirma con la \
                    persona los datos: cliente, productos, fecha y hora, entrega y precio. Si no se manda el \
                    precio, se usa el de quote_order. La fecha debe ser futura.""",
            annotations = @McpTool.McpAnnotations(title = "Crear pedido", readOnlyHint = false, destructiveHint = false))
    public OrderSummary createOrder(
            @McpToolParam(description = "Nombre del cliente.") String customerName,
            @McpToolParam(description = "Teléfono del cliente. Texto vacío si no lo dio.", required = false) String customerPhone,
            @McpToolParam(description = "Por dónde llegó: whatsapp, facebook, in-person o link. Si no se sabe, whatsapp.", required = false)
            String channel,
            @McpToolParam(description = "Día de entrega, como AAAA-MM-DD.") String deliveryDate,
            @McpToolParam(description = "Hora de entrega en formato de 24 horas, como 16:30.") String deliveryTime,
            @McpToolParam(description = "Los renglones del pedido, con los nombres de list_products.") List<LineRequest> lines,
            @McpToolParam(description = "Cómo quieren la decoración, en palabras del cliente.", required = false) String design,
            @McpToolParam(description = "Dirección, si se lleva a domicilio. Sin dirección, pasan por él.", required = false)
            String deliveryAddress,
            @McpToolParam(description = "Precio total acordado en pesos.", required = false) BigDecimal totalPrice,
            @McpToolParam(description = "Anticipo que ya dejaron, en pesos.", required = false) BigDecimal deposit) {
        ZoneId zone = shop.timeZone();
        Instant deliveryAt = date(deliveryDate, "deliveryDate").atTime(time(deliveryTime)).atZone(zone).toInstant();
        if (!deliveryAt.isAfter(clock.instant())) {
            throw new InvalidRequestException("La entrega ya pasó. Revisa el día y la hora.");
        }
        List<LineInput> lineInputs = ProductInputs.toLines(lines, products.list());
        boolean home = deliveryAddress != null && !deliveryAddress.isBlank();
        DeliveryDto delivery = home ? new HomeDeliveryDto(deliveryAddress.trim()) : new PickupDto();

        BigDecimal price = totalPrice;
        if (price == null) {
            price = quote(lineInputs, home).total();
            if (price.signum() == 0) {
                throw new InvalidRequestException("Con estos productos el precio sale en cero. Pregunta el precio y mándalo.");
            }
        }

        CreateOrderRequest request = new CreateOrderRequest(
                new CustomerDto(customerName, customerPhone == null ? "" : customerPhone.trim(),
                        channel == null || channel.isBlank() ? "whatsapp" : channel.trim()),
                lineInputs, design, deliveryAt, delivery, price, deposit, null);
        validate(request);
        return Summaries.of(orders.create(request), zone);
    }

    private List<OrderResponse> between(LocalDate first, LocalDate last, ZoneId zone) {
        if (last.isBefore(first)) {
            throw new InvalidRequestException("La fecha final es antes que la inicial.");
        }
        if (first.plusDays(MAX_DAYS).isBefore(last)) {
            throw new InvalidRequestException("Pide como máximo " + MAX_DAYS + " días a la vez.");
        }
        // Del inicio del primer día al inicio del día siguiente al último, en la zona de la pastelería.
        return orders.findBetween(first.atStartOfDay(zone).toInstant(), last.plusDays(1).atStartOfDay(zone).toInstant());
    }

    /** Arma cada renglón como lo haría un pedido real, sin guardarlo, y suma el envío si va a domicilio. */
    private Quote quote(List<LineInput> lines, boolean homeDelivery) {
        ShopResponse mine = shop.mine();
        List<QuoteLine> quoted = lines.stream()
                .map(input -> pricing.line(mine.id(), input))
                .map(line -> new QuoteLine(Summaries.describe(OrderMapper.toDto(line)), line.getQuantity(), line.getUnitPrice(), line.subtotal()))
                .toList();
        BigDecimal delivery = homeDelivery ? mine.deliveryFee() : BigDecimal.ZERO;
        BigDecimal total = quoted.stream().map(QuoteLine::subtotal).reduce(delivery, BigDecimal::add);
        return new Quote(quoted, delivery, total);
    }

    /**
     * Sin controlador no hay {@code @Valid}: aquí se revisan a mano las mismas reglas de Bean
     * Validation que tiene POST /api/orders. Se reporta la primera, con su mensaje en español.
     */
    private void validate(CreateOrderRequest request) {
        validator.validate(request).stream()
                .min(Comparator.comparing((ConstraintViolation<CreateOrderRequest> violation) -> violation.getPropertyPath().toString()))
                .ifPresent(violation -> {
                    throw new InvalidRequestException(violation.getMessage());
                });
    }

    private static LocalDate date(String text, String field) {
        try {
            return LocalDate.parse(text == null ? "" : text.trim());
        } catch (DateTimeParseException e) {
            throw new InvalidRequestException("La fecha de " + field + " debe ir como AAAA-MM-DD, por ejemplo 2026-12-24.");
        }
    }

    private static LocalTime time(String text) {
        try {
            return LocalTime.parse(text == null ? "" : text.trim());
        } catch (DateTimeParseException e) {
            throw new InvalidRequestException("La hora debe ir en formato de 24 horas, por ejemplo 16:30.");
        }
    }
}
