package com.pedidosautomaticos.api.repository.stats;

/** Cuántas piezas de un producto llevaron una opción, como "Sabor del pan: Chocolate". */
public record OptionChoice(String groupName, String optionName, Long pieces) {
}
