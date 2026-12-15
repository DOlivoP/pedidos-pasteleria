package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.dto.product.ProductResponse;
import com.pedidosautomaticos.api.model.OptionGroup;
import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.model.ProductOption;
import org.springframework.stereotype.Component;

/** Convierte un producto, con sus grupos y opciones, en el JSON que recibe la app. */
@Component
public class ProductMapper {

    public ProductResponse toResponse(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getCategory(),
                product.getDescription(),
                product.getPhotoId(),
                product.getBasePrice(),
                product.isVisible(),
                product.getGroups().stream().map(ProductMapper::toGroup).toList());
    }

    private static ProductResponse.Group toGroup(OptionGroup group) {
        return new ProductResponse.Group(
                group.getId(),
                group.getName(),
                group.isRequired(),
                group.isMultiple(),
                group.isSetsPrice(),
                group.getOptions().stream().map(ProductMapper::toOption).toList());
    }

    private static ProductResponse.Option toOption(ProductOption option) {
        return new ProductResponse.Option(option.getId(), option.getName(), option.getPrice());
    }
}
