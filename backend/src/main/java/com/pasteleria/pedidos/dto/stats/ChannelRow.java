package com.pasteleria.pedidos.dto.stats;

import java.math.BigDecimal;

/** @param channel whatsapp, facebook, in-person o link */
public record ChannelRow(String channel, long orders, BigDecimal amount) {
}
