package com.pedidosautomaticos.api.dto.stats;

/**
 * La opción más pedida de un grupo.
 *
 * @param group el grupo, como "Sabor del pan"
 * @param option la opción, como "Chocolate"
 * @param pieces cuántas piezas la llevaron
 * @param percent qué parte de las piezas del producto la llevaron, de 0 a 100
 */
public record FavoriteOption(String group, String option, long pieces, int percent) {
}
