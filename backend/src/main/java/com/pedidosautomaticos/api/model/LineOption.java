package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Una opción escogida en un renglón del pedido, copiada del producto. No tiene id propio: vive
 * dentro de su renglón, en la tabla order_line_options.
 */
@Embeddable
public class LineOption {

    /** La opción del producto de la que salió. Puede ya no existir; por eso no tiene llave foránea. */
    @Column(name = "option_id")
    private UUID optionId;

    @Column(name = "group_name", nullable = false, length = 60)
    private String groupName;

    @Column(name = "option_name", nullable = false, length = 80)
    private String optionName;

    /** Null en los pedidos de antes de los productos. */
    @Column(precision = 10, scale = 2)
    private BigDecimal price;

    protected LineOption() {
    }

    public LineOption(UUID optionId, String groupName, String optionName, BigDecimal price) {
        this.optionId = optionId;
        this.groupName = groupName;
        this.optionName = optionName;
        this.price = price;
    }

    public UUID getOptionId() {
        return optionId;
    }

    public String getGroupName() {
        return groupName;
    }

    public String getOptionName() {
        return optionName;
    }

    public BigDecimal getPrice() {
        return price;
    }
}
