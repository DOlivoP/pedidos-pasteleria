package com.pedidosautomaticos.api.dto.stats;

import java.util.List;

/**
 * Lo favorito del producto que aparece en más pedidos del periodo: la opción más pedida de cada grupo.
 *
 * @param productName el producto, como "Pastel redondo"
 * @param pieces cuántas piezas se vendieron, la base de los porcentajes
 * @param options un renglón por grupo, en el orden en que aparecen en el pedido
 */
public record FavoritesDto(String productName, long pieces, List<FavoriteOption> options) {
}
