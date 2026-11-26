package com.ultimashop.ventas.dto;

import java.math.BigDecimal;

public record VentaExtras(String cliente, String referencia, BigDecimal descuento,
                          BigDecimal costoTotal, BigDecimal ganancia, boolean costoRegistrado) {

    public static final VentaExtras VACIO = new VentaExtras(null, null, BigDecimal.ZERO,
            BigDecimal.ZERO, BigDecimal.ZERO, false);
}
