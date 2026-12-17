package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.stats.ChannelRow;
import com.pedidosautomaticos.api.dto.stats.CustomerRow;
import com.pedidosautomaticos.api.dto.stats.CustomersDto;
import com.pedidosautomaticos.api.dto.stats.FavoriteOption;
import com.pedidosautomaticos.api.dto.stats.FavoritesDto;
import com.pedidosautomaticos.api.dto.stats.ProductRow;
import com.pedidosautomaticos.api.dto.stats.RequestsDto;
import com.pedidosautomaticos.api.dto.stats.SeriesPoint;
import com.pedidosautomaticos.api.dto.stats.StatsResponse;
import com.pedidosautomaticos.api.dto.stats.TeamRow;
import com.pedidosautomaticos.api.dto.stats.TotalsDto;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.repository.StatsRepository;
import com.pedidosautomaticos.api.repository.stats.BucketSales;
import com.pedidosautomaticos.api.repository.stats.ChannelSales;
import com.pedidosautomaticos.api.repository.stats.CustomerCounts;
import com.pedidosautomaticos.api.repository.stats.OptionChoice;
import com.pedidosautomaticos.api.repository.stats.PersonTotals;
import com.pedidosautomaticos.api.repository.stats.ProductSales;
import com.pedidosautomaticos.api.repository.stats.RequestCounts;
import com.pedidosautomaticos.api.repository.stats.Totals;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import com.pedidosautomaticos.api.security.Roles;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Limit;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Las estadísticas del Resumen. Es el único lugar que las calcula: lo llaman el endpoint de la
 * pestaña y la herramienta sales_summary del MCP.
 *
 * El permiso va aquí y no en el controlador porque el MCP llama al servicio directo, sin pasar
 * por ningún controlador. Spring revisa @PreAuthorize antes de entrar al método, en las dos rutas.
 */
@Service
@Transactional(readOnly = true)
public class StatsService {

    static final int TOP = 5;
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final StatsRepository stats;
    private final ShopService shop;
    private final CurrentUserProvider currentUser;
    private final Clock clock;

