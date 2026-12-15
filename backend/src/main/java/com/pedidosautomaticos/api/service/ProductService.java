package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.product.OptionGroupInput;
import com.pedidosautomaticos.api.dto.product.OptionInput;
import com.pedidosautomaticos.api.dto.product.ProductInput;
import com.pedidosautomaticos.api.dto.product.ProductResponse;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.mapper.ProductMapper;
import com.pedidosautomaticos.api.model.CatalogModel;
import com.pedidosautomaticos.api.model.OptionGroup;
import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.repository.CatalogModelRepository;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Los productos de la pastelería, con sus grupos de opciones. */
@Service
@Transactional
public class ProductService {

    private static final String NOT_FOUND = "No encontramos este producto.";

    private final ProductRepository products;
    private final CatalogModelRepository models;
    private final PhotoService photos;
    private final ProductMapper mapper;
    private final CurrentUserProvider currentUser;

    public ProductService(
            ProductRepository products,
            CatalogModelRepository models,
            PhotoService photos,
            ProductMapper mapper,
            CurrentUserProvider currentUser) {
        this.products = products;
        this.models = models;
        this.photos = photos;
        this.mapper = mapper;
        this.currentUser = currentUser;
    }

    /** Todos los productos, visibles y ocultos, en su orden. */
    @Transactional(readOnly = true)
    public List<ProductResponse> list() {
        return toResponses(products.findByShopIdOrderByPosition(currentUser.get().shopId()));
    }

    /** Los productos que se ven en el link para clientes. */
    @Transactional(readOnly = true)
    public List<ProductResponse> visible(UUID shopId) {
        return toResponses(products.findByShopIdAndVisibleTrueOrderByPosition(shopId));
    }

    /** Un producto nuevo va al final de la lista. */
    public ProductResponse create(ProductInput input) {
        return mapper.toResponse(create(currentUser.get().shopId(), input));
    }

    /** Los productos de inicio de una pastelería recién creada (DefaultProducts). */
    public void createDefaults(UUID shopId) {
        DefaultProducts.all().forEach(input -> create(shopId, input));
    }

    /**
     * Cambia el producto completo. Los grupos y opciones que traen id conservan ese id, así los
     * modelos del catálogo que los usan siguen funcionando.
     */
    public ProductResponse update(UUID id, ProductInput input) {
        UUID shopId = currentUser.get().shopId();
        Product product = load(id, shopId);
        UUID previousPhoto = product.getPhotoId();
        apply(product, input);
        if (!Objects.equals(previousPhoto, input.photoId())) {
            if (input.photoId() != null) {
                photos.attach(input.photoId(), shopId);
            }
            if (previousPhoto != null) {
                photos.discard(previousPhoto);
            }
        }
        // saveAndFlush: el UPDATE del producto sale antes que el DELETE de la foto anterior.
        return mapper.toResponse(products.saveAndFlush(product));
    }

    /**
     * Borra el producto con sus modelos del catálogo y las fotos de todos. Los pedidos que lo
     * tenían conservan su copia del nombre y las opciones; la base pone su product_id en null.
     */
    public void delete(UUID id) {
        Product product = load(id, currentUser.get().shopId());
        for (CatalogModel model : models.findByProductId(product.getId())) {
            models.delete(model);
            photos.discard(model.getPhotoId());
        }
        products.delete(product);
        if (product.getPhotoId() != null) {
            photos.discard(product.getPhotoId());
        }
    }

    /** Sube (-1) o baja (1) un producto un lugar. Igual que CatalogService.move. */
    public List<ProductResponse> move(UUID id, int direction) {
        if (direction != -1 && direction != 1) {
            throw new InvalidRequestException("Solo se puede mover un lugar hacia arriba (-1) o hacia abajo (1).");
        }
        List<Product> all = new ArrayList<>(products.findByShopIdOrderByPosition(currentUser.get().shopId()));
        int from = indexOf(all, id);
        int to = from + direction;
        if (to >= 0 && to < all.size()) {
            Product a = all.get(from);
            Product b = all.get(to);
            int position = a.getPosition();
            a.moveTo(b.getPosition());
            b.moveTo(position);
            Collections.swap(all, from, to);
        }
        return toResponses(all);
    }

