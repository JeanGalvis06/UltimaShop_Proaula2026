package com.ultimashop.tienda.dto;

import java.math.BigDecimal;
import java.util.List;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CompraLineaRequest(
        @NotNull(message = "La variante es obligatoria")
        Long varianteId,

        @NotNull(message = "La cantidad es obligatoria")
        @Min(value = 1, message = "La cantidad debe ser al menos 1")
        @Max(value = 10000, message = "La cantidad no puede superar 10000")
        Integer cantidad,

        @NotNull(message = "El costo unitario es obligatorio")
        @DecimalMin(value = "0.01", message = "El costo unitario debe ser mayor que cero")
        BigDecimal costoUnitario,

        @Size(max = 10000, message = "La lista de seriales es demasiado larga")
        List<@NotNull(message = "El serial no puede estar vacío") @Size(max = 120, message = "El serial no puede superar 120 caracteres") String> seriales
) {
}
