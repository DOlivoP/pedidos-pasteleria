package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Shop;
import java.util.Optional;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Spring Data crea la implementación al arrancar. JpaRepository ya trae save, findById,
 * findAll, delete y más; aquí solo se agregan las búsquedas propias.
 */
public interface ShopRepository extends JpaRepository<Shop, UUID> {

    /** Spring lee el nombre del método y arma: SELECT ... FROM shops WHERE slug = ? */
    Optional<Shop> findBySlug(String slug);

    /**
     * Lee la pastelería y bloquea su fila hasta que termine la transacción (SELECT ... FOR UPDATE).
     * Si otra petición pide lo mismo, espera su turno. Así dos cambios al equipo de la misma
     * pastelería nunca corren al mismo tiempo.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Shop s where s.id = :id")
    Optional<Shop> findByIdForUpdate(@Param("id") UUID id);

    boolean existsBySlug(String slug);

    /** Si la foto es el logo de alguna pastelería. Los logos son públicos. */
    boolean existsByLogoPhotoId(UUID photoId);
}
