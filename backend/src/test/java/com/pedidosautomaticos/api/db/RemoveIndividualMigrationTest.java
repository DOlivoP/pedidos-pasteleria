package com.pedidosautomaticos.api.db;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * La migración V9 borra datos en producción, así que se prueba con datos de verdad: la base se
 * lleva hasta V8, se llena con pedidos, solicitudes y modelos que tienen individuales y
 * decoración, y después se corre V9.
 *
 * No levanta Spring: solo PostgreSQL, Flyway y SQL directo con JdbcTemplate.
 */
@Testcontainers
class RemoveIndividualMigrationTest {

    @Container
    static final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    private final UUID shop = UUID.randomUUID();
    private final UUID user = UUID.randomUUID();
    private JdbcTemplate db;
    private DriverManagerDataSource dataSource;

    @BeforeEach
    void migrateToV8() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        db = new JdbcTemplate(dataSource);
        // Cada prueba empieza con la base vacía.
        Flyway.configure().dataSource(dataSource).cleanDisabled(false).load().clean();
        flyway("8").migrate();

        db.update("INSERT INTO shops (id, name, slug) VALUES (?, 'Doña Lupe', 'dona-lupe')", shop);
        db.update("INSERT INTO users (id, shop_id, name, email, role) VALUES (?, ?, 'Ana', 'ana@ejemplo.com', 'OWNER')", user, shop);
    }

    @Test
    void borraLosPedidosQueSoloTeniaIndividualesConSuSolicitudYLiberaSusFotos() {
        UUID onlyIndividual = order("SIMPLE");
        individual(onlyIndividual, 0);
        UUID orderPhoto = photo();
        db.update("INSERT INTO order_photos (order_id, position, photo_id, kind) VALUES (?, 0, ?, 'REFERENCE')", onlyIndividual, orderPhoto);
        UUID requestPhoto = photo();
        UUID accepted = request("[{\"kind\": \"individual\", \"quantity\": 4, \"flavor\": \"Zanahoria\", \"filling\": \"\"}]", requestPhoto);
        db.update("UPDATE order_requests SET status = 'ACCEPTED', reviewed_by = ?, reviewed_at = now(), order_id = ? WHERE id = ?",
                user, onlyIndividual, accepted);

        UUID mixed = order("ELABORATE");
        cake(mixed, 0);
        individual(mixed, 1);
        UUID mixedPhoto = photo();
        db.update("INSERT INTO order_photos (order_id, position, photo_id, kind) VALUES (?, 0, ?, 'REFERENCE')", mixed, mixedPhoto);

        flyway(null).migrate();

        assertThat(count("SELECT count(*) FROM orders WHERE id = ?", onlyIndividual)).isZero();
        assertThat(count("SELECT count(*) FROM order_requests WHERE id = ?", accepted)).isZero();
        assertThat(attached(orderPhoto)).isFalse();
        assertThat(attached(requestPhoto)).isFalse();

        // El pedido con pastel se queda, solo sin el individual, y su foto sigue en uso.
        assertThat(db.queryForList("SELECT kind FROM order_items WHERE order_id = ?", String.class, mixed)).containsExactly("CAKE");
        assertThat(attached(mixedPhoto)).isTrue();
    }

    @Test
    void quitaLosIndividualesYLaDecoracionDelJsonDeSolicitudesYModelos() {
        String cakeJson = "{\"kind\": \"cake\", \"people\": 20, \"shape\": \"round\", \"tiers\": [{\"flavor\": \"Vainilla\", \"filling\": \"\"}]}";
        String individualJson = "{\"kind\": \"individual\", \"quantity\": 4, \"flavor\": \"Zanahoria\", \"filling\": \"\"}";

        UUID emptyPhoto = photo();
        UUID onlyIndividual = request("[" + individualJson + "]", emptyPhoto);
        UUID mixed = request("[" + cakeJson + ", " + individualJson + "]", null);

        UUID modelPhoto = photo();
        UUID onlyIndividualModel = model("[" + individualJson + "]", modelPhoto, 0);
        UUID mixedModel = model("[" + cakeJson + ", " + individualJson + "]", photo(), 1);

        flyway(null).migrate();

        assertThat(count("SELECT count(*) FROM order_requests WHERE id = ?", onlyIndividual)).isZero();
        assertThat(attached(emptyPhoto)).isFalse();
        assertThat(db.queryForObject("SELECT content -> 'items' ->> 0 FROM order_requests WHERE id = ?", String.class, mixed)).contains("\"cake\"");
        assertThat(db.queryForObject("SELECT jsonb_array_length(content -> 'items') FROM order_requests WHERE id = ?", Integer.class, mixed)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT content -> 'decoration' IS NULL FROM order_requests WHERE id = ?", Boolean.class, mixed)).isTrue();

        assertThat(count("SELECT count(*) FROM catalog_models WHERE id = ?", onlyIndividualModel)).isZero();
        assertThat(attached(modelPhoto)).isFalse();
        assertThat(db.queryForObject("SELECT jsonb_array_length(content -> 'items') FROM catalog_models WHERE id = ?", Integer.class, mixedModel)).isEqualTo(1);
    }

    @Test
    void quitaLasColumnasYYaNoAceptaIndividuales() {
        flyway(null).migrate();

        List<String> columns = db.queryForList("""
                SELECT table_name || '.' || column_name FROM information_schema.columns
                WHERE table_name IN ('orders', 'catalog_models', 'price_lists')
                """, String.class);
        assertThat(columns).doesNotContain(
                "orders.decoration", "catalog_models.decoration", "price_lists.individual",
                "price_lists.decoration_simple", "price_lists.decoration_medium", "price_lists.decoration_elaborate");

        UUID order = db.queryForObject("""
                INSERT INTO orders (id, shop_id, customer_name, customer_phone, channel, delivery_at, delivery_method, total_price, created_by)
                VALUES (gen_random_uuid(), ?, 'Lucía', '55', 'WHATSAPP', now(), 'PICKUP', 100, ?) RETURNING id
                """, UUID.class, shop, user);
        // Lo frenan las dos reglas de V9; PostgreSQL reporta la primera que revisa.
        assertThatThrownBy(() -> individual(order, 0)).hasMessageContaining("violates check constraint");
    }

    private Flyway flyway(String target) {
        var config = Flyway.configure().dataSource(dataSource);
        return (target == null ? config : config.target(target)).load();
    }

    private UUID order(String decoration) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO orders (id, shop_id, customer_name, customer_phone, channel, decoration, delivery_at, delivery_method, total_price, created_by)
                VALUES (?, ?, 'Lucía', '55 1122 3344', 'WHATSAPP', ?, now(), 'PICKUP', 500, ?)
                """, id, shop, decoration, user);
        return id;
    }

    private void cake(UUID order, int position) {
        db.update("INSERT INTO order_items (id, order_id, position, kind, people, shape) VALUES (?, ?, ?, 'CAKE', 20, 'ROUND')",
                UUID.randomUUID(), order, position);
    }

    private void individual(UUID order, int position) {
        db.update("""
                INSERT INTO order_items (id, order_id, position, kind, quantity, flavor, filling)
                VALUES (?, ?, ?, 'INDIVIDUAL', 6, 'Zanahoria', '')
                """, UUID.randomUUID(), order, position);
    }

    private UUID photo() {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO photos (id, shop_id, storage_key, content_type, size_bytes, attached) VALUES (?, ?, ?, 'image/jpeg', 10, true)",
                id, shop, "shops/" + id);
        return id;
    }

    private UUID request(String items, UUID photo) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO order_requests (id, shop_id, customer_name, customer_phone, delivery_at, estimated_price, content, reference_photo_id)
                VALUES (?, ?, 'Bruno', '55 4567 1290', now(), 300, ?::jsonb, ?)
                """, id, shop, "{\"items\": " + items + ", \"decoration\": \"simple\", \"extras\": [], \"design\": \"\", \"delivery\": {\"method\": \"pickup\"}}", photo);
        return id;
    }

    private UUID model(String items, UUID photo, int position) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO catalog_models (id, shop_id, name, description, photo_id, decoration, content, visible, position)
                VALUES (?, ?, 'Modelo', '', ?, 'MEDIUM', ?::jsonb, true, ?)
                """, id, shop, photo, "{\"items\": " + items + ", \"extras\": []}", position);
        return id;
    }

    private boolean attached(UUID photo) {
        return Boolean.TRUE.equals(db.queryForObject("SELECT attached FROM photos WHERE id = ?", Boolean.class, photo));
    }

    private int count(String sql, Object... args) {
        Integer n = db.queryForObject(sql, Integer.class, args);
        return n == null ? 0 : n;
    }
}
