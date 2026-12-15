package com.pedidosautomaticos.api.db;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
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
 * La migración V13 convierte la lista de precios en productos y pasa los pedidos, las solicitudes
 * y los modelos al formato nuevo. Se prueba con datos del formato anterior: la base se lleva
 * hasta V12, se llena y después se corre V13.
 */
@Testcontainers
class ProductMigrationTest {

    @Container
    static final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    private final UUID shop = UUID.randomUUID();
    private final UUID user = UUID.randomUUID();
    private JdbcTemplate db;
    private DriverManagerDataSource dataSource;

    @BeforeEach
    void migrateToV12() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        db = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).cleanDisabled(false).load().clean();
        flyway("12").migrate();

        db.update("INSERT INTO shops (id, name, slug) VALUES (?, 'Doña Lupe', 'dona-lupe')", shop);
        db.update("INSERT INTO users (id, shop_id, name, email, role) VALUES (?, ?, 'Ana', 'ana@ejemplo.com', 'OWNER')", user, shop);
    }

    @Test
    void convierteLaListaDePreciosEnProductos() {
        priceList(50, 42, 35, 100);
        priceOption(0, "FLAVOR", "Chocolate", 6);
        priceOption(1, "FILLING", "Nutella", 9);
        priceOption(2, "EXTRA", "Velas", 25);

        flyway(null).migrate();

        assertThat(db.queryForList("SELECT name FROM products WHERE shop_id = ? ORDER BY position", String.class, shop))
                .containsExactly("Pastel redondo", "Pastel de plancha", "Cupcakes");
        assertThat(db.queryForObject("SELECT delivery_fee FROM shops WHERE id = ?", BigDecimal.class, shop)).isEqualByComparingTo("100");

        // El tamaño define el precio: 20 personas a $50 por persona.
        assertThat(optionPrice("Pastel redondo", "Tamaño", "20 personas")).isEqualByComparingTo("1000");
        assertThat(optionPrice("Pastel de plancha", "Tamaño", "20 personas")).isEqualByComparingTo("840");
        // En el pastel el recargo dependía del tamaño y queda en cero; en los cupcakes es por pieza.
        assertThat(optionPrice("Pastel redondo", "Sabor del pan", "Chocolate")).isEqualByComparingTo("0");
        assertThat(optionPrice("Cupcakes", "Relleno", "Nutella")).isEqualByComparingTo("9");
        assertThat(optionPrice("Pastel redondo", "Extras", "Velas")).isEqualByComparingTo("25");
        assertThat(db.queryForObject("SELECT base_price FROM products WHERE shop_id = ? AND name = 'Cupcakes'", BigDecimal.class, shop))
                .isEqualByComparingTo("35");

        List<String> tables = db.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);
        assertThat(tables).doesNotContain("price_lists", "price_options", "order_items", "cake_tiers", "order_extras");
    }

    @Test
    void unaPasteleriaSinListaRecibeLosPreciosDeEjemplo() {
        flyway(null).migrate();

        assertThat(optionPrice("Pastel redondo", "Tamaño", "10 personas")).isEqualByComparingTo("450");
        assertThat(optionPrice("Cupcakes", "Sabor", "Red velvet")).isEqualByComparingTo("5");
        assertThat(optionPrice("Pastel redondo", "Extras", "Topper")).isEqualByComparingTo("80");
    }

    @Test
    void pasaLosProductosDeCadaPedidoARenglones() {
        UUID order = order();
        UUID cake = item(order, 0, "CAKE", 20, "ROUND", null, null, null);
        tier(cake, 0, "Vainilla", "Fresa");
        UUID tiered = item(order, 1, "CAKE", 60, "SHEET", null, null, null);
        tier(tiered, 0, "Chocolate", "Nutella");
        tier(tiered, 1, "Vainilla", "");
        UUID cupcakes = item(order, 2, "CUPCAKE", null, null, 24, "Chocolate", "");
        db.update("INSERT INTO order_extras (order_id, position, name) VALUES (?, 0, 'Velas')", order);

        flyway(null).migrate();

        List<Map<String, Object>> lines = db.queryForList(
                "SELECT product_name, quantity, unit_price FROM order_lines WHERE order_id = ? ORDER BY position", order);
        assertThat(lines).extracting(line -> line.get("product_name")).containsExactly("Pastel redondo", "Pastel de plancha", "Cupcakes");
        assertThat(lines).extracting(line -> line.get("quantity")).containsExactly(1, 1, 24);
        assertThat(lines).allSatisfy(line -> assertThat(line.get("unit_price")).isNull());

        assertThat(options(cake)).containsExactly("Tamaño: 20 personas", "Sabor del pan: Vainilla", "Relleno: Fresa", "Extras: Velas");
        assertThat(options(tiered)).containsExactly(
                "Tamaño: 60 personas", "Piso 1, sabor: Chocolate", "Piso 1, relleno: Nutella", "Piso 2, sabor: Vainilla");
        assertThat(options(cupcakes)).containsExactly("Sabor: Chocolate");

        // Las opciones reconocidas apuntan a la opción del producto; 60 personas no está en la lista.
        assertThat(db.queryForObject(
                "SELECT count(*) FROM order_line_options WHERE line_id = ? AND option_id IS NOT NULL", Integer.class, cake)).isEqualTo(4);
        assertThat(db.queryForObject(
                "SELECT count(*) FROM order_line_options WHERE line_id = ? AND option_id IS NOT NULL", Integer.class, tiered)).isZero();
    }

    @Test
    void pasaLasSolicitudesYLosModelosAlFormatoNuevo() {
        UUID request = UUID.randomUUID();
        db.update("""
                INSERT INTO order_requests (id, shop_id, customer_name, customer_phone, delivery_at, estimated_price, content)
                VALUES (?, ?, 'Bruno', '55 4567 1290', now(), 300, ?::jsonb)
                """, request, shop, """
                {"items": [{"kind": "cupcake", "quantity": 12, "flavor": "Vainilla", "filling": "Cajeta"}],
                 "extras": ["Topper"], "design": "Azul", "delivery": {"method": "pickup"}}
                """);
        UUID photo = UUID.randomUUID();
        db.update("INSERT INTO photos (id, shop_id, storage_key, content_type, size_bytes, attached) VALUES (?, ?, ?, 'image/jpeg', 10, true)",
                photo, shop, "shops/" + photo);
        UUID model = UUID.randomUUID();
        db.update("""
                INSERT INTO catalog_models (id, shop_id, name, description, photo_id, content, visible, position)
                VALUES (?, ?, 'Flores', '', ?, ?::jsonb, true, 0)
                """, model, shop, photo, """
                {"items": [{"kind": "cake", "people": 20, "shape": "round", "tiers": [{"flavor": "Chocolate", "filling": "Fresa"}]}],
                 "extras": ["Velas"]}
                """);

        flyway(null).migrate();

        String line = "content -> 'lines' -> 0";
        assertThat(db.queryForObject("SELECT " + line + " ->> 'productName' FROM order_requests WHERE id = ?", String.class, request))
                .isEqualTo("Cupcakes");
        assertThat(db.queryForObject("SELECT (" + line + " ->> 'quantity')::int FROM order_requests WHERE id = ?", Integer.class, request))
                .isEqualTo(12);
        assertThat(db.queryForList("""
                SELECT o ->> 'group' || ': ' || (o ->> 'name')
                FROM order_requests, jsonb_array_elements(content -> 'lines' -> 0 -> 'options') AS o
                WHERE id = ?
                """, String.class, request)).containsExactly("Sabor: Vainilla", "Relleno: Cajeta", "Extras: Topper");
        assertThat(db.queryForObject("SELECT content ->> 'design' FROM order_requests WHERE id = ?", String.class, request)).isEqualTo("Azul");

        assertThat(db.queryForObject("""
                SELECT p.name FROM catalog_models m JOIN products p ON p.id = m.product_id WHERE m.id = ?
                """, String.class, model)).isEqualTo("Pastel redondo");
        // Tamaño, sabor y relleno; los extras eran de los pasteles, así que Velas también se reconoce.
        assertThat(db.queryForList("""
                SELECT o.name
                FROM catalog_models m
                CROSS JOIN LATERAL jsonb_array_elements_text(m.option_ids) WITH ORDINALITY AS chosen (option_id, n)
                JOIN product_options o ON o.id = chosen.option_id::uuid
                WHERE m.id = ?
                ORDER BY chosen.n
                """, String.class, model)).containsExactly("20 personas", "Chocolate", "Fresa", "Velas");
    }

    private Flyway flyway(String target) {
        var config = Flyway.configure().dataSource(dataSource);
        return (target == null ? config : config.target(target)).load();
    }

    private void priceList(int round, int sheet, int cupcake, int delivery) {
        db.update("INSERT INTO price_lists (shop_id, cake_round, cake_sheet, extra_tier, cupcake, delivery) VALUES (?, ?, ?, 250, ?, ?)",
                shop, round, sheet, cupcake, delivery);
    }

    private void priceOption(int position, String kind, String name, int amount) {
        db.update("INSERT INTO price_options (shop_id, position, kind, name, amount) VALUES (?, ?, ?, ?, ?)",
                shop, position, kind, name, amount);
    }

    private BigDecimal optionPrice(String product, String group, String option) {
        return db.queryForObject("""
                SELECT o.price FROM product_options o
                JOIN option_groups g ON g.id = o.group_id
                JOIN products p ON p.id = g.product_id
                WHERE p.shop_id = ? AND p.name = ? AND g.name = ? AND o.name = ?
                """, BigDecimal.class, shop, product, group, option);
    }

    private UUID order() {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO orders (id, shop_id, customer_name, customer_phone, channel, delivery_at, delivery_method, total_price, created_by)
                VALUES (?, ?, 'Lucía', '55 1122 3344', 'WHATSAPP', now(), 'PICKUP', 500, ?)
                """, id, shop, user);
        return id;
    }

    private UUID item(UUID order, int position, String kind, Integer people, String shape, Integer quantity, String flavor, String filling) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO order_items (id, order_id, position, kind, people, shape, quantity, flavor, filling)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, order, position, kind, people, shape, quantity, flavor, filling);
        return id;
    }

    private void tier(UUID item, int position, String flavor, String filling) {
        db.update("INSERT INTO cake_tiers (item_id, position, flavor, filling) VALUES (?, ?, ?, ?)", item, position, flavor, filling);
    }

    private List<String> options(UUID line) {
        return db.queryForList(
                "SELECT group_name || ': ' || option_name FROM order_line_options WHERE line_id = ? ORDER BY position", String.class, line);
    }
}
