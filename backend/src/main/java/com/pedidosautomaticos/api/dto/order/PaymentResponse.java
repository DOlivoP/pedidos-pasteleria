package com.pedidosautomaticos.api.dto.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record PaymentResponse(UUID id, BigDecimal amount, Instant paidAt, UserSummary receivedBy) {
}