    public StatsService(StatsRepository stats, ShopService shop, CurrentUserProvider currentUser, Clock clock) {
        this.stats = stats;
        this.shop = shop;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    /**
     * El resumen del periodo que contiene a {@code date}, en la zona horaria de la pastelería.
     * Sin fecha, el de hoy.
     */
    @PreAuthorize(Roles.OWNER_ONLY)
    public StatsResponse summary(StatsPeriod period, LocalDate date) {
        UUID shopId = currentUser.get().shopId();
        ZoneId zone = shop.timeZone();
        StatsPeriod.Range range = period.around(date != null ? date : LocalDate.now(clock.withZone(zone)));
        StatsPeriod.Range previous = period.before(range);
        Instant from = range.from(zone);
        Instant to = range.to(zone);

        List<ProductSales> topProducts = stats.topProducts(shopId, from, to, Limit.of(TOP));

        return new StatsResponse(
                ApiEnums.toApi(period),
                range.first(),
                range.last(),
                compare(stats.sales(shopId, from, to), stats.sales(shopId, previous.from(zone), previous.to(zone))),
                compare(stats.collected(shopId, from, to), stats.collected(shopId, previous.from(zone), previous.to(zone))),
                series(period, range, zone, shopId),
                topProducts.stream()
                        .map(p -> new ProductRow(p.productName(), p.pieces(), p.amount()))
                        .toList(),
                channels(stats.channels(shopId, from, to)),
                stats.topCustomers(shopId, from, to, Limit.of(TOP)).stream()
                        .map(c -> new CustomerRow(c.name(), c.phone(), c.orders(), c.amount()))
                        .toList(),
                team(stats.createdBy(shopId, from, to), stats.receivedBy(shopId, from, to)),
                favorites(shopId, from, to),
                requests(stats.requests(shopId, from, to)),
                customers(stats.customers(shopId, from, to)));
    }

    /**
     * La opción más pedida de cada grupo para el producto que aparece en más pedidos. Sin ventas no hay
     * producto, y la respuesta va en null.
     *
     * Las opciones llegan de más a menos piezas, así que putIfAbsent se queda con la favorita de
     * cada grupo. Después los grupos se ordenan por su posición promedio en los renglones. Con la
     * más baja, un grupo que a veces se salta (como el sabor cuando no se escoge) haría que el
     * siguiente pareciera ir antes.
     */
    private FavoritesDto favorites(UUID shopId, Instant from, Instant to) {
        List<ProductSales> mostOrdered = stats.mostOrderedProduct(shopId, from, to, Limit.of(1));
        if (mostOrdered.isEmpty()) {
            return null;
        }
        ProductSales top = mostOrdered.get(0);
        List<OptionChoice> choices = stats.optionChoices(shopId, from, to, top.productName());

        Map<String, OptionChoice> favoriteOfGroup = new HashMap<>();
        Map<String, Long> positionSum = new HashMap<>();
        Map<String, Long> times = new HashMap<>();
        for (OptionChoice choice : choices) {
            favoriteOfGroup.putIfAbsent(choice.groupName(), choice);
            positionSum.merge(choice.groupName(), choice.positionSum(), Long::sum);
            times.merge(choice.groupName(), choice.times(), Long::sum);
        }
        Comparator<OptionChoice> byAveragePosition = Comparator
                .comparingDouble((OptionChoice choice) -> (double) positionSum.get(choice.groupName()) / times.get(choice.groupName()))
                .thenComparing(OptionChoice::groupName);

        List<FavoriteOption> options = favoriteOfGroup.values().stream()
                .sorted(byAveragePosition)
                .map(choice -> new FavoriteOption(choice.groupName(), choice.optionName(), choice.pieces(), percent(choice.pieces(), top.pieces())))
                .toList();
        return new FavoritesDto(top.productName(), top.pieces(), options);
    }

    /** Qué parte de {@code total} es {@code part}, de 0 a 100 y redondeado. */
    static int percent(long part, long total) {
        if (total == 0) {
            return 0;
        }
        return BigDecimal.valueOf(part).multiply(HUNDRED).divide(BigDecimal.valueOf(total), 0, RoundingMode.HALF_UP).intValueExact();
    }

    private static RequestsDto requests(RequestCounts counts) {
        long pending = counts.received() - counts.accepted() - counts.rejected();
        return new RequestsDto(counts.received(), counts.accepted(), counts.rejected(), pending);
    }

    private static CustomersDto customers(CustomerCounts counts) {
        return new CustomersDto(counts.getBuyers(), counts.getBuyers() - counts.getRepeaters(), counts.getRepeaters());
    }

    /** "+18 %": cuánto cambió el monto contra el periodo anterior. Sin nada antes, no hay porcentaje. */
    static Integer changePercent(BigDecimal now, BigDecimal before) {
        if (before.signum() == 0) {
            return null;
        }
        return now.subtract(before).multiply(HUNDRED).divide(before, 0, RoundingMode.HALF_UP).intValueExact();
    }

    private static TotalsDto compare(Totals now, Totals before) {
        return new TotalsDto(now.count(), now.amount(), before.count(), before.amount(), changePercent(now.amount(), before.amount()));
    }

    /**
     * Las barras de la gráfica: un día por barra en la semana y el mes, un mes por barra en el año.
     * La base solo regresa los días con ventas; aquí se recorre el periodo completo y se ponen en
     * cero los que faltan, para que la gráfica tenga siempre 7, 28 a 31 o 12 barras.
     */
    private List<SeriesPoint> series(StatsPeriod period, StatsPeriod.Range range, ZoneId zone, UUID shopId) {
        if (period == StatsPeriod.DAY) {
            return List.of();
        }
        boolean byMonth = period == StatsPeriod.YEAR;
        Map<LocalDate, BucketSales> found = stats.salesBy(byMonth ? "month" : "day", zone.getId(), shopId, range.from(zone), range.to(zone))
                .stream()
                .collect(Collectors.toMap(BucketSales::getBucket, Function.identity()));
        List<SeriesPoint> points = new ArrayList<>();
        for (LocalDate date = range.first(); date.isBefore(range.end()); date = byMonth ? date.plusMonths(1) : date.plusDays(1)) {
            BucketSales sales = found.get(date);
            points.add(sales == null
                    ? new SeriesPoint(date, 0, BigDecimal.ZERO)
                    : new SeriesPoint(date, sales.getOrders(), sales.getAmount()));
        }
        return points;
    }

    /** Los cuatro canales siempre, en el mismo orden, aunque alguno no tenga pedidos. */
    private static List<ChannelRow> channels(List<ChannelSales> found) {
        Map<Channel, ChannelSales> byChannel = found.stream().collect(Collectors.toMap(ChannelSales::channel, Function.identity()));
        return Arrays.stream(Channel.values())
                .map(channel -> {
                    ChannelSales sales = byChannel.get(channel);
                    return sales == null
                            ? new ChannelRow(ApiEnums.toApi(channel), 0, BigDecimal.ZERO)
                            : new ChannelRow(ApiEnums.toApi(channel), sales.orders(), sales.amount());
                })
                .toList();
    }

    /**
     * Junta lo que cada persona anotó con lo que cobró. Son dos consultas porque una persona
     * puede cobrar pedidos que anotó alguien más, y viceversa. Se ordena por nombre.
     */
    private static List<TeamRow> team(List<PersonTotals> created, List<PersonTotals> received) {
        Map<UUID, TeamRow> rows = new LinkedHashMap<>();
        for (PersonTotals person : created) {
            rows.put(person.userId(), new TeamRow(person.name(), person.count(), person.amount(), 0, BigDecimal.ZERO));
        }
        for (PersonTotals person : received) {
            TeamRow row = rows.get(person.userId());
            rows.put(person.userId(), row == null
                    ? new TeamRow(person.name(), 0, BigDecimal.ZERO, person.count(), person.amount())
                    : new TeamRow(row.name(), row.ordersCreated(), row.amountCreated(), person.count(), person.amount()));
        }
        return rows.values().stream().sorted(Comparator.comparing(TeamRow::name)).toList();
    }
}
