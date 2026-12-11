package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.request.CreatedResponse;
import com.pedidosautomaticos.api.dto.request.OrderRequestResponse;
import com.pedidosautomaticos.api.dto.request.PublicRequestInput;
import com.pedidosautomaticos.api.dto.request.RequestContent;
import com.pedidosautomaticos.api.dto.shop.PublicShopResponse;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.mapper.PriceListMapper;
import com.pedidosautomaticos.api.mapper.RequestMapper;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.OrderRequest;
import com.pedidosautomaticos.api.model.RequestStatus;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.repository.OrderRequestRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.CurrentUser;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import com.pedidosautomaticos.api.security.RateLimitProperties;
import com.pedidosautomaticos.api.security.RateLimiter;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Las solicitudes del link público. Las dos primeras funciones las usa el cliente, sin sesión;
 * las demás, la pastelería. Aceptar una solicitud está en OrderService.create, porque crea el
 * pedido en la misma transacción.
 */
@Service
@Transactional
public class RequestService {

    static final String SHOP_NOT_FOUND = "No encontramos esta pastelería. Revisa el link.";
    static final String ALREADY_REVIEWED = "Esta solicitud ya se revisó.";

    private final ShopRepository shops;
    private final UserRepository users;
    private final OrderRequestRepository requests;
    private final PriceListService priceLists;
    private final CatalogService catalog;
    private final PhotoService photos;
    private final PriceListMapper priceListMapper;
    private final RequestMapper mapper;
    private final CurrentUserProvider currentUser;
    private final RateLimiter rateLimiter;
    private final RateLimiter.Limit perIp;
    private final RateLimiter.Limit perPhone;
    private final Clock clock;

    public RequestService(
            ShopRepository shops,
            UserRepository users,
            OrderRequestRepository requests,
            PriceListService priceLists,
            CatalogService catalog,
            PhotoService photos,
            PriceListMapper priceListMapper,
            RequestMapper mapper,
            CurrentUserProvider currentUser,
            RateLimiter rateLimiter,
            RateLimitProperties limits,
            Clock clock) {
        this.shops = shops;
        this.users = users;
        this.requests = requests;
        this.priceLists = priceLists;
        this.catalog = catalog;
        this.photos = photos;
        this.priceListMapper = priceListMapper;
        this.mapper = mapper;
        this.currentUser = currentUser;
        this.rateLimiter = rateLimiter;
        this.perIp = new RateLimiter.Limit("solicitudes-ip", limits.requestsPerIp());
        this.perPhone = new RateLimiter.Limit("solicitudes-telefono", limits.requestsPerPhone());
        this.clock = clock;
    }

    /** Lo que ve el cliente al abrir el link: el nombre de la pastelería, sus precios y sus modelos visibles. */
    @Transactional(readOnly = true)
    public PublicShopResponse publicShop(String slug) {
        Shop shop = loadShop(slug);
        return new PublicShopResponse(shop.getSlug(), shop.getName(), shop.getPrimaryColor(), shop.getLogoPhotoId(), priceListMapper.toDto(priceLists.forShop(shop.getId())), catalog.visible(shop.getId()));
    }

