package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.dto.order.UserSummary;
import com.pedidosautomaticos.api.dto.request.OrderRequestResponse;
import com.pedidosautomaticos.api.dto.request.PublicCustomerDto;
import com.pedidosautomaticos.api.dto.request.RequestContent;
import com.pedidosautomaticos.api.model.OrderRequest;
import com.pedidosautomaticos.api.model.User;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Convierte una solicitud en el JSON de la bandeja, y su contenido entre objetos y el texto que
 * se guarda en la columna JSONB.
 *
 * JsonMapper es el convertidor de Jackson que Spring Boot ya configuró para la API. Se usa el
 * mismo, así el JSON guardado tiene la misma forma que el que viaja (por ejemplo, "kind": "cake").
 */
@Component
public class RequestMapper {

    private final JsonMapper json;

    public RequestMapper(JsonMapper json) {
        this.json = json;
    }

    public String writeContent(RequestContent content) {
        return json.writeValueAsString(content);
    }

    public RequestContent readContent(OrderRequest request) {
        return json.readValue(request.getContent(), RequestContent.class);
    }

    public OrderRequestResponse toResponse(OrderRequest request) {
        RequestContent content = readContent(request);
        User reviewer = request.getReviewedBy();
        return new OrderRequestResponse(
                request.getId(),
                new PublicCustomerDto(request.getCustomerName(), request.getCustomerPhone()),
                content.items(),
                content.decoration(),
                content.extras(),
                content.design(),
                request.getDeliveryAt(),
                content.delivery(),
                request.getEstimatedPrice(),
                ApiEnums.toApi(request.getStatus()),
                request.getCreatedAt(),
                reviewer == null ? null : new UserSummary(reviewer.getId(), reviewer.getName()),
                request.getReviewedAt(),
                request.getOrder() == null ? null : request.getOrder().getId(),
                request.getModelId(),
                request.getModelName(),
                request.getReferencePhotoId());
    }
}
