package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.dto.catalog.CatalogContent;
import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.model.CatalogModel;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Convierte un modelo en JSON para la app, y sus productos entre objetos y texto JSONB. */
@Component
public class CatalogMapper {

    private final JsonMapper json;

    public CatalogMapper(JsonMapper json) {
        this.json = json;
    }

    public String writeContent(CatalogContent content) {
        return json.writeValueAsString(content);
    }

    public CatalogModelResponse toResponse(CatalogModel model) {
        CatalogContent content = json.readValue(model.getContent(), CatalogContent.class);
        return new CatalogModelResponse(
                model.getId(),
                model.getName(),
                model.getDescription(),
                model.getPhotoId(),
                content.items(),
                ApiEnums.toApi(model.getDecoration()),
                content.extras(),
                model.isVisible());
    }
}
