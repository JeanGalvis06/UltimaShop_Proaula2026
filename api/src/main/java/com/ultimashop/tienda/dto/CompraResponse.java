package com.ultimashop.tienda.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record CompraResponse(
        Long id,
        String claveSolicitud,
        String proveedor,
        String referencia,
        LocalDate fecha,
        String estado,
        BigDecimal costoAdicional,
        BigDecimal total,
        Instant confirmadaEn,
        List<CompraLineaResponse> lineas
) {
}
