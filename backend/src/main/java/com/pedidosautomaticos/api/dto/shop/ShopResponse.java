package com.pedidosautomaticos.api.dto.shop;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * La pastelería de quien entró, con su marca.
 *
 * @param slug la parte final de su link para clientes
 * @param palette la paleta de colores: "fresa", "pistache", "mora" o "caramelo"
 * @param logoPhotoId la foto del logo, o null si la app debe dibujar la inicial
 * @param deliveryFee lo que cuesta llevar un pedido a domicilio
 * @param setupCompleted si la dueña ya terminó o saltó la configuración inicial
 */
public record ShopResponse(
        UUID id, String name, String slug, String palette, UUID logoPhotoId, BigDecimal deliveryFee, boolean setupCompleted) {
}
