package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.OrderRequest;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRequestRepository extends JpaRepository<OrderRequest, UUID> {

    List<OrderRequest> findByShopIdOrderByCreatedAtDesc(UUID shopId);

    Optional<OrderRequest> findByIdAndShopId(UUID id, UUID shopId);
}
