package com.pedidosautomaticos.api.dto.stats;

/**
 * Las solicitudes del link que llegaron en el periodo, por la fecha en que llegaron.
 *
 * @param received todas las que llegaron
 * @param accepted las que se volvieron pedido
 * @param rejected las que se rechazaron
 * @param pending las que siguen sin respuesta
 */
public record RequestsDto(long received, long accepted, long rejected, long pending) {
}
