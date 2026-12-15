package com.pedidosautomaticos.api.mcp;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import com.pedidosautomaticos.api.dto.order.LineInput;
import com.pedidosautomaticos.api.dto.product.ProductResponse;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Los renglones como los escribe un cliente de IA: con nombres, no con ids. Un modelo de lenguaje
 * conversa con nombres ("un pastel redondo para 20 personas") y se equivoca menos si no tiene que
 * copiar ids. Aquí los nombres se convierten en los ids que entiende el resto de la API.
 *
 * Spring AI arma el esquema de cada herramienta a partir de estos records, y lee
 * {@code @JsonPropertyDescription} para explicar cada campo.
 */
public final class ProductInputs {

    private ProductInputs() {
    }

    public record LineRequest(
            @JsonPropertyDescription("Nombre del producto, como sale en list_products.") String product,
            @JsonPropertyDescription("Cuántas piezas. Un pastel es 1; una docena de cupcakes es 12.") int quantity,
            @JsonPropertyDescription("Nombres de las opciones escogidas, como sale en list_products: \"20 personas\", \"Chocolate\".")
            List<String> options) {
    }

    /** Convierte los nombres en ids. Si algún nombre no existe, el mensaje dice cuál y qué hacer. */
    static List<LineInput> toLines(List<LineRequest> requests, List<ProductResponse> products) {
        if (requests == null || requests.isEmpty()) {
            throw new InvalidRequestException("El pedido necesita al menos un producto.");
        }
        return requests.stream().map(request -> toLine(request, products)).toList();
    }

    private static LineInput toLine(LineRequest request, List<ProductResponse> products) {
        ProductResponse product = products.stream()
                .filter(candidate -> same(candidate.name(), request.product()))
                .findFirst()
                .orElseThrow(() -> new InvalidRequestException(
                        "No hay un producto \"" + request.product() + "\". Usa list_products para ver los nombres."));
        List<UUID> optionIds = new ArrayList<>();
        for (String name : orEmpty(request.options())) {
            optionIds.add(findOption(product, name).orElseThrow(() -> new InvalidRequestException(
                    "No hay una opción \"" + name + "\" en " + product.name() + ". Usa list_products para ver las opciones.")));
        }
        return new LineInput(product.id(), request.quantity(), optionIds);
    }

    private static Optional<UUID> findOption(ProductResponse product, String name) {
        return product.groups().stream()
                .flatMap(group -> group.options().stream())
                .filter(option -> same(option.name(), name))
                .map(ProductResponse.Option::id)
                .findFirst();
    }

    /** Sin importar mayúsculas ni espacios de más: "pastel  redondo" es "Pastel redondo". */
    private static boolean same(String a, String b) {
        return b != null && normalize(a).equals(normalize(b));
    }

    private static String normalize(String text) {
        return text.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }
}
