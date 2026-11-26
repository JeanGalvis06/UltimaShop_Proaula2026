package com.ultimashop.ventas.dto;

import java.math.BigDecimal;
import java.util.List;

public record VentaItemRequest(String tipo, Long referenciaId, Integer cantidad,
                               Long varianteId, BigDecimal precioUnitario, List<Long> unidadIds) {

    /** Contrato anterior: se usa la primera variante y el precio sugerido del servidor. */
    public VentaItemRequest(String tipo, Long referenciaId, Integer cantidad) {
        this(tipo, referenciaId, cantidad, null, null, null);
    }
}
