package com.pedidosautomaticos.api.dto.shop;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * Lo que manda la app al guardar la marca. El formato del slug y el contraste del color los
 * revisa ShopService, porque necesitan mensajes y reglas propias.
 *
 * @param logoPhotoId una foto recién subida, la que ya era el logo, o null para quitarlo
 */
public record BrandInput(
        @NotBlank(message = "Escribe el nombre de la pastelería.")
        @Size(max = 120, message = "El nombre es demasiado largo.")
        String name,

        @NotBlank(message = "Escribe cómo termina tu link.") String slug,

        @NotNull(message = "Escoge un color.") String primaryColor,

        UUID logoPhotoId) {
}