    /** Un producto de la pastelería, para el catálogo y el asistente de IA. */
    @Transactional(readOnly = true)
    public Product find(UUID id, UUID shopId) {
        return load(id, shopId);
    }

    private Product create(UUID shopId, ProductInput input) {
        Product product = new Product(shopId, products.nextPosition(shopId));
        apply(product, input);
        if (input.photoId() != null) {
            photos.attach(input.photoId(), shopId);
        }
        return products.save(product);
    }

    private void apply(Product product, ProductInput input) {
        String name = input.name().trim();
        if (products.nameTaken(product.getShopId(), name, product.getId())) {
            throw new ConflictException("Ya tienes un producto que se llama " + name + ".");
        }
        checkGroups(product, input.groups());
        product.update(
                name,
                trimOrEmpty(input.category()),
                trimOrEmpty(input.description()),
                input.photoId(),
                input.basePrice(),
                input.visible());
        product.replaceGroups(input.groups().stream().map(ProductService::toDraft).toList());
    }

    /**
     * Las reglas que Bean Validation no puede revisar porque dependen de varios campos o de lo que
     * hay en la base: solo un grupo define el precio, ese grupo es obligatorio y de una opción, y
     * los ids que vienen son de este producto (si no, alguien podría robarse opciones de otro).
     */
    private static void checkGroups(Product product, List<OptionGroupInput> groups) {
        long priceSetters = groups.stream().filter(OptionGroupInput::setsPrice).count();
        if (priceSetters > 1) {
            throw new InvalidRequestException("Solo un grupo puede definir el precio.");
        }
        Set<UUID> seen = new HashSet<>();
        for (OptionGroupInput group : groups) {
            if (group.setsPrice() && (!group.required() || group.multiple())) {
                throw new InvalidRequestException("El grupo que define el precio debe ser obligatorio y de una sola opción.");
            }
            OptionGroup existing = null;
            if (group.id() != null) {
                existing = product.findGroup(group.id()).orElseThrow(ProductService::foreignId);
                checkUnique(seen, group.id());
            }
            for (OptionInput option : group.options()) {
                if (option.id() == null) {
                    continue;
                }
                if (existing == null || existing.findOption(option.id()).isEmpty()) {
                    throw foreignId();
                }
                checkUnique(seen, option.id());
            }
        }
    }

    private static void checkUnique(Set<UUID> seen, UUID id) {
        if (!seen.add(id)) {
            throw foreignId();
        }
    }

    private static InvalidRequestException foreignId() {
        return new InvalidRequestException("El producto cambió mientras lo editabas. Recarga y vuelve a intentarlo.");
    }

    private static Product.GroupDraft toDraft(OptionGroupInput group) {
        List<Product.OptionDraft> options = group.options().stream()
                .map(option -> new Product.OptionDraft(option.id(), option.name().trim(), option.price()))
                .toList();
        return new Product.GroupDraft(group.id(), group.name().trim(), group.required(), group.multiple(), group.setsPrice(), options);
    }

    private Product load(UUID id, UUID shopId) {
        return products.findByIdAndShopId(id, shopId).orElseThrow(() -> new NotFoundException(NOT_FOUND));
    }

    private static int indexOf(List<Product> all, UUID id) {
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).getId().equals(id)) {
                return i;
            }
        }
        throw new NotFoundException(NOT_FOUND);
    }

    private static String trimOrEmpty(String text) {
        return text == null ? "" : text.trim();
    }

    private List<ProductResponse> toResponses(List<Product> list) {
        return list.stream().map(mapper::toResponse).toList();
    }
}
