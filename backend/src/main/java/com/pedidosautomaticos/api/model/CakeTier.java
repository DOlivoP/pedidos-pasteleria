package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/** Un piso de pastel. No tiene id propio: vive dentro de su pastel (tabla cake_tiers). */
@Embeddable
public class CakeTier {

    @Column(name = "flavor", nullable = false, length = 80)
    private String flavor;

    @Column(name = "filling", nullable = false, length = 80)
    private String filling;

    protected CakeTier() {
    }

    public CakeTier(String flavor, String filling) {
        this.flavor = flavor;
        this.filling = filling;
    }

    public String getFlavor() {
        return flavor;
    }

    public String getFilling() {
        return filling;
    }
}
