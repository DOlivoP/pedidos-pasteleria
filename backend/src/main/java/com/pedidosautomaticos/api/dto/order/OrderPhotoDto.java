package com.pedidosautomaticos.api.dto.order;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

/** Una foto del pedido: su id (para GET /api/photos/{id}) y si es de referencia o del pastel terminado. */
public record OrderPhotoDto(UUID id, @Schema(allowableValues = {"reference", "finished"}) String kind) {
}
