package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.ConnectionKey;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ConnectionKeyRepository extends JpaRepository<ConnectionKey, UUID> {

    Optional<ConnectionKey> findByUserId(UUID userId);

    /**
     * Busca por el hash y trae a la persona y su pastelería en la misma consulta (JOIN FETCH),
     * porque el filtro las necesita enseguida para saber quién llama.
     */
    @Query("""
            SELECT k FROM ConnectionKey k
            JOIN FETCH k.user u
            JOIN FETCH u.shop
            WHERE k.keyHash = :keyHash
            """)
    Optional<ConnectionKey> findByKeyHash(@Param("keyHash") String keyHash);
}
