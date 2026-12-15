package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.product.OptionGroupInput;
import com.pedidosautomaticos.api.dto.product.OptionInput;
import com.pedidosautomaticos.api.dto.product.ProductInput;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.stream.IntStream;

/**
 * Los productos con los que empieza una pastelería nueva, para que pueda tomar pedidos desde el
 * primer día. Son los mismos que la migración V13 les dio a las pastelerías que ya existían, con
 * los precios de ejemplo. Cada pastelería los cambia o los borra en Productos.
 */
final class DefaultProducts {

    private static final int[] SIZES = {10, 15, 20, 25, 30, 40, 50};
    private static final List<String> FLAVORS = List.of("Vainilla", "Chocolate", "Red velvet", "Tres leches", "Zanahoria");
    private static final List<String> FILLINGS = List.of("Fresa", "Cajeta", "Durazno", "Mango", "Queso crema", "Nuez", "Nutella");

    private DefaultProducts() {
    }

    static List<ProductInput> all() {
        return List.of(
                cake("Pastel redondo", 45),
                cake("Pastel de plancha", 40),
                new ProductInput("Cupcakes", "Cupcakes", "", null, pesos(30), true, List.of(
                        group("Sabor", false, false, false, options(FLAVORS, 0, 0, 5, 8, 5)),
                        group("Relleno", false, false, false, options(FILLINGS, 0, 0, 3, 4, 5, 6, 8)))));
    }

    private static ProductInput cake(String name, int perPerson) {
        List<OptionInput> sizes = Arrays.stream(SIZES)
                .mapToObj(people -> new OptionInput(null, people + " personas", pesos(perPerson * people)))
                .toList();
        return new ProductInput(name, "Pasteles", "", null, BigDecimal.ZERO, true, List.of(
                group("Tamaño", true, false, true, sizes),
                group("Sabor del pan", false, false, false, options(FLAVORS)),
                group("Relleno", false, false, false, options(FILLINGS)),
                group("Extras", false, true, false, List.of(
                        new OptionInput(null, "Topper", pesos(80)),
                        new OptionInput(null, "Letrero de chocolate", pesos(60)),
                        new OptionInput(null, "Flores naturales", pesos(150)),
                        new OptionInput(null, "Figura de fondant", pesos(120)),
                        new OptionInput(null, "Velas", pesos(30))))));
    }

    private static OptionGroupInput group(String name, boolean required, boolean multiple, boolean setsPrice, List<OptionInput> options) {
        return new OptionGroupInput(null, name, required, multiple, setsPrice, options);
    }

    /** Opciones con los precios en el mismo orden que los nombres; las que no traen precio cuestan 0. */
    private static List<OptionInput> options(List<String> names, int... prices) {
        return IntStream.range(0, names.size())
                .mapToObj(i -> new OptionInput(null, names.get(i), pesos(i < prices.length ? prices[i] : 0)))
                .toList();
    }

    private static BigDecimal pesos(int amount) {
        return BigDecimal.valueOf(amount);
    }
}
