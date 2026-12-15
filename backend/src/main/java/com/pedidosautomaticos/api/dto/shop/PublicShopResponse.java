package com.pedidosautomaticos.api.dto.shop;

import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.dto.product.ProductResponse;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Lo que el formulario público necesita de la pastelería. No lleva datos del equipo.
 *
 * @param palette y logoPhotoId pintan el link con la marca de la pastelería
 * @param products solo los productos visibles, en su orden
 * @param catalog solo los modelos visibles de productos visibles, en el orden del catálogo
 * @param deliveryFee lo que cuesta el envío a domicilio
 */
public record PublicShopResponse(
        String slug,
        String name,
        String palette,
        UUID logoPhotoId,
        List<ProductResponse> products,
        List<CatalogModelResponse> catalog,
        BigDecimal deliveryFee) {
}
