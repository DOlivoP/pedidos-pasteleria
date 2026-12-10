package com.pedidosautomaticos.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * La lista de precios de una pastelería. Hay una por pastelería, así que su id es el de la
 * pastelería y no uno propio.
 */
@Entity
@Table(name = "price_lists")
public class PriceList {

    @Id
    @Column(name = "shop_id")
    private UUID shopId;

    @Column(name = "cake_round", nullable = false, precision = 10, scale = 2)
    private BigDecimal cakeRound;

    @Column(name = "cake_sheet", nullable = false, precision = 10, scale = 2)
    private BigDecimal cakeSheet;

    @Column(name = "extra_tier", nullable = false, precision = 10, scale = 2)
    private BigDecimal extraTier;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal cupcake;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal individual;

    @Column(name = "decoration_simple", nullable = false, precision = 10, scale = 2)
    private BigDecimal decorationSimple;

    @Column(name = "decoration_medium", nullable = false, precision = 10, scale = 2)
    private BigDecimal decorationMedium;

    @Column(name = "decoration_elaborate", nullable = false, precision = 10, scale = 2)
    private BigDecimal decorationElaborate;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal delivery;

    /**
     * Sabores, rellenos y extras juntos, en la tabla price_options. @ElementCollection guarda una
     * lista de objetos sin id propio; @OrderColumn guarda la posición de cada uno en la columna
     * position, para que regresen en el mismo orden.
     */
    @ElementCollection
    @CollectionTable(name = "price_options", joinColumns = @JoinColumn(name = "shop_id"))
    @OrderColumn(name = "position")
    private List<PriceOption> options = new ArrayList<>();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PriceList() {
    }

    public PriceList(UUID shopId) {
        this.shopId = shopId;
    }

    /** Los precios con que empieza una pastelería. Son los mismos que usa el modo muestra de la app. */
    public static PriceList defaults(UUID shopId) {
        PriceList list = new PriceList(shopId);
        list.replace(
                money(45), money(40), money(250), money(30), money(60),
                money(0), money(200), money(450), money(80),
                List.of(
                        flavor("Vainilla", 0), flavor("Chocolate", 0), flavor("Red velvet", 5),
                        flavor("Tres leches", 8), flavor("Zanahoria", 5),
                        filling("Fresa", 0), filling("Cajeta", 0), filling("Durazno", 3), filling("Mango", 4),
                        filling("Queso crema", 5), filling("Nuez", 6), filling("Nutella", 8),
                        extra("Topper", 80), extra("Letrero de chocolate", 60), extra("Flores naturales", 150),
                        extra("Figura de fondant", 120), extra("Velas", 30)),
                Instant.EPOCH);
        return list;
    }

    /** Cambia la lista completa. La app siempre manda todos los precios juntos. */
    public void replace(
            BigDecimal cakeRound, BigDecimal cakeSheet, BigDecimal extraTier, BigDecimal cupcake, BigDecimal individual,
            BigDecimal decorationSimple, BigDecimal decorationMedium, BigDecimal decorationElaborate, BigDecimal delivery,
            List<PriceOption> options, Instant now) {
        this.cakeRound = cakeRound;
        this.cakeSheet = cakeSheet;
        this.extraTier = extraTier;
        this.cupcake = cupcake;
        this.individual = individual;
        this.decorationSimple = decorationSimple;
        this.decorationMedium = decorationMedium;
        this.decorationElaborate = decorationElaborate;
        this.delivery = delivery;
        // Se cambia el contenido de la misma lista: Hibernate la está vigilando para saber qué filas cambiar.
        this.options.clear();
        this.options.addAll(options);
        this.updatedAt = now;
    }

    public BigDecimal cakePerPerson(CakeShape shape) {
        return shape == CakeShape.ROUND ? cakeRound : cakeSheet;
    }

    public BigDecimal decoration(DecorationLevel level) {
        return switch (level) {
            case SIMPLE -> decorationSimple;
            case MEDIUM -> decorationMedium;
            case ELABORATE -> decorationElaborate;
        };
    }

    public List<PriceOption> options(PriceOptionKind kind) {
        return options.stream().filter(option -> option.kind() == kind).toList();
    }

    public UUID getShopId() {
        return shopId;
    }

    public BigDecimal getCakeRound() {
        return cakeRound;
    }

    public BigDecimal getCakeSheet() {
        return cakeSheet;
    }

    public BigDecimal getExtraTier() {
        return extraTier;
    }

    public BigDecimal getCupcake() {
        return cupcake;
    }

    public BigDecimal getIndividual() {
        return individual;
    }

    public BigDecimal getDelivery() {
        return delivery;
    }

    private static BigDecimal money(int pesos) {
        return BigDecimal.valueOf(pesos);
    }

    private static PriceOption flavor(String name, int extra) {
        return new PriceOption(PriceOptionKind.FLAVOR, name, money(extra));
    }

    private static PriceOption filling(String name, int extra) {
        return new PriceOption(PriceOptionKind.FILLING, name, money(extra));
    }

    private static PriceOption extra(String name, int price) {
        return new PriceOption(PriceOptionKind.EXTRA, name, money(price));
    }
}
