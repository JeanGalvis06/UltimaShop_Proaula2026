package com.ultimashop.tienda.dto;

import java.math.BigDecimal;
import java.util.List;

public record CompraLineaResponse(
        Long id,
        Long varianteId,
        String sku,
        String productoNombre,
        int cantidad,
        BigDecimal costoUnitario,
        int seriales,
        BigDecimal subtotal,
        java.util.List<String> serialesGuardados
) {
}
