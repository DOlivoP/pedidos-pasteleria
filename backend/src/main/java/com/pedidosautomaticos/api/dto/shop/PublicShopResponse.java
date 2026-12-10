package com.pedidosautomaticos.api.dto.shop;

import com.pedidosautomaticos.api.dto.price.PriceListDto;
import java.util.List;

/**
 * Lo que el formulario público necesita de la pastelería. No lleva ids ni datos del equipo.
 *
 * @param catalog los modelos visibles. Siempre vacío hasta la Fase 12, cuando el catálogo y sus
 *     fotos lleguen a la API.
 */
public record PublicShopResponse(String slug, String name, PriceListDto priceList, List<Object> catalog) {
}
