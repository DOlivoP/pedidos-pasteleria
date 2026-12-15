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
 * La migración V12 cambia el color de cada pastelería por una paleta y borra la columna del
 * color, así que se prueba con pastelerías que ya tenían un color guardado: la base se lleva
 * hasta V11, se crean las pastelerías y después se corre V12.
 */
@Testcontainers
class PaletteMigrationTest {

    @Container
    static final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    private JdbcTemplate db;
    private DriverManagerDataSource dataSource;

    @BeforeEach
    void migrateToV11() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        db = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).cleanDisabled(false).load().clean();
        flyway("11").migrate();
    }

    @Test
    void cadaColorPasaALaPaletaDeSuTono() {
        UUID verde = shop("verde", "#15803d");
        UUID azul = shop("azul", "#1d4ed8");
        UUID morado = shop("morado", "#6d28d9");
        UUID rosa = shop("rosa", "#be185d");
        UUID vino = shop("vino", "#9f1239");
        UUID naranja = shop("naranja", "#c2410c");
        UUID cafe = shop("cafe", "#92400e");

        flyway(null).migrate();

        assertThat(palette(verde)).isEqualTo("PISTACHE");
        assertThat(palette(azul)).isEqualTo("MORA");
        assertThat(palette(morado)).isEqualTo("MORA");
        assertThat(palette(rosa)).isEqualTo("FRESA");
        assertThat(palette(vino)).isEqualTo("FRESA");
        assertThat(palette(naranja)).isEqualTo("CARAMELO");
        assertThat(palette(cafe)).isEqualTo("CARAMELO");
    }

    @Test
    void elColorPorDefectoYUnoFueraDeLaListaQuedanEnFresa() {
        UUID porDefecto = shop("por-defecto", "#0f766e");
        UUID otro = shop("otro", "#123456");

        flyway(null).migrate();

        assertThat(palette(porDefecto)).isEqualTo("FRESA");
        assertThat(palette(otro)).isEqualTo("FRESA");
    }

    @Test
    void quitaLaColumnaDelColorYSoloAceptaLasCuatroPaletas() {
        flyway(null).migrate();

        List<String> columns = db.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'shops'", String.class);
        assertThat(columns).contains("palette").doesNotContain("primary_color");

        // Una pastelería nueva recibe Fresa sin que nadie lo diga.
        UUID nueva = UUID.randomUUID();
        db.update("INSERT INTO shops (id, name, slug) VALUES (?, 'Nueva', 'nueva')", nueva);
        assertThat(palette(nueva)).isEqualTo("FRESA");

        assertThatThrownBy(() -> db.update("UPDATE shops SET palette = 'LIMON' WHERE id = ?", nueva))
                .hasMessageContaining("shops_palette_valid");
    }

    private Flyway flyway(String target) {
        var config = Flyway.configure().dataSource(dataSource);
        return (target == null ? config : config.target(target)).load();
    }

    private UUID shop(String slug, String color) {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO shops (id, name, slug, primary_color) VALUES (?, 'Pastelería', ?, ?)", id, slug, color);
        return id;
    }

    private String palette(UUID shop) {
        return db.queryForObject("SELECT palette FROM shops WHERE id = ?", String.class, shop);
    }
}
