package com.pedidosautomaticos.api.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** El cliente del link público: solo su nombre y su WhatsApp. RequestService revisa que vengan llenos. */
public record PublicCustomerDto(
        @NotNull(message = "Escribe tu nombre.") @Size(max = 120, message = "Tu nombre es demasiado largo.") String name,
        @NotNull(message = "Escribe tu WhatsApp a 10 dígitos.") @Size(max = 20, message = "Escribe tu WhatsApp a 10 dígitos.") String phone) {
}
