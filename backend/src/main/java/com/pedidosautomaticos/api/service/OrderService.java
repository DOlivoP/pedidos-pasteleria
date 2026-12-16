package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.order.CreateOrderRequest;
import com.pedidosautomaticos.api.dto.order.OrderFields;
import com.pedidosautomaticos.api.dto.order.OrderLineInput;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.PaymentRequest;
import com.pedidosautomaticos.api.dto.order.StatusChangeRequest;
import com.pedidosautomaticos.api.dto.order.UnpaidOrdersResponse;
import com.pedidosautomaticos.api.dto.order.UpdateOrderRequest;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.mapper.OrderMapper;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.OrderLine;
import com.pedidosautomaticos.api.model.OrderRequest;
import com.pedidosautomaticos.api.model.OrderStatus;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.PhotoKind;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.CurrentUser;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.text.NumberFormat;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Las reglas de los pedidos. Cada método público corre en una transacción (@Transactional en
 * la clase): si algo falla a la mitad, la base queda como estaba antes de empezar.
 */
@Service
@Transactional
public class OrderService {

    public static final String STALE_MESSAGE = "Alguien más cambió este pedido. Recárgalo y vuelve a intentarlo.";
    private static final Duration MAX_RANGE = Duration.ofDays(731);
    private static final int MAX_PHOTOS = 10;

    private final OrderRepository orders;
    private final ShopRepository shops;
    private final UserRepository users;
    private final CurrentUserProvider currentUser;
    private final OrderMapper mapper;
    private final RequestService requests;
    private final PhotoService photos;
    private final CatalogService catalog;
    private final LinePricing pricing;

    /**
     * Inyección por constructor: Spring ve que la clase necesita estas piezas, las busca
     * entre sus beans y las pasa al crearla. Con un solo constructor no hace falta @Autowired.
     */
    public OrderService(
            OrderRepository orders,
            ShopRepository shops,
            UserRepository users,
            CurrentUserProvider currentUser,
            OrderMapper mapper,
            RequestService requests,
            PhotoService photos,
            CatalogService catalog,
            LinePricing pricing) {
        this.orders = orders;
        this.shops = shops;
        this.users = users;
        this.currentUser = currentUser;
        this.mapper = mapper;
        this.requests = requests;
        this.photos = photos;
        this.catalog = catalog;
        this.pricing = pricing;
    }

    /** readOnly: Hibernate no revisa si hubo cambios al terminar, y PostgreSQL puede optimizar la lectura. */
    @Transactional(readOnly = true)
    public List<OrderResponse> findBetween(Instant from, Instant to) {
        if (!from.isBefore(to)) {
            throw new InvalidRequestException("La fecha inicial debe ser antes que la final.");
        }
        if (Duration.between(from, to).compareTo(MAX_RANGE) > 0) {
            throw new InvalidRequestException("Pide como máximo dos años de pedidos a la vez.");
        }
        return orders.findDeliveriesBetween(currentUser.get().shopId(), from, to).stream()
                .map(mapper::toResponse)
                .toList();
    }

