package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.catalog.CatalogModelInput;
import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.mapper.CatalogMapper;
import com.pedidosautomaticos.api.model.CatalogModel;
import com.pedidosautomaticos.api.model.LineOption;
import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.repository.CatalogModelRepository;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** El catálogo de modelos de la pastelería. */
@Service
@Transactional
public class CatalogService {

    private static final String NOT_FOUND = "No encontramos este modelo.";

    private final CatalogModelRepository models;
    private final PhotoService photos;
    private final CatalogMapper mapper;
    private final CurrentUserProvider currentUser;
    private final ProductRepository products;
    private final LinePricing pricing;

    public CatalogService(
            CatalogModelRepository models,
            PhotoService photos,
            CatalogMapper mapper,
            CurrentUserProvider currentUser,
            ProductRepository products,
            LinePricing pricing) {
        this.models = models;
        this.photos = photos;
        this.mapper = mapper;
        this.currentUser = currentUser;
        this.products = products;
        this.pricing = pricing;
    }

    /** Todos los modelos, visibles y ocultos, en su orden. */
    @Transactional(readOnly = true)
    public List<CatalogModelResponse> list() {
        return toResponses(models.findByShopIdOrderByPosition(currentUser.get().shopId()));
    }

    /** Un modelo nuevo va al final del catálogo y toma su foto. */
    public CatalogModelResponse create(CatalogModelInput input) {
        UUID shopId = currentUser.get().shopId();
        CatalogModel model = new CatalogModel(shopId, models.nextPosition(shopId));
        apply(model, input);
        photos.attach(input.photoId(), shopId);
        return mapper.toResponse(models.save(model));
    }

    /** Si cambió la foto, toma la nueva y borra la anterior, que ya no la usa nadie. */
    public CatalogModelResponse update(UUID id, CatalogModelInput input) {
        UUID shopId = currentUser.get().shopId();
        CatalogModel model = load(id, shopId);
        UUID previousPhoto = model.getPhotoId();
        apply(model, input);
        if (!previousPhoto.equals(input.photoId())) {
            photos.attach(input.photoId(), shopId);
            photos.discard(previousPhoto);
        }
        // Al guardar, Hibernate manda primero el UPDATE del modelo y después el DELETE de la foto
        // anterior, así la llave foránea nunca apunta a una foto borrada.
        return mapper.toResponse(models.saveAndFlush(model));
    }

    public void delete(UUID id) {
        CatalogModel model = load(id, currentUser.get().shopId());
        models.delete(model);
        photos.discard(model.getPhotoId());
    }

    /**
     * Sube (-1) o baja (1) un modelo un lugar, intercambiando su posición con la del vecino. En las
     * orillas no hace nada. Regresa el catálogo completo con el orden nuevo.
     */
    public List<CatalogModelResponse> move(UUID id, int direction) {
        if (direction != -1 && direction != 1) {
            throw new InvalidRequestException("Solo se puede mover un lugar hacia arriba (-1) o hacia abajo (1).");
        }
        UUID shopId = currentUser.get().shopId();
        List<CatalogModel> all = new ArrayList<>(models.findByShopIdOrderByPosition(shopId));
        int from = indexOf(all, id);
        int to = from + direction;
        if (to >= 0 && to < all.size()) {
            all.get(from).swapPositionWith(all.get(to));
            // Los dos UPDATE se mandan al hacer commit. A la mitad, las dos filas tienen la misma
            // posición; la regla UNIQUE es DEFERRABLE y se revisa hasta el final.
            Collections.swap(all, from, to);
        }
        return toResponses(all);
    }

    /** Los modelos que se ven en el link para clientes: visibles y de un producto visible. */
    @Transactional(readOnly = true)
    public List<CatalogModelResponse> visible(UUID shopId) {
        Set<UUID> visibleProducts = products.findByShopIdAndVisibleTrueOrderByPosition(shopId).stream()
                .map(Product::getId)
                .collect(Collectors.toSet());
        return toResponses(models.findByShopIdAndVisibleTrueOrderByPosition(shopId).stream()
                .filter(model -> visibleProducts.contains(model.getProductId()))
                .toList());
    }

    /** Un modelo visible, para la solicitud de un cliente que partió de él. */
    Optional<CatalogModel> findVisible(UUID id, UUID shopId) {
        return models.findByIdAndShopIdAndVisibleTrue(id, shopId);
    }

    /** La foto de un modelo, si el modelo todavía existe. */
    Optional<UUID> photoOf(UUID id, UUID shopId) {
        return models.findByIdAndShopId(id, shopId).map(CatalogModel::getPhotoId);
    }

    /**
     * El producto debe ser de la pastelería y las opciones de ese producto. Se guardan en el orden
     * de sus grupos, sin repetir, como las regresa LinePricing.
     */
    private void apply(CatalogModel model, CatalogModelInput input) {
        String name = input.name().trim();
        String description = input.description() == null ? "" : input.description().trim();
        Product product = products.findByIdAndShopId(input.productId(), model.getShopId())
                .orElseThrow(() -> new InvalidRequestException("Ese producto ya no existe. Recarga y vuelve a intentarlo."));
        List<UUID> optionIds = pricing.choose(product, input.optionIds(), false).options().stream()
                .map(LineOption::getOptionId)
                .toList();
        model.update(name, description, input.photoId(), product.getId(), mapper.writeOptionIds(optionIds), input.visible());
    }

    private CatalogModel load(UUID id, UUID shopId) {
        return models.findByIdAndShopId(id, shopId).orElseThrow(() -> new NotFoundException(NOT_FOUND));
    }

    private static int indexOf(List<CatalogModel> all, UUID id) {
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).getId().equals(id)) {
                return i;
            }
        }
        throw new NotFoundException(NOT_FOUND);
    }

    private List<CatalogModelResponse> toResponses(List<CatalogModel> list) {
        return list.stream().map(mapper::toResponse).toList();
    }
}
