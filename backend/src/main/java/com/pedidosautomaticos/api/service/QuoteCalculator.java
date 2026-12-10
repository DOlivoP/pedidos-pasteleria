package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CupcakeDto;
import com.pedidosautomaticos.api.dto.order.IndividualDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import com.pedidosautomaticos.api.dto.order.TierDto;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.model.CakeShape;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.PriceList;
import com.pedidosautomaticos.api.model.PriceOption;
import com.pedidosautomaticos.api.model.PriceOptionKind;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * El cotizador: el precio sugerido de un pedido según la lista de precios. Es la misma regla que
 * frontend/src/utils/quote.ts, con los mismos casos de prueba. Si una cambia, la otra también.
 *
 * El servidor calcula el precio de las solicitudes del link público por su cuenta. Nunca usa un
 * precio que mande el formulario, porque cualquiera puede cambiarlo antes de enviarlo.
 */
public final class QuoteCalculator {

    private QuoteCalculator() {
    }

    public record Line(String label, BigDecimal amount) {
    }

    public record Quote(List<Line> lines, BigDecimal total) {
    }

    public static Quote quote(
            List<OrderItemDto> items, DecorationLevel decoration, List<String> extras, boolean homeDelivery, PriceList prices) {
        List<Line> lines = new ArrayList<>();

        for (OrderItemDto item : items) {
            switch (item) {
                case CakeDto cake -> {
                    CakeShape shape = ApiEnums.fromApi(CakeShape.class, cake.shape(), "la forma del pastel");
                    String shapeLabel = shape == CakeShape.ROUND ? "redondo" : "de plancha";
                    add(lines, "Pastel " + shapeLabel + " para " + cake.people(),
                            prices.cakePerPerson(shape).multiply(BigDecimal.valueOf(cake.people())));
                    int extraTiers = cake.tiers().size() - 1;
                    if (extraTiers > 0) {
                        add(lines, extraTiers == 1 ? "1 piso extra" : extraTiers + " pisos extra",
                                prices.getExtraTier().multiply(BigDecimal.valueOf(extraTiers)));
                    }
                    // Cada piso es una parte igual del pastel: su sabor cobra sobre esa parte de las personas.
                    BigDecimal share = BigDecimal.valueOf(cake.people())
                            .divide(BigDecimal.valueOf(cake.tiers().size()), 10, RoundingMode.HALF_UP);
                    for (TierDto tier : cake.tiers()) {
                        addFlavor(lines, prices, tier.flavor(), tier.filling(), share);
                    }
                }
                case CupcakeDto cupcake -> {
                    add(lines, cupcake.quantity() + " cupcakes",
                            prices.getCupcake().multiply(BigDecimal.valueOf(cupcake.quantity())));
                    addFlavor(lines, prices, cupcake.flavor(), cupcake.filling(), BigDecimal.valueOf(cupcake.quantity()));
                }
                case IndividualDto individual -> {
                    add(lines, individual.quantity() + " pasteles individuales",
                            prices.getIndividual().multiply(BigDecimal.valueOf(individual.quantity())));
                    addFlavor(lines, prices, individual.flavor(), individual.filling(), BigDecimal.valueOf(individual.quantity()));
                }
            }
        }

        add(lines, "Decoración " + decorationLabel(decoration), prices.decoration(decoration));
        for (String name : extras) {
            find(prices.options(PriceOptionKind.EXTRA), name).ifPresent(extra -> add(lines, extra.name(), extra.amount()));
        }
        if (homeDelivery) {
            add(lines, "Envío a domicilio", prices.getDelivery());
        }

        BigDecimal total = lines.stream().map(Line::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Quote(List.copyOf(lines), total);
    }

    /**
     * Busca un sabor, relleno o extra por nombre, sin importar mayúsculas ni acentos. Un nombre
     * que no está en la lista ("Otro") no cobra nada.
     */
    static Optional<PriceOption> find(List<PriceOption> options, String name) {
        String key = normalize(name);
        if (key.isEmpty()) {
            return Optional.empty();
        }
        return options.stream().filter(option -> normalize(option.name()).equals(key)).findFirst();
    }

    private static void addFlavor(List<Line> lines, PriceList prices, String flavor, String filling, BigDecimal portions) {
        find(prices.options(PriceOptionKind.FLAVOR), flavor)
                .ifPresent(f -> add(lines, "Sabor: " + f.name(), f.amount().multiply(portions)));
        find(prices.options(PriceOptionKind.FILLING), filling)
                .ifPresent(f -> add(lines, "Relleno: " + f.name(), f.amount().multiply(portions)));
    }

    /** Como en la app: cada renglón se redondea a pesos enteros y los que no cobran nada no aparecen. */
    private static void add(List<Line> lines, String label, BigDecimal amount) {
        if (amount.signum() > 0) {
            lines.add(new Line(label, amount.setScale(0, RoundingMode.HALF_UP)));
        }
    }

    private static String decorationLabel(DecorationLevel level) {
        return switch (level) {
            case SIMPLE -> "sencilla";
            case MEDIUM -> "media";
            case ELABORATE -> "elaborada";
        };
    }

    private static String normalize(String text) {
        if (text == null) {
            return "";
        }
        return Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .trim()
                .toLowerCase(Locale.forLanguageTag("es-MX"));
    }
}
