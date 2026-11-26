package com.ultimashop.ventas.dto;

import java.math.BigDecimal;
import java.util.List;

public record VentaRequest(String claveIdempotencia, List<VentaItemRequest> items,
                           String cliente, String referencia, BigDecimal descuento) {

    /** Contrato anterior, sin cliente, referencia ni descuento. */
    public VentaRequest(String claveIdempotencia, List<VentaItemRequest> items) {
        this(claveIdempotencia, items, null, null, BigDecimal.ZERO);
    }

    public VentaRequest {
        if (descuento == null) {
            descuento = BigDecimal.ZERO;
        }
    }
}
