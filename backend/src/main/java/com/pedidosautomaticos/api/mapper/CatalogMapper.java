package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.model.CatalogModel;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Convierte un modelo en JSON para la app, y sus opciones entre una lista y el texto JSONB. */
@Component
public class CatalogMapper {

    // TypeReference le dice a Jackson el tipo completo, List<UUID>, que Java borra al compilar.
    private static final TypeReference<List<UUID>> UUID_LIST = new TypeReference<>() {
    };

    private final JsonMapper json;

    public CatalogMapper(JsonMapper json) {
        this.json = json;
    }

    public String writeOptionIds(List<UUID> optionIds) {
        return json.writeValueAsString(optionIds);
    }

    public List<UUID> readOptionIds(CatalogModel model) {
        return json.readValue(model.getOptionIds(), UUID_LIST);
    }

    public CatalogModelResponse toResponse(CatalogModel model) {
        return new CatalogModelResponse(
                model.getId(),
                model.getName(),
                model.getDescription(),
                model.getPhotoId(),
                model.getProductId(),
                readOptionIds(model),
                model.isVisible());
    }
}
