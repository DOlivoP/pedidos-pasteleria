package com.pedidosautomaticos.api;

import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.model.ProductOption;
import com.pedidosautomaticos.api.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/**
 * Dos productos pequeños para las pruebas de integración, guardados directo en la base:
 *
 * <ul>
 *   <li>Pastel redondo: Tamaño (define el precio) con 10 personas a $450 y 20 personas a $900;
 *       Sabor del pan con Vainilla y Chocolate a $0; Extras (varias) con Velas a $30 y Topper a $80.</li>
 *   <li>Cupcakes: $30 la pieza; Sabor con Vainilla a $0 y Red velvet a $5.</li>
 * </ul>
 *
 * Los ids se leen por nombre con {@link #option(String)}, para escribirlos en el JSON de las peticiones.
 */
public record TestProducts(Product cake, Product cupcakes) {

    public static TestProducts create(ProductRepository products, UUID shopId) {
        Product cake = new Product(shopId, 0);
        cake.update("Pastel redondo", "Pasteles", "", null, BigDecimal.ZERO, true);
        cake.replaceGroups(List.of(
                new Product.GroupDraft(null, "Tamaño", true, false, true, List.of(
                        option("10 personas", 450), option("20 personas", 900))),
                new Product.GroupDraft(null, "Sabor del pan", false, false, false, List.of(
                        option("Vainilla", 0), option("Chocolate", 0))),
                new Product.GroupDraft(null, "Extras", false, true, false, List.of(
                        option("Velas", 30), option("Topper", 80)))));
        Product cupcakes = new Product(shopId, 1);
        cupcakes.update("Cupcakes", "Cupcakes", "", null, BigDecimal.valueOf(30), true);
        cupcakes.replaceGroups(List.of(
                new Product.GroupDraft(null, "Sabor", false, false, false, List.of(
                        option("Vainilla", 0), option("Red velvet", 5)))));
        // saveAndFlush: con el INSERT ya hecho, cada grupo y opción tiene su id.
        return new TestProducts(products.saveAndFlush(cake), products.saveAndFlush(cupcakes));
    }

    /** El id de una opción por su nombre, buscada en los dos productos. "Vainilla" es la del pastel. */
    public UUID option(String name) {
        return List.of(cake, cupcakes).stream()
                .flatMap(product -> product.getGroups().stream())
                .flatMap(group -> group.getOptions().stream())
                .filter(option -> option.getName().equals(name))
                .map(ProductOption::getId)
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("No hay una opción " + name));
    }

    /** El id de una opción de un grupo de los cupcakes, para no confundirla con la del pastel. */
    public UUID cupcakeOption(String name) {
        return cupcakes.getGroups().stream()
                .flatMap(group -> group.getOptions().stream())
                .filter(option -> option.getName().equals(name))
                .map(ProductOption::getId)
                .findFirst()
                .orElseThrow();
    }

    /** Un renglón en JSON, como lo manda la app: {"productId": ..., "quantity": ..., "optionIds": [...]}. */
    public static String line(Product product, int quantity, UUID... optionIds) {
        String ids = String.join(", ", Arrays.stream(optionIds).map(id -> "\"" + id + "\"").toList());
        return "{\"productId\": \"" + product.getId() + "\", \"quantity\": " + quantity + ", \"optionIds\": [" + ids + "]}";
    }

    private static Product.OptionDraft option(String name, int price) {
        return new Product.OptionDraft(null, name, BigDecimal.valueOf(price));
    }
}