    /**
     * El cliente manda su solicitud. El precio estimado se calcula aquí con la lista guardada:
     * nunca se confía en un precio que mande el formulario.
     */
    public CreatedResponse submit(String slug, PublicRequestInput input, String clientIp) {
        // Primero el límite por IP, antes de tocar la base: si alguien está inundando el
        // formulario, sus peticiones se cortan aquí sin costo.
        rateLimiter.check(perIp, clientIp);
        Shop shop = loadShop(slug);

        String name = input.customer().name().trim();
        if (name.isEmpty()) {
            throw new InvalidRequestException("Escribe tu nombre.");
        }
        String digits = input.customer().phone().replaceAll("\\D", "");
        if (digits.length() != 10) {
            throw new InvalidRequestException("Escribe tu WhatsApp a 10 dígitos.");
        }
        // El mismo teléfono desde varias IP también tiene su límite.
        rateLimiter.check(perPhone, digits);

        if (input.items().isEmpty()) {
            throw new InvalidRequestException("Escoge al menos un producto.");
        }
        // Si partió de un modelo, debe seguir visible: la pastelería pudo ocultarlo mientras el
        // cliente llenaba el formulario.
        String modelName = null;
        if (input.modelId() != null) {
            modelName = catalog.findVisible(input.modelId(), shop.getId())
                    .orElseThrow(() -> new InvalidRequestException("Ese modelo ya no está disponible. Escoge otro."))
                    .getName();
        }
        // La pastelería necesita al menos un día para preparar el pedido. "Mañana" se cuenta en
        // la zona horaria de la pastelería, no en la del servidor.
        ZoneId zone = shop.getTimeZone();
        Instant tomorrow = LocalDate.now(clock.withZone(zone)).plusDays(1).atStartOfDay(zone).toInstant();
        if (input.deliveryAt().isBefore(tomorrow)) {
            throw new InvalidRequestException("La entrega debe ser a partir de mañana.");
        }

        DecorationLevel decoration = ApiEnums.fromApi(DecorationLevel.class, input.decoration(), "el nivel de decoración");
        List<String> extras = input.extras() == null ? List.of() : input.extras().stream().map(String::trim).toList();
        String design = input.design() == null ? "" : input.design().trim();
        BigDecimal estimate = QuoteCalculator.quote(
                input.items(), decoration, extras, input.delivery() instanceof HomeDeliveryDto, priceLists.forShop(shop.getId())).total();

        RequestContent content = new RequestContent(input.items(), input.decoration(), extras, design, input.delivery());
        OrderRequest request = new OrderRequest(
                shop, name, formatPhone(digits), input.deliveryAt(), estimate, mapper.writeContent(content), clock.instant());
        if (input.referencePhotoId() != null) {
            // La foto se subió antes, sin sesión. Aquí la solicitud la toma y deja de estar "sin usar".
            photos.attach(input.referencePhotoId(), shop.getId());
        }
        request.setOrigin(input.referencePhotoId(), input.modelId(), modelName);
        return new CreatedResponse(requests.save(request).getId());
    }

    /** La bandeja: primero las nuevas, y dentro de cada grupo, de la más reciente a la más vieja. */
    @Transactional(readOnly = true)
    public List<OrderRequestResponse> inbox() {
        return requests.findByShopIdOrderByCreatedAtDesc(currentUser.get().shopId()).stream()
                .sorted(Comparator.comparing((OrderRequest r) -> r.getStatus() != RequestStatus.NEW))
                .map(mapper::toResponse)
                .toList();
    }

    public OrderRequestResponse reject(UUID id) {
        CurrentUser me = currentUser.get();
        OrderRequest request = loadForReview(id, me.shopId());
        request.reject(users.getReferenceById(me.userId()), clock.instant());
        return mapper.toResponse(requests.saveAndFlush(request));
    }

    /** Una solicitud de la pastelería que todavía no se revisa. OrderService la usa para aceptarla. */
    OrderRequest loadForReview(UUID id, UUID shopId) {
        OrderRequest request = requests.findByIdAndShopId(id, shopId)
                .orElseThrow(() -> new NotFoundException("No encontramos esta solicitud."));
        if (!request.isNew()) {
            throw new ConflictException(ALREADY_REVIEWED);
        }
        return request;
    }

    private Shop loadShop(String slug) {
        return shops.findBySlug(slug).orElseThrow(() -> new NotFoundException(SHOP_NOT_FOUND));
    }

    /** "5512345678" queda "55 1234 5678", como lo guarda la app. */
    private static String formatPhone(String digits) {
        return digits.substring(0, 2) + " " + digits.substring(2, 6) + " " + digits.substring(6);
    }
}
