package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Photo;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PhotoRepository extends JpaRepository<Photo, UUID> {

    Optional<Photo> findByIdAndShopId(UUID id, UUID shopId);

    /** Las fotos que nadie usa desde antes de cierto momento, de la más vieja a la más nueva. */
    List<Photo> findByAttachedFalseAndCreatedAtBeforeOrderByCreatedAt(Instant before, Limit limit);
}
