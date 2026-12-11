package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.User;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByEmail(String email);

    Optional<User> findByPhone(String phone);

    /** El equipo actual de una pastelería, en el orden en que llegaron. */
    List<User> findByShopIdAndRemovedAtIsNullOrderByCreatedAt(UUID shopId);

    Optional<User> findByIdAndShopIdAndRemovedAtIsNull(UUID id, UUID shopId);

    /** Cuántas dueñas tiene la pastelería: nunca debe llegar a cero. */
    long countByShopIdAndRoleAndRemovedAtIsNull(UUID shopId, Role role);
}
