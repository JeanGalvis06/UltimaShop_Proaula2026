package com.ultimashop.inventario.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * No incluye stockActual ni activo: esos valores se cambian solo con
 * movimientos o con el endpoint de estado. Tampoco incluye existencias
 * iniciales: esas solo se registran al crear el producto.
 */
public record ProductoUpdateRequest(
        @NotBlank(message = "El código es obligatorio")
        @Size(max = 40, message = "El código no puede superar 40 caracteres")
        String codigo,

        @NotBlank(message = "El nombre es obligatorio")
        @Size(max = 120, message = "El nombre no puede superar 120 caracteres")
        String nombre,

        @Size(max = 500, message = "La descripción no puede superar 500 caracteres")
        String descripcion,

        @NotNull(message = "El costo es obligatorio")
        @DecimalMin(value = "0", message = "El costo no puede ser negativo")
        @Digits(integer = 10, fraction = 2, message = "El costo debe ajustarse a NUMERIC(12,2).")
        BigDecimal costo,

        @NotNull(message = "El precio es obligatorio")
        @DecimalMin(value = "0", message = "El precio no puede ser negativo")
        @Digits(integer = 10, fraction = 2, message = "El precio debe ajustarse a NUMERIC(12,2).")
        BigDecimal precio,

        @NotNull(message = "El stock mínimo es obligatorio")
        @Min(value = 0, message = "El stock mínimo no puede ser negativo")
        @Max(value = Integer.MAX_VALUE, message = "El stock mínimo debe ajustarse a INTEGER.")
        Integer stockMinimo,

        @Size(max = 120, message = "La categoría no puede superar 120 caracteres")
        String categoria,

        @Size(max = 120, message = "La marca no puede superar 120 caracteres")
        String marca,

        @Size(max = 120, message = "El modelo no puede superar 120 caracteres")
        String modelo,

        @Size(max = 120, message = "El color no puede superar 120 caracteres")
        String color,

        @Size(max = 120, message = "La versión no puede superar 120 caracteres")
        String version,

        @Size(max = 120, message = "La presentación no puede superar 120 caracteres")
        String presentacion
) {
    /** Contrato anterior, sin los detalles opcionales. */
    public ProductoUpdateRequest(String codigo, String nombre, String descripcion,
                                 BigDecimal costo, BigDecimal precio, Integer stockMinimo) {
        this(codigo, nombre, descripcion, costo, precio, stockMinimo,
                null, null, null, null, null, null);
    }
}
