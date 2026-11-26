package com.ultimashop.tienda.dto;

import java.math.BigDecimal;

public record VarianteResponse(
        Long id,
        Long productoId,
        String productoCodigo,
        String productoNombre,
        String sku,
        String color,
        String version,
        String presentacion,
        BigDecimal precioSugerido,
        int stockMinimo,
        String seguimiento,
        boolean activo,
        int stock,
        BigDecimal valorInventario,
        BigDecimal costoPromedio
) {
}