    /** Los pedidos de un cliente, buscado por nombre o teléfono. Los más recientes primero. */
    @Transactional(readOnly = true)
    public List<OrderResponse> searchByCustomer(String text, int limit) {
        String clean = text == null ? "" : text.trim();
        if (clean.length() < 2) {
            throw new InvalidRequestException("Escribe al menos dos letras o números para buscar.");
        }
        String digits = clean.replaceAll("[^0-9]", "");
        // Como la base: en minúsculas y sin acentos. NFD separa "í" en "i" más el acento, y \p{M} quita los acentos.
        String name = Normalizer.normalize(clean, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
        return orders.searchByCustomer(currentUser.get().shopId(), name, digits, PageRequest.of(0, limit)).stream()
                .map(mapper::toResponse)
                .toList();
    }

    /**
     * Lo que falta por cobrar en toda la pastelería. Lo usan la tarjeta del Resumen, la pantalla
     * Por cobrar y la herramienta pending_payments del MCP, así que los tres dan el mismo total.
     */
    @Transactional(readOnly = true)
    public UnpaidOrdersResponse findUnpaid() {
        List<Order> unpaid = orders.findUnpaid(currentUser.get().shopId());
        BigDecimal total = unpaid.stream().map(Order::remaining).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new UnpaidOrdersResponse(total, unpaid.stream().map(mapper::toResponse).toList());
    }

    @Transactional(readOnly = true)
    public OrderResponse find(UUID id) {
        return mapper.toResponse(load(id));
    }

    /**
     * Crea un pedido. Con requestId, además acepta esa solicitud del link público. Las dos cosas
     * pasan en la misma transacción: o se guardan las dos, o ninguna. No puede quedar un pedido
     * creado con su solicitud todavía "nueva" en la bandeja.
     */
    public OrderResponse create(CreateOrderRequest request) {
        BigDecimal deposit = request.deposit() == null ? BigDecimal.ZERO : request.deposit();
        if (deposit.compareTo(request.totalPrice()) > 0) {
            throw new InvalidRequestException(
                    "El anticipo no puede ser mayor al precio (" + money(request.totalPrice()) + ").");
        }

        CurrentUser me = currentUser.get();
        // Se revisa antes de crear nada: si la solicitud ya se revisó, responde 409.
        OrderRequest fromRequest = request.requestId() == null ? null : requests.loadForReview(request.requestId(), me.shopId());
        // getReferenceById no consulta la base: crea un proxy con el id, suficiente para la llave foránea.
        User author = users.getReferenceById(me.userId());
        Order order = new Order(
                shops.getReferenceById(me.shopId()),
                mapper.toCustomer(request.customer()),
                design(request),
                request.deliveryAt(),
                mapper.toDelivery(request.delivery()),
                request.totalPrice(),
                author);
        request.lines().stream().map(line -> pricing.line(me.shopId(), line)).forEach(order::addLine);
        if (deposit.signum() > 0) {
            order.addPayment(new Payment(deposit, Instant.now(), author));
        }
        if (fromRequest != null) {
            // save le pone su id al pedido; la solicitud necesita ese id para apuntar a él.
            copyRequestPhotos(fromRequest, order, me.shopId());
            fromRequest.accept(orders.save(order), author, Instant.now());
        }
        // El flush escribe el pedido y la solicitud. Si otra persona aceptó la misma solicitud
        // al mismo tiempo, @Version lo detecta aquí y nada de esto se guarda.
        return saveAndMap(order);
    }

    public OrderResponse update(UUID id, UpdateOrderRequest request) {
        Order order = load(id);
        // La app manda la versión que tenía cuando abrió el formulario. Si ya no es la de la
        // base, alguien guardó cambios mientras tanto y estos los borrarían.
        if (order.getVersion() != request.version()) {
            throw new ConflictException(STALE_MESSAGE);
        }
        BigDecimal paid = order.paidSoFar();
        if (request.totalPrice().compareTo(paid) < 0) {
            throw new InvalidRequestException(
                    "El precio no puede ser menor a lo que ya pagaron (" + money(paid) + ").");
        }
        order.update(
                mapper.toCustomer(request.customer()),
                design(request),
                request.deliveryAt(),
                mapper.toDelivery(request.delivery()),
                request.totalPrice(),
                lines(order, request.lines()));
        return saveAndMap(order);
    }

    public OrderResponse changeStatus(UUID id, StatusChangeRequest request) {
        Order order = load(id);
        OrderStatus status = ApiEnums.fromApi(OrderStatus.class, request.status(), "el estado");
        // Un pastel no sale de la pastelería sin pagarse completo. Así, Por cobrar nunca tiene entregados.
        BigDecimal remaining = order.remaining();
        if (status == OrderStatus.DELIVERED && remaining.signum() > 0) {
            throw new InvalidRequestException("Falta cobrar " + money(remaining) + ". Registra el pago antes de marcarlo entregado.");
        }
        order.changeStatus(status);
        return saveAndMap(order);
    }

    public OrderResponse addPayment(UUID id, PaymentRequest request) {
        Order order = load(id);
        // Un pago de más casi siempre es un error de dedo.
        BigDecimal remaining = order.remaining();
        if (request.amount().compareTo(remaining) > 0) {
            throw new InvalidRequestException("Es más de lo que falta (" + money(remaining) + ").");
        }
        order.addPayment(new Payment(request.amount(), Instant.now(), users.getReferenceById(currentUser.get().userId())));
        return saveAndMap(order);
    }

    /** Sube una foto al pedido: de referencia o del pastel terminado. */
    public OrderResponse addPhoto(UUID id, byte[] content, String kind) {
        Order order = load(id);
        PhotoKind photoKind = ApiEnums.fromApi(PhotoKind.class, kind, "el tipo de foto");
        if (order.getPhotos().size() >= MAX_PHOTOS) {
            throw new InvalidRequestException("El pedido ya tiene " + MAX_PHOTOS + " fotos. Quita una para agregar otra.");
        }
        order.addPhoto(photos.storeAttached(order.getShop().getId(), content).getId(), photoKind);
        return saveAndMap(order);
    }

    /** Quita la foto del pedido y la borra. */
    public OrderResponse removePhoto(UUID id, UUID photoId) {
        Order order = load(id);
        if (!order.removePhoto(photoId)) {
            throw new NotFoundException("Esta foto no es de este pedido.");
        }
        photos.discard(photoId);
        return saveAndMap(order);
    }

    /**
     * El pedido se queda con copias de la foto del cliente y de la foto del modelo. Si después se
     * borra el modelo, el pedido no pierde su foto. Si alguna ya no existe, se crea sin ella.
     */
    private void copyRequestPhotos(OrderRequest request, Order order, UUID shopId) {
        if (request.getReferencePhotoId() != null) {
            photos.copyAttached(request.getReferencePhotoId(), shopId).ifPresent(copy -> order.addPhoto(copy, PhotoKind.REFERENCE));
        }
        if (request.getModelId() != null) {
            catalog.photoOf(request.getModelId(), shopId)
                    .flatMap(photo -> photos.copyAttached(photo, shopId))
                    .ifPresent(copy -> order.addPhoto(copy, PhotoKind.REFERENCE));
        }
    }

    /**
     * Los renglones del pedido editado. Uno con keepLineId se queda como estaba, con el nombre y
     * los precios de cuando se hizo el pedido. Los demás se arman con los datos actuales del
     * producto. Así, editar la fecha de un pedido viejo no le cambia los precios.
     */
    private List<OrderLine> lines(Order order, List<OrderLineInput> inputs) {
        Set<UUID> kept = new HashSet<>();
        List<OrderLine> lines = new ArrayList<>();
        for (OrderLineInput input : inputs) {
            boolean keep = input.keepLineId() != null;
            if (keep == (input.productId() != null)) {
                throw new InvalidRequestException("Cada renglón trae un producto o el id de un renglón que no cambió, no los dos.");
            }
            if (keep) {
                if (!kept.add(input.keepLineId())) {
                    throw new InvalidRequestException("Un renglón viene repetido.");
                }
                lines.add(order.findLine(input.keepLineId())
                        .orElseThrow(() -> new InvalidRequestException("Uno de los renglones ya no es de este pedido. Recárgalo y vuelve a intentarlo.")));
            } else {
                if (input.quantity() == null) {
                    throw new InvalidRequestException("Falta la cantidad de un renglón.");
                }
                lines.add(pricing.line(order.getShop().getId(), input.toLineInput()));
            }
        }
        return lines;
    }

    /** Busca el pedido solo dentro de la pastelería de quien pregunta. */
    private Order load(UUID id) {
        return orders.findByIdAndShopId(id, currentUser.get().shopId())
                .orElseThrow(() -> new NotFoundException("No encontramos ese pedido."));
    }

    /**
     * saveAndFlush escribe en la base ahora y no al final de la transacción. Así Hibernate ya
     * subió la versión y la respuesta lleva la nueva, que la app mandará en su siguiente cambio.
     */
    private OrderResponse saveAndMap(Order order) {
        return mapper.toResponse(orders.saveAndFlush(order));
    }

    private static String design(OrderFields fields) {
        return fields.design() == null ? "" : fields.design().trim();
    }

    private static String money(BigDecimal amount) {
        return NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX")).format(amount);
    }
}
