package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.exception.InvalidRequestException;
import java.util.Locale;

/**
 * Traduce los enums de Java a los textos que usa el frontend y de regreso:
 * IN_PERSON ↔ "in-person", PENDING ↔ "pending".
 *
 * Los enums de model se quedan con los nombres que guarda la base, y el JSON con los que ya
 * usaba la app. Si un día cambia uno, el otro no se entera.
 */
public final class ApiEnums {

    private ApiEnums() {
    }

    public static String toApi(Enum<?> value) {
        return value.name().toLowerCase(Locale.ROOT).replace('_', '-');
    }

    /**
     * <E extends Enum<E>> es un "genérico": el mismo método sirve para cualquier enum, y
     * regresa el tipo que le pidas. fromApi(Channel.class, "whatsapp") regresa un Channel.
     */
    public static <E extends Enum<E>> E fromApi(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, value.toUpperCase(Locale.ROOT).replace('-', '_'));
        } catch (IllegalArgumentException e) {
            throw new InvalidRequestException("No se reconoce " + field + ": \"" + value + "\".");
        }
    }
}
