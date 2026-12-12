package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import com.pedidosautomaticos.api.dto.price.ExtraOptionDto;
import com.pedidosautomaticos.api.dto.price.FlavorOptionDto;
import com.pedidosautomaticos.api.dto.price.PriceListDto;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.mapper.PriceListMapper;
import com.pedidosautomaticos.api.model.PriceList;
import com.pedidosautomaticos.api.repository.PriceListRepository;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.math.BigDecimal;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** La lista de precios de la pastelería. Las reglas son las mismas que en pricesService.ts. */
@Service
@Transactional
public class PriceListService {

    // NUMERIC(10, 2) llega hasta 99,999,999.99.
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("99999999");

    private final PriceListRepository priceLists;
    private final CurrentUserProvider currentUser;
    private final PriceListMapper mapper;
    private final Clock clock;

    public PriceListService(PriceListRepository priceLists, CurrentUserProvider currentUser, PriceListMapper mapper, Clock clock) {
        this.priceLists = priceLists;
        this.currentUser = currentUser;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PriceListDto get() {
        return mapper.toDto(forShop(currentUser.get().shopId()));
    }

    /** La lista guardada de una pastelería, o la de ejemplo si todavía no guarda una. */
    @Transactional(readOnly = true)
    public PriceList forShop(UUID shopId) {
        return priceLists.findById(shopId).orElseGet(() -> PriceList.defaults(shopId));
    }

    /**
     * El precio sugerido con la lista de la pastelería de quien pregunta. Corre en una transacción
     * porque las opciones de la lista (sabores, rellenos, extras) se leen de la base al usarlas.
     */
    @Transactional(readOnly = true)
    public QuoteCalculator.Quote quote(List<OrderItemDto> items, List<String> extras, boolean homeDelivery) {
        return QuoteCalculator.quote(items, extras, homeDelivery, forShop(currentUser.get().shopId()));
    }

    public PriceListDto update(PriceListDto request) {
        PriceListDto clean = normalize(request);
        validate(clean);
        UUID shopId = currentUser.get().shopId();
        PriceList list = priceLists.findById(shopId).orElseGet(() -> new PriceList(shopId));
        list.replace(
                clean.cakePerPerson().round(), clean.cakePerPerson().sheet(), clean.extraTier(),
                clean.cupcake(), clean.delivery(), mapper.toOptions(clean), clock.instant());
        return mapper.toDto(priceLists.saveAndFlush(list));
    }

    /** Quita espacios de los nombres y los renglones que la persona dejó sin nombre. */
    private static PriceListDto normalize(PriceListDto dto) {
        List<FlavorOptionDto> flavors = cleanFlavors(dto.flavors());
        List<FlavorOptionDto> fillings = cleanFlavors(dto.fillings());
        List<ExtraOptionDto> extras = dto.extras().stream()
                .map(e -> new ExtraOptionDto(e.name().trim(), e.price()))
                .filter(e -> !e.name().isEmpty())
                .toList();
        return new PriceListDto(dto.cakePerPerson(), dto.extraTier(), dto.cupcake(), flavors, fillings, extras, dto.delivery());
    }

    private static List<FlavorOptionDto> cleanFlavors(List<FlavorOptionDto> rows) {
        return rows.stream()
                .map(f -> new FlavorOptionDto(f.name().trim(), f.extraPerPortion()))
                .filter(f -> !f.name().isEmpty())
                .toList();
    }

    private static void validate(PriceListDto list) {
        List<BigDecimal> amounts = Stream.of(
                        Stream.of(list.cakePerPerson().round(), list.cakePerPerson().sheet(), list.extraTier(),
                                list.cupcake(), list.delivery()),
                        list.flavors().stream().map(FlavorOptionDto::extraPerPortion),
                        list.fillings().stream().map(FlavorOptionDto::extraPerPortion),
                        list.extras().stream().map(ExtraOptionDto::price))
                .flatMap(s -> s)
                .toList();
        if (amounts.stream().anyMatch(a -> a.signum() < 0 || a.stripTrailingZeros().scale() > 0)) {
            throw new InvalidRequestException("Los precios deben ser pesos enteros, sin negativos.");
        }
        if (amounts.stream().anyMatch(a -> a.compareTo(MAX_AMOUNT) > 0)) {
            throw new InvalidRequestException("Hay un precio demasiado grande. Revísalo.");
        }
        boolean perPortionPositive = Stream.of(list.cakePerPerson().round(), list.cakePerPerson().sheet(), list.cupcake())
                .allMatch(a -> a.signum() > 0);
        if (!perPortionPositive) {
            throw new InvalidRequestException("El precio por persona y por pieza debe ser mayor a cero.");
        }
        checkRepeated(list.flavors().stream().map(FlavorOptionDto::name).toList(), "sabor");
        checkRepeated(list.fillings().stream().map(FlavorOptionDto::name).toList(), "relleno");
        checkRepeated(list.extras().stream().map(ExtraOptionDto::name).toList(), "extra");
    }

    private static void checkRepeated(List<String> names, String what) {
        Set<String> seen = new HashSet<>();
        for (String name : names) {
            if (!seen.add(name.toLowerCase(Locale.forLanguageTag("es-MX")))) {
                throw new InvalidRequestException("El " + what + " \"" + name + "\" está repetido.");
            }
        }
    }
}
