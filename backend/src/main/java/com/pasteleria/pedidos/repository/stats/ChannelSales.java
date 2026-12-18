package com.pasteleria.pedidos.repository.stats;

import com.pasteleria.pedidos.model.Channel;
import java.math.BigDecimal;

/** Los pedidos que llegaron por un canal y cuánto sumaron. */
public record ChannelSales(Channel channel, Long orders, BigDecimal amount) {
}
