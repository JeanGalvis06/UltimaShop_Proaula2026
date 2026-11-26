package com.ultimashop.ventas.dto;

import java.math.BigDecimal;

public record VentaDetalleExtras(Long varianteId, BigDecimal costoUnitario, BigDecimal costoSubtotal) {

    public static final VentaDetalleExtras VACIO = new VentaDetalleExtras(null,
            BigDecimal.ZERO, BigDecimal.ZERO);
}
