package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.PriceList;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** El id de una lista de precios es el id de su pastelería: findById(shopId). */
public interface PriceListRepository extends JpaRepository<PriceList, UUID> {
}
