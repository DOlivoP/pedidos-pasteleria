package com.pedidosautomaticos.api.mcp;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CupcakeDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import com.pedidosautomaticos.api.dto.order.TierDto;
import java.util.List;
import java.util.stream.Stream;

/**
 * Los productos como los escribe un cliente de IA. En la API un producto es una lista con el
 * campo "kind" que dice si es pastel o cupcakes; aquí son dos listas aparte. Así el esquema JSON
 * que ve el modelo no tiene campos que dependen de otro, y se equivoca menos.
 *
 * Spring AI arma el esquema de cada herramienta a partir de estos records, y lee
 * {@code @JsonPropertyDescription} para explicar cada campo.
 */
public final class ProductInputs {

    private ProductInputs() {
    }

    public record TierInput(
            @JsonPropertyDescription("Sabor del pan. Texto vacío si no lo dijeron.") String flavor,
            @JsonPropertyDescription("Relleno. Texto vacío si es sin relleno.") String filling) {
    }

    public record CakeInput(
            @JsonPropertyDescription("Para cuántas personas es el pastel.") int people,
            @JsonPropertyDescription("Forma: \"round\" (redondo) o \"sheet\" (de plancha, rectangular).") String shape,
            @JsonPropertyDescription("Los pisos, de abajo hacia arriba. Un pastel sencillo tiene un piso.") List<TierInput> tiers) {
    }

    public record CupcakeInput(
            @JsonPropertyDescription("Cuántos cupcakes.") int quantity,
            @JsonPropertyDescription("Sabor. Texto vacío si no lo dijeron.") String flavor,
            @JsonPropertyDescription("Relleno. Texto vacío si es sin relleno.") String filling) {
    }

    /** Junta las dos listas en los productos que entiende el resto de la API. */
    static List<OrderItemDto> toItems(List<CakeInput> cakes, List<CupcakeInput> cupcakes) {
        Stream<OrderItemDto> cakeItems = orEmpty(cakes).stream()
                .map(cake -> new CakeDto(cake.people(), cake.shape(), orEmpty(cake.tiers()).stream()
                        .map(tier -> new TierDto(orBlank(tier.flavor()), orBlank(tier.filling())))
                        .toList()));
        Stream<OrderItemDto> cupcakeItems = orEmpty(cupcakes).stream()
                .map(cupcake -> new CupcakeDto(cupcake.quantity(), orBlank(cupcake.flavor()), orBlank(cupcake.filling())));
        return Stream.concat(cakeItems, cupcakeItems).toList();
    }

    static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }

    private static String orBlank(String text) {
        return text == null ? "" : text.trim();
    }
}
