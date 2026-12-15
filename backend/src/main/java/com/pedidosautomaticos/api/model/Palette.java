package com.pedidosautomaticos.api.model;

/**
 * Las paletas de colores que puede escoger una pastelería. Cada una define en la app el fondo,
 * las tarjetas, el texto, los botones y los colores de los estados de pago, y todas pasan el
 * contraste AA porque se midieron al diseñarlas. La API solo guarda cuál es; los colores viven
 * en el frontend (src/config/palettes.ts).
 *
 * En la base se guarda el nombre ("FRESA") y en el JSON va en minúsculas ("fresa"), igual que
 * los demás enums (ApiEnums).
 */
public enum Palette {
    FRESA,
    PISTACHE,
    MORA,
    CARAMELO;

    /** La que recibe una pastelería nueva. */
    public static final Palette DEFAULT = FRESA;
}
