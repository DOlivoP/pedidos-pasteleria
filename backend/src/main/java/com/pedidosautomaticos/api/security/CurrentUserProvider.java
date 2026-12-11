package com.pedidosautomaticos.api.security;

import java.util.Optional;

/**
 * Responde "¿quién hace esta petición?". Los servicios dependen de esta interfaz y no de una
 * clase concreta. Hoy la implementa JwtCurrentUserProvider, que lee el JWT; en las pruebas se
 * puede reemplazar por un mock sin tocar ningún servicio.
 */
public interface CurrentUserProvider {

    /** Quien hizo la petición. Lanza UnauthorizedException si no hay sesión. */
    CurrentUser get();

    /**
     * Quien hizo la petición, o vacío si no hay sesión. Para las rutas abiertas que responden
     * distinto según quién pregunta, como las fotos.
     */
    Optional<CurrentUser> find();
}
