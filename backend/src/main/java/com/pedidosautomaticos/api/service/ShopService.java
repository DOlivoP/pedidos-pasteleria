package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.shop.BrandInput;
import com.pedidosautomaticos.api.dto.shop.DeliveryFeeInput;
import com.pedidosautomaticos.api.dto.shop.ShopResponse;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.model.Palette;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.time.Clock;
import java.time.ZoneId;
import java.util.Objects;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ShopService {

    static final String SLUG_TAKEN = "Otra pastelería ya usa ese link. Prueba con otro.";

    private final ShopRepository shops;
    private final PhotoService photos;
    private final CurrentUserProvider currentUser;
    private final Clock clock;

    public ShopService(ShopRepository shops, PhotoService photos, CurrentUserProvider currentUser, Clock clock) {
        this.shops = shops;
        this.photos = photos;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    /** La pastelería de quien hace la petición. */
    public ShopResponse mine() {
        return toResponse(load());
    }

    /** La zona horaria de la pastelería de quien pregunta: con ella, "el sábado a las 4" es una hora exacta. */
    public ZoneId timeZone() {
        return load().getTimeZone();
    }

    /**
     * Cambia el nombre, el link, el color y el logo. Si el logo cambió, el nuevo pasa a usado y el
     * anterior se borra, igual que la foto de un modelo del catálogo.
     */
    @Transactional
    public ShopResponse updateBrand(BrandInput input) {
        Shop shop = load();
        String name = input.name().trim();
        String slug = input.slug().trim();
        if (!Slugs.isValid(slug)) {
            throw new InvalidRequestException(
                    "El link solo puede llevar minúsculas sin acentos, números y guiones, hasta 50 letras.");
        }
        Palette palette = ApiEnums.fromApi(Palette.class, input.palette().trim(), "la paleta");
        // Revisar antes da un mensaje claro en el caso normal. La restricción UNIQUE de la base
        // cubre el caso raro de dos pastelerías que escogen el mismo slug al mismo tiempo.
        if (!slug.equals(shop.getSlug()) && shops.existsBySlug(slug)) {
            throw new ConflictException(SLUG_TAKEN);
        }

        UUID previousLogo = shop.getLogoPhotoId();
        UUID newLogo = input.logoPhotoId();
        shop.rebrand(name, slug, palette, newLogo);
        if (!Objects.equals(previousLogo, newLogo)) {
            if (newLogo != null) {
                photos.attach(newLogo, shop.getId());
            }
            if (previousLogo != null) {
                photos.discard(previousLogo);
            }
        }
        try {
            return toResponse(shops.saveAndFlush(shop));
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException(SLUG_TAKEN);
        }
    }

    /**
     * Marca la configuración inicial como terminada. La app la llama al terminar los pasos o al
     * saltarlos. Llamarla otra vez no cambia nada, así que si la red falla se puede repetir.
     */
    @Transactional
    public ShopResponse completeSetup() {
        Shop shop = load();
        shop.completeSetup(clock.instant());
        return toResponse(shop);
    }

    /** Cambia lo que cuesta el envío a domicilio. Los pedidos que ya existen no cambian. */
    @Transactional
    public ShopResponse updateDeliveryFee(DeliveryFeeInput input) {
        Shop shop = load();
        shop.changeDeliveryFee(input.deliveryFee());
        return toResponse(shop);
    }

    private Shop load() {
        return shops.findById(currentUser.get().shopId())
                .orElseThrow(() -> new NotFoundException("No encontramos tu pastelería."));
    }

    private static ShopResponse toResponse(Shop shop) {
        return new ShopResponse(shop.getId(), shop.getName(), shop.getSlug(), ApiEnums.toApi(shop.getPalette()), shop.getLogoPhotoId(),
                shop.getDeliveryFee(), shop.isSetupCompleted());
    }
}
