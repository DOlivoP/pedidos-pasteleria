package com.pedidosautomaticos.api.dto.shop;

import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.dto.price.PriceListDto;
import java.util.List;
import java.util.UUID;

/**
 * Lo que el formulario público necesita de la pastelería. No lleva datos del equipo.
 *
 * @param primaryColor y logoPhotoId pintan el link con la marca de la pastelería
 * @param catalog solo los modelos visibles, en el orden del catálogo
 */
public record PublicShopResponse(
        String slug,
        String name,
        String primaryColor,
        UUID logoPhotoId,
        PriceListDto priceList,
        List<CatalogModelResponse> catalog) {
}
