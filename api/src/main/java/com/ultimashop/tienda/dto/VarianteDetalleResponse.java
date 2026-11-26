package com.ultimashop.tienda.dto;

import java.util.List;

public record VarianteDetalleResponse(
        VarianteResponse variante,
        List<LoteResponse> lotes,
        List<UnidadResponse> unidades,
        List<String> destinos
) {
}
