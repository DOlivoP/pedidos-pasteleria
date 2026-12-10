package com.pedidosautomaticos.api.dto.request;

import java.util.UUID;

/** Lo único que ve el cliente después de mandar su solicitud: que quedó guardada. */
public record CreatedResponse(UUID id) {
}
