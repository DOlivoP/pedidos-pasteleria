package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.util.List;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Borra una pastelería con todo lo suyo: pedidos, pagos, solicitudes, catálogo, precios, fotos,
 * equipo, llaves de conexión y códigos de entrada pendientes.
 *
 * A diferencia de quitar a alguien del equipo, aquí no queda nada: si nadie de la pastelería
 * sigue, nadie necesita su historial, y los datos de sus clientes no tienen por qué quedarse.
 *
 * Se usa SQL directo en lugar de cargar cada entidad y borrarla con JPA. Con JPA habría que traer
 * a memoria cada pedido con sus productos y fotos solo para borrarlo; aquí cada tabla se vacía
 * con una sola sentencia. Todo pasa en una transacción: si una sentencia falla, no se borra nada.
 */
@Service
public class ShopDeletionService {

    private final JdbcTemplate jdbc;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;

    public ShopDeletionService(JdbcTemplate jdbc, CurrentUserProvider currentUser, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.currentUser = currentUser;
        this.events = events;
    }

    /** Borra la pastelería de quien hace la petición. Quién puede hacerlo lo revisa el controlador. */
    @Transactional
    public void deleteMine() {
        delete(currentUser.get().shopId());
    }

    /**
     * El orden importa: una fila no se puede borrar mientras otra la apunte con una llave foránea.
     * Primero van las tablas que apuntan a otras, y al final la pastelería.
     */
    void delete(UUID shopId) {
        // Las rutas de los archivos se leen antes de borrar las filas que las guardan.
        List<String> fileKeys = jdbc.queryForList("SELECT storage_key FROM photos WHERE shop_id = ?", String.class, shopId);

        // El logo es una foto, y la pastelería la apunta.
        jdbc.update("UPDATE shops SET logo_photo_id = NULL WHERE id = ?", shopId);
        // Las solicitudes apuntan a fotos, pedidos y personas.
        jdbc.update("DELETE FROM order_requests WHERE shop_id = ?", shopId);
        jdbc.update("DELETE FROM catalog_models WHERE shop_id = ?", shopId);
        // ON DELETE CASCADE se lleva renglones, opciones escogidas, pagos y fotos de cada pedido.
        jdbc.update("DELETE FROM orders WHERE shop_id = ?", shopId);
        // Después de los modelos, que apuntan a los productos, y antes de las fotos, a las que
        // apuntan ellos. ON DELETE CASCADE se lleva sus grupos y opciones.
        jdbc.update("DELETE FROM products WHERE shop_id = ?", shopId);
        jdbc.update("DELETE FROM photos WHERE shop_id = ?", shopId);
        // Los códigos se guardan por correo, no por persona. Un código pendiente ya no serviría
        // de nada, pero tampoco tiene por qué quedarse.
        jdbc.update("DELETE FROM login_codes WHERE email IN (SELECT email FROM users WHERE shop_id = ?)", shopId);
        // ON DELETE CASCADE se lleva las llaves de conexión de cada persona.
        jdbc.update("DELETE FROM users WHERE shop_id = ?", shopId);
        jdbc.update("DELETE FROM shops WHERE id = ?", shopId);

        // Los archivos se borran hasta que la transacción se confirma, con el mismo aviso que usa
        // PhotoService al descartar una foto. Si algo fallara antes, las fotos siguen completas.
        fileKeys.forEach(key -> events.publishEvent(new PhotoFileEvents.Discarded(key)));
    }
}
