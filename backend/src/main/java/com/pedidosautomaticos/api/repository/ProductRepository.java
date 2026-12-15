package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Product;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Como en los pedidos, todas las búsquedas piden la pastelería. */
public interface ProductRepository extends JpaRepository<Product, UUID> {

    List<Product> findByShopIdOrderByPosition(UUID shopId);

    List<Product> findByShopIdAndVisibleTrueOrderByPosition(UUID shopId);

    Optional<Product> findByIdAndShopId(UUID id, UUID shopId);

    /** Para el asistente de IA, que pide los productos por su nombre. */
    Optional<Product> findByShopIdAndNameIgnoreCase(UUID shopId, String name);

    /** Si otro producto de la pastelería ya usa ese nombre. Con id null revisa todos. */
    @Query("""
            select count(p) > 0 from Product p
            where p.shopId = :shopId and lower(p.name) = lower(:name) and (:id is null or p.id <> :id)
            """)
    boolean nameTaken(UUID shopId, String name, UUID id);

    /** Si la foto es de un producto visible. Esas fotos las puede ver cualquiera desde el link. */
    boolean existsByPhotoIdAndVisibleTrue(UUID photoId);

    /** El lugar que le toca a un producto nuevo: después del último. */
    @Query("select coalesce(max(p.position), -1) + 1 from Product p where p.shopId = :shopId")
    int nextPosition(UUID shopId);
}
