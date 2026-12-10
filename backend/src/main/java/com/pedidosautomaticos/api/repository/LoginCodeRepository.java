package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.LoginCode;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LoginCodeRepository extends JpaRepository<LoginCode, UUID> {

    Optional<LoginCode> findByContact(String contact);
}
