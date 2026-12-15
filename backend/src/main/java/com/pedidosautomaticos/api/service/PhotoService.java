package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.photo.PhotoIdResponse;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.exception.PayloadTooLargeException;
import com.pedidosautomaticos.api.exception.UnauthorizedException;
import com.pedidosautomaticos.api.model.Photo;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.repository.CatalogModelRepository;
import com.pedidosautomaticos.api.repository.PhotoRepository;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.security.CurrentUser;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import com.pedidosautomaticos.api.security.RateLimitProperties;
import com.pedidosautomaticos.api.security.RateLimiter;
import com.pedidosautomaticos.api.storage.PhotoStorage;
import com.pedidosautomaticos.api.storage.StoredFileNotFoundException;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Las fotos: subirlas, mostrarlas, copiarlas y borrarlas.
 *
 * Una foto recién subida queda "sin usar" (attached = false). Cuando un modelo, pedido o
 * solicitud la toma, pasa a usada; las que nadie toma en un día las borra deleteUnused.
 */
@Service
@Transactional
public class PhotoService {

    /** Lo mismo que pide la app. Una foto reducida en el navegador pesa unos 300 KB. */
    static final int MAX_BYTES = 2 * 1024 * 1024;
    public static final String TOO_LARGE = "La foto pesa demasiado. Prueba con otra.";
    static final String NOT_AVAILABLE = "La foto ya no está disponible. Súbela otra vez.";
    private static final String NOT_FOUND = "No encontramos esta foto.";
    private static final Duration UNUSED_GRACE = Duration.ofDays(1);
    private static final Logger log = LoggerFactory.getLogger(PhotoService.class);

    private final PhotoRepository photos;
    private final ShopRepository shops;
    private final CatalogModelRepository catalog;
    private final ProductRepository products;
    private final PhotoStorage storage;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;
    private final RateLimiter rateLimiter;
    private final RateLimiter.Limit publicPerIp;
    private final Clock clock;

    public PhotoService(
            PhotoRepository photos,
            ShopRepository shops,
            CatalogModelRepository catalog,
            ProductRepository products,
            PhotoStorage storage,
            CurrentUserProvider currentUser,
            ApplicationEventPublisher events,
            RateLimiter rateLimiter,
            RateLimitProperties limits,
            Clock clock) {
        this.photos = photos;
        this.shops = shops;
        this.catalog = catalog;
        this.products = products;
        this.storage = storage;
        this.currentUser = currentUser;
        this.events = events;
        this.rateLimiter = rateLimiter;
        this.publicPerIp = new RateLimiter.Limit("fotos-ip", limits.photosPerIp());
        this.clock = clock;
    }

    /** Los logos y las fotos de productos y modelos visibles salen en el link para clientes. */
    private boolean isPublic(UUID id) {
        return catalog.existsByPhotoIdAndVisibleTrue(id)
                || products.existsByPhotoIdAndVisibleTrue(id)
                || shops.existsByLogoPhotoId(id);
    }

    /** El archivo de una foto y su tipo, para mandarlo tal cual en la respuesta. */
    public record PhotoFile(byte[] content, String contentType) {
    }

    /** Alguien del equipo sube una foto, por ejemplo para un modelo del catálogo. */
    public PhotoIdResponse upload(byte[] content) {
        return new PhotoIdResponse(store(currentUser.get().shopId(), content, false).getId());
    }

    /** El cliente sube su foto de referencia desde el link, sin sesión. */
    public PhotoIdResponse uploadPublic(String slug, byte[] content, String clientIp) {
        rateLimiter.check(publicPerIp, clientIp);
        Shop shop = shops.findBySlug(slug).orElseThrow(() -> new NotFoundException(RequestService.SHOP_NOT_FOUND));
        return new PhotoIdResponse(store(shop.getId(), content, false).getId());
    }

    /**
     * Los logos y las fotos de los modelos visibles los ve cualquiera, porque salen en el link para clientes.
     * Las demás solo las ve la pastelería dueña. A otra pastelería se le responde 404, no 403:
     * así no sabe siquiera que esa foto existe.
     */
    @Transactional(readOnly = true)
    public PhotoFile read(UUID id) {
        Photo photo = photos.findById(id).orElseThrow(() -> new NotFoundException(NOT_FOUND));
        if (!isPublic(id)) {
            CurrentUser me = currentUser.find()
                    .orElseThrow(() -> new UnauthorizedException("Entra a tu cuenta para ver esta foto."));
            if (!me.shopId().equals(photo.getShopId())) {
                throw new NotFoundException(NOT_FOUND);
            }
        }
        try {
            return new PhotoFile(storage.get(photo.getStorageKey()), photo.getContentType());
        } catch (StoredFileNotFoundException e) {
            log.warn("La foto {} está en la base pero su archivo no", id);
            throw new NotFoundException(NOT_FOUND);
        }
    }

