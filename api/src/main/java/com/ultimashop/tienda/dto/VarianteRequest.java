package com.ultimashop.tienda.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record VarianteRequest(
        @NotBlank(message = "El SKU es obligatorio")
        @Size(max = 60, message = "El SKU no puede superar 60 caracteres")
        String sku,

        @Size(max = 120, message = "El color no puede superar 120 caracteres")
        String color,

        @Size(max = 120, message = "La versión no puede superar 120 caracteres")
        String version,

        @Size(max = 120, message = "La presentación no puede superar 120 caracteres")
        String presentacion,

        @NotNull(message = "El precio sugerido es obligatorio")
        @DecimalMin(value = "0", message = "El precio sugerido no puede ser negativo")
        BigDecimal precioSugerido,

        @NotNull(message = "El mínimo es obligatorio")
        @Min(value = 0, message = "El mínimo no puede ser negativo")
        @Max(value = Integer.MAX_VALUE, message = "El mínimo debe ajustarse a INTEGER.")
        Integer stockMinimo,

        @NotBlank(message = "El seguimiento es obligatorio")
        @Pattern(regexp = "cantidad|unidad", message = "El seguimiento debe ser cantidad o unidad")
        String seguimiento
) {
    public VarianteRequest {
        if (presentacion == null || presentacion.isBlank()) {
            presentacion = "Individual";
        }
        if (seguimiento != null) {
            seguimiento = seguimiento.trim().toLowerCase(java.util.Locale.ROOT);
        }
    }
}
