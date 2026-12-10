package com.pedidosautomaticos.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CupcakeDto;
import com.pedidosautomaticos.api.dto.order.IndividualDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import com.pedidosautomaticos.api.dto.order.TierDto;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.PriceList;
import com.pedidosautomaticos.api.model.PriceOption;
import com.pedidosautomaticos.api.model.PriceOptionKind;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Los mismos casos que frontend/src/utils/quote.test.ts, con la misma lista de ejemplo. Si las
 * dos pruebas pasan, la app y la API sugieren el mismo precio.
 */
class QuoteCalculatorTest {

    private final PriceList prices = PriceList.defaults(UUID.randomUUID());

    private BigDecimal total(List<OrderItemDto> items) {
        return QuoteCalculator.quote(items, DecorationLevel.SIMPLE, List.of(), false, prices).total();
    }

    private static CakeDto cake(int people, String shape, TierDto... tiers) {
        return new CakeDto(people, shape, List.of(tiers));
    }

    @Test
    void cobraElPastelPorPersonaSegunLaForma() {
        assertThat(total(List.of(cake(20, "round", new TierDto("Vainilla", "Fresa"))))).isEqualByComparingTo("900");
        assertThat(total(List.of(cake(20, "sheet", new TierDto("Vainilla", "Fresa"))))).isEqualByComparingTo("800");
    }

    @Test
    void sumaElCargoDeSaborYRellenoPorPersona() {
        QuoteCalculator.Quote quote = QuoteCalculator.quote(
                List.of(cake(20, "round", new TierDto("tres LECHES", "Nutella"))), DecorationLevel.SIMPLE, List.of(), false, prices);

        assertThat(quote.lines()).extracting(QuoteCalculator.Line::label)
                .containsExactly("Pastel redondo para 20", "Sabor: Tres leches", "Relleno: Nutella");
        assertThat(quote.total()).isEqualByComparingTo(String.valueOf(20 * 45 + 20 * 8 + 20 * 8));
    }

    @Test
    void reparteLasPersonasEntreLosPisosParaElCargoDeSabor() {
        BigDecimal total = total(List.of(cake(40, "round", new TierDto("Tres leches", "Fresa"), new TierDto("Vainilla", "Fresa"))));
        // 40 personas, 1 piso extra, y tres leches solo en la mitad del pastel.
        assertThat(total).isEqualByComparingTo(String.valueOf(40 * 45 + 250 + 20 * 8));
    }

    @Test
    void cobraCupcakesEIndividualesPorPieza() {
        BigDecimal total = total(List.of(new CupcakeDto(24, "Chocolate", "Cajeta"), new IndividualDto(6, "Red velvet", "")));
        assertThat(total).isEqualByComparingTo(String.valueOf(24 * 30 + 6 * 60 + 6 * 5));
    }

    @Test
    void sumaDecoracionExtrasYEnvio() {
        BigDecimal total = QuoteCalculator.quote(
                List.of(new CupcakeDto(12, "", "")), DecorationLevel.MEDIUM, List.of("Topper", "Velas"), true, prices).total();
        assertThat(total).isEqualByComparingTo(String.valueOf(12 * 30 + 200 + 80 + 30 + 80));
    }

    @Test
    void noCobraUnSaborOExtraQueNoEstaEnLaLista() {
        BigDecimal total = QuoteCalculator.quote(
                List.of(new CupcakeDto(10, "Pistache", "")), DecorationLevel.SIMPLE, List.of("Piñata"), false, prices).total();
        assertThat(total).isEqualByComparingTo("300");
    }

    @Test
    void encuentraElNombreSinImportarAcentosNiMayusculas() {
        List<PriceOption> options = List.of(new PriceOption(PriceOptionKind.FLAVOR, "Limón", BigDecimal.TWO));
        assertThat(QuoteCalculator.find(options, " limon ")).isPresent();
        assertThat(QuoteCalculator.find(options, "")).isEmpty();
    }
}