    /**
     * Una copia sin usar de una foto de la pastelería. Sirve para pasar la foto de un pedido al
     * catálogo: cada uno queda con su propio archivo y borrar uno no deja al otro sin foto.
     */
    public PhotoIdResponse copy(UUID id) {
        Photo source = loadOwn(id, currentUser.get().shopId());
        return new PhotoIdResponse(copyOf(source, false).getId());
    }

    /** Borra una foto que nadie usa, por ejemplo si el modelo para el que se subió no se guardó. */
    public void deleteUnattached(UUID id) {
        Photo photo = loadOwn(id, currentUser.get().shopId());
        if (photo.isAttached()) {
            throw new ConflictException("Esta foto está en uso. Quítala desde su modelo o pedido.");
        }
        discard(photo);
    }

    /**
     * Las fotos sin usar desde hace más de un día: las del cliente cuya solicitud no se mandó o
     * las de un modelo que no se guardó. Las borra en grupos de 500 para no cargar todas a la vez.
     */
    public int deleteUnused() {
        List<Photo> unused = photos.findByAttachedFalseAndCreatedAtBeforeOrderByCreatedAt(
                clock.instant().minus(UNUSED_GRACE), Limit.of(500));
        unused.forEach(this::discard);
        return unused.size();
    }

    // Lo que sigue lo usan los otros servicios, dentro de sus propias transacciones.

    /** Sube una foto ya en uso, por ejemplo la de un pedido. */
    Photo storeAttached(UUID shopId, byte[] content) {
        return store(shopId, content, true);
    }

    /**
     * Un modelo o solicitud toma una foto recién subida. Debe ser de la misma pastelería y no
     * estar en uso: así nadie puede tomar la foto de otro modelo o de otra pastelería.
     */
    void attach(UUID id, UUID shopId) {
        Photo photo = photos.findByIdAndShopId(id, shopId).orElseThrow(() -> new InvalidRequestException(NOT_AVAILABLE));
        if (photo.isAttached()) {
            throw new InvalidRequestException(NOT_AVAILABLE);
        }
        photo.attach();
    }

    /** Copia una foto ya en uso, si todavía existe. Se usa al pasar las fotos de una solicitud a su pedido. */
    Optional<UUID> copyAttached(UUID id, UUID shopId) {
        return photos.findByIdAndShopId(id, shopId).map(source -> copyOf(source, true).getId());
    }

    /** Borra la foto: la fila ahora y el archivo cuando la transacción se confirme. */
    void discard(UUID id) {
        photos.findById(id).ifPresent(this::discard);
    }

    private Photo store(UUID shopId, byte[] content, boolean attached) {
        if (content.length == 0) {
            throw new InvalidRequestException("La foto está vacía. Prueba con otra.");
        }
        if (content.length > MAX_BYTES) {
            throw new PayloadTooLargeException(TOO_LARGE);
        }
        String contentType = ImageTypes.detect(content)
                .orElseThrow(() -> new InvalidRequestException("El archivo no es una foto JPEG, PNG o WebP."));
        String key = newKey(shopId);
        storage.put(key, content, contentType);
        // Desde aquí el archivo ya existe. Si la transacción se deshace, PhotoFileListener lo borra.
        events.publishEvent(new PhotoFileEvents.Written(key));
        return save(new Photo(shopId, key, contentType, content.length, clock.instant()), attached);
    }

    private Photo copyOf(Photo source, boolean attached) {
        String key = newKey(source.getShopId());
        storage.copy(source.getStorageKey(), key);
        events.publishEvent(new PhotoFileEvents.Written(key));
        return save(new Photo(source.getShopId(), key, source.getContentType(), source.getSizeBytes(), clock.instant()), attached);
    }

    private Photo save(Photo photo, boolean attached) {
        if (attached) {
            photo.attach();
        }
        return photos.save(photo);
    }

    private void discard(Photo photo) {
        photos.delete(photo);
        events.publishEvent(new PhotoFileEvents.Discarded(photo.getStorageKey()));
    }

    private Photo loadOwn(UUID id, UUID shopId) {
        return photos.findByIdAndShopId(id, shopId).orElseThrow(() -> new NotFoundException(NOT_FOUND));
    }

    /** Cada archivo nuevo tiene una ruta nueva, agrupada por pastelería: shops/<pastelería>/<uuid>. */
    private static String newKey(UUID shopId) {
        return "shops/" + shopId + "/" + UUID.randomUUID();
    }
}
