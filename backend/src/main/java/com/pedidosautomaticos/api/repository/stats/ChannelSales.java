package com.pedidosautomaticos.api.repository.stats;

import com.pedidosautomaticos.api.model.Channel;
import java.math.BigDecimal;

/** Los pedidos que llegaron por un canal y cuánto sumaron. */
public record ChannelSales(Channel channel, Long orders, BigDecimal amount) {
}
