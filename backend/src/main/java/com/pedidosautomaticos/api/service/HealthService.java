package com.pedidosautomaticos.api.service;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Revisa si la base de datos contesta.
 *
 * @Service le dice a Spring que cree un objeto de esta clase al arrancar (un "bean")
 * y que se lo pase a quien lo pida en su constructor.
 */
@Service
public class HealthService {

    private final JdbcTemplate jdbcTemplate;

    // Spring ve que el constructor pide un JdbcTemplate y le pasa el que creó
    // con los datos de conexión de application.properties. Eso es inyección de dependencias.
    public HealthService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** true si PostgreSQL responde a una consulta mínima. */
    public boolean isDatabaseUp() {
        try {
            Integer one = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return one != null && one == 1;
        } catch (DataAccessException e) {
            // Spring convierte cualquier error de la base (sin conexión, contraseña mala...)
            // en una DataAccessException, sin importar qué base de datos sea.
            return false;
        }
    }
}
