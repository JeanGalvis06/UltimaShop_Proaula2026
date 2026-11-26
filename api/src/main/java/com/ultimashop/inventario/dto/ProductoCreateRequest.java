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
 * Los detalles opcionales son compatibles con los consumidores anteriores: si no
 * se envían, se guardan como opcionales vacíos y la presentación es «Individual».
 * stockInicial es opcional; cuando se envía con valor mayor que cero, el servicio
 * crea el producto, el stock y el movimiento de entrada en una sola transacción.
 */
public record ProductoCreateRequest(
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
        String presentacion,

        @Min(value = 0, message = "La cantidad inicial no puede ser negativa")
        @Max(value = Integer.MAX_VALUE, message = "La cantidad inicial debe ajustarse a INTEGER.")
        Integer stockInicial,

        @Size(max = 300, message = "El motivo no puede superar 300 caracteres")
        String motivoStockInicial,

        @Size(max = 60, message = "El SKU no puede superar 60 caracteres")
        String sku,

        @jakarta.validation.constraints.Pattern(regexp = "cantidad|unidad", message = "El seguimiento debe ser cantidad o unidad")
        String seguimiento
) {
    /** Contrato anterior, sin detalles ni existencias iniciales. */
    public ProductoCreateRequest(String codigo, String nombre, String descripcion,
                                 BigDecimal costo, BigDecimal precio, Integer stockMinimo) {
        this(codigo, nombre, descripcion, costo, precio, stockMinimo,
                null, null, null, null, null, null, null, null, null, null);
    }

    /** Contrato de la V10, previo a variantes. */
    public ProductoCreateRequest(String codigo, String nombre, String descripcion,
                                 BigDecimal costo, BigDecimal precio, Integer stockMinimo,
                                 String categoria, String marca, String modelo, String color,
                                 String version, String presentacion, Integer stockInicial,
                                 String motivoStockInicial) {
        this(codigo, nombre, descripcion, costo, precio, stockMinimo, categoria, marca, modelo,
                color, version, presentacion, stockInicial, motivoStockInicial, null, null);
    }
}
