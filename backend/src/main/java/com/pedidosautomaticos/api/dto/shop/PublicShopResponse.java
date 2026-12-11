package com.pedidosautomaticos.api.dto.shop;

import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.dto.price.PriceListDto;
import java.util.List;

/**
 * Lo que el formulario público necesita de la pastelería. No lleva datos del equipo.
 *
 * @param catalog solo los modelos visibles, en el orden del catálogo
 */
public record PublicShopResponse(String slug, String name, PriceListDto priceList, List<CatalogModelResponse> catalog) {
}
