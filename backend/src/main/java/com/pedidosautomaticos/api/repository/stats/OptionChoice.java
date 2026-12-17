package com.pedidosautomaticos.api.repository.stats;

/**
 * Cuántas piezas de un producto llevaron una opción, como "Sabor del pan: Chocolate".
 *
 * @param positionSum la suma de las posiciones que tuvo la opción en cada renglón
 * @param times cuántas veces se escogió. Con positionSum da su posición promedio
 */
public record OptionChoice(String groupName, String optionName, Long pieces, Long positionSum, Long times) {
}
