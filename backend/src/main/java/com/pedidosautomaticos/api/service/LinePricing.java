package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.order.LineInput;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.model.LineOption;
import com.pedidosautomaticos.api.model.OptionGroup;
import com.pedidosautomaticos.api.model.OrderLine;
import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.model.ProductOption;
import com.pedidosautomaticos.api.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Arma un renglón a partir de un producto y las opciones escogidas, y calcula su precio. Es la
 * única regla de precios de la API: la usan los pedidos, las solicitudes del link, el catálogo y
 * el asistente de IA.
 *
 * El precio de una pieza es el de la opción escogida del grupo que define el precio (como el
 * tamaño) o, si no hay ese grupo, el precio base del producto. A eso se suman las opciones de los
 * demás grupos. El renglón cuesta eso por la cantidad.
 */
@Service
@Transactional(readOnly = true)
public class LinePricing {

    private final ProductRepository products;

    public LinePricing(ProductRepository products) {
        this.products = products;
    }

    /** Las opciones escogidas, como se copian al renglón, y el precio de una pieza. */
    public record Choice(List<LineOption> options, BigDecimal unitPrice) {
    }

    /** Un renglón nuevo con los datos actuales del producto. El producto debe ser de la pastelería. */
    public OrderLine line(UUID shopId, LineInput input) {
        Product product = products.findByIdAndShopId(input.productId(), shopId)
                .orElseThrow(() -> new InvalidRequestException("Uno de los productos ya no existe. Recarga y vuelve a intentarlo."));
        return line(product, input.quantity(), input.optionIds());
    }

    /** Un renglón nuevo con un producto visible, para las solicitudes del link para clientes. */
    public OrderLine visibleLine(UUID shopId, LineInput input) {
        Product product = products.findByIdAndShopId(input.productId(), shopId)
                .filter(Product::isVisible)
                .orElseThrow(() -> new InvalidRequestException("Uno de los productos ya no está disponible. Recarga la página."));
        return line(product, input.quantity(), input.optionIds());
    }

    public OrderLine line(Product product, int quantity, List<UUID> optionIds) {
        Choice choice = choose(product, optionIds, true);
        return new OrderLine(product.getId(), product.getName(), quantity, choice.unitPrice(), choice.options());
    }

    /**
     * Revisa la selección con las reglas de cada grupo y regresa lo escogido. Lanza un 400 con un
     * mensaje para la persona si hay varias opciones en un grupo de una sola, si una opción no es
     * de este producto o, con {@code complete}, si falta algo obligatorio. Un modelo del catálogo
     * puede dejar grupos sin escoger (el cliente escoge el tamaño), así que no pide {@code complete}.
     */
    public Choice choose(Product product, List<UUID> optionIds, boolean complete) {
        Set<UUID> wanted = new LinkedHashSet<>(optionIds == null ? List.of() : optionIds);
        List<LineOption> chosen = new ArrayList<>();
        BigDecimal unit = product.getBasePrice();
        BigDecimal added = BigDecimal.ZERO;

        for (OptionGroup group : product.getGroups()) {
            List<ProductOption> picked = group.getOptions().stream().filter(option -> wanted.contains(option.getId())).toList();
            if (!group.isMultiple() && picked.size() > 1) {
                throw new InvalidRequestException("En " + product.getName() + " solo se escoge una opción de " + group.getName() + ".");
            }
            if (complete && group.isRequired() && picked.isEmpty()) {
                throw new InvalidRequestException("En " + product.getName() + " falta escoger " + group.getName() + ".");
            }
            for (ProductOption option : picked) {
                chosen.add(new LineOption(option.getId(), group.getName(), option.getName(), option.getPrice()));
                if (group.isSetsPrice()) {
                    unit = option.getPrice();
                } else {
                    added = added.add(option.getPrice());
                }
            }
        }
        if (chosen.size() != wanted.size()) {
            throw new InvalidRequestException("Una de las opciones ya no existe en " + product.getName() + ". Recarga y vuelve a intentarlo.");
        }
        return new Choice(List.copyOf(chosen), unit.add(added));
    }
}
