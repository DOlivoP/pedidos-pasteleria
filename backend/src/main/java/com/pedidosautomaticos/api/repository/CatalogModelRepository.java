package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.CatalogModel;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CatalogModelRepository extends JpaRepository<CatalogModel, UUID> {

    List<CatalogModel> findByShopIdOrderByPosition(UUID shopId);

    List<CatalogModel> findByShopIdAndVisibleTrueOrderByPosition(UUID shopId);

    Optional<CatalogModel> findByIdAndShopId(UUID id, UUID shopId);

    Optional<CatalogModel> findByIdAndShopIdAndVisibleTrue(UUID id, UUID shopId);

    /** Los modelos de un producto, para borrarlos junto con él. */
    List<CatalogModel> findByProductId(UUID productId);

    /** Si la foto es de un modelo visible. Esas fotos las puede ver cualquiera desde el link. */
    boolean existsByPhotoIdAndVisibleTrue(UUID photoId);

    /** El lugar que le toca a un modelo nuevo: después del último. */
    @Query("select coalesce(max(m.position), -1) + 1 from CatalogModel m where m.shopId = :shopId")
    int nextPosition(UUID shopId);
}
