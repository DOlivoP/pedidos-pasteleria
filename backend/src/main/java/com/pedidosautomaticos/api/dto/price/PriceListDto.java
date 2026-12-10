package com.pedidosautomaticos.api.dto.price;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

/**
 * La lista de precios con la misma forma que el tipo PriceList de la app. Se usa para leer y
 * para guardar: la app siempre manda la lista completa.
 *
 * Aquí solo se revisa que no falte nada. Las reglas de los montos (pesos enteros, sin
 * negativos, sin nombres repetidos) están en PriceListService, con los mismos mensajes que la app.
 */
public record PriceListDto(
        @Valid @NotNull(message = "Falta el precio por persona.") CakePerPersonDto cakePerPerson,
        @NotNull(message = "Falta el precio del piso extra.") BigDecimal extraTier,
        @NotNull(message = "Falta el precio del cupcake.") BigDecimal cupcake,
        @NotNull(message = "Falta el precio del pastel individual.") BigDecimal individual,

        @NotNull(message = "Falta la lista de sabores.")
        @Size(max = 50, message = "La lista tiene demasiados sabores.")
        List<@Valid @NotNull FlavorOptionDto> flavors,

        @NotNull(message = "Falta la lista de rellenos.")
        @Size(max = 50, message = "La lista tiene demasiados rellenos.")
        List<@Valid @NotNull FlavorOptionDto> fillings,

        @Valid @NotNull(message = "Falta el precio de la decoración.") DecorationPricesDto decoration,

        @NotNull(message = "Falta la lista de extras.")
        @Size(max = 50, message = "La lista tiene demasiados extras.")
        List<@Valid @NotNull ExtraOptionDto> extras,

        @NotNull(message = "Falta el precio del envío.") BigDecimal delivery) {
}
