package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Shop;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Spring Data crea la implementación al arrancar. JpaRepository ya trae save, findById,
 * findAll, delete y más; aquí solo se agregan las búsquedas propias.
 */
public interface ShopRepository extends JpaRepository<Shop, UUID> {

    /** Spring lee el nombre del método y arma: SELECT ... FROM shops WHERE slug = ? */
    Optional<Shop> findBySlug(String slug);

    boolean existsBySlug(String slug);

    /** Si la foto es el logo de alguna pastelería. Los logos son públicos. */
    boolean existsByLogoPhotoId(UUID photoId);
}
