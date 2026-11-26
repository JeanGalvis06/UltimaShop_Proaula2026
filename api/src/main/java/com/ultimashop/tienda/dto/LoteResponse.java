package com.ultimashop.tienda.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record LoteResponse(
        Long id,
        int cantidad,
        int restante,
        BigDecimal costoUnitario,
        BigDecimal costoTotal,
        BigDecimal costoRestante,
        String origen,
        LocalDate fecha,
        Long compraId
) {
}
