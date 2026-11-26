package com.ultimashop.inventario.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.ultimashop.inventario.domain.Producto;

/** Los campos nuevos se añaden al final para no alterar el contrato anterior. */
public record ProductoResponse(
        Long id,
        String codigo,
        String nombre,
        String descripcion,
        BigDecimal costo,
        BigDecimal precio,
        int stockMinimo,
        int stockActual,
        boolean activo,
        Instant createdAt,
        Instant updatedAt,
        String categoria,
        String marca,
        String modelo,
        String color,
        String version,
        String presentacion
) {
    /** Contrato anterior, sin los detalles opcionales. */
    public ProductoResponse(Long id, String codigo, String nombre, String descripcion,
                            BigDecimal costo, BigDecimal precio, int stockMinimo, int stockActual,
                            boolean activo, Instant createdAt, Instant updatedAt) {
        this(id, codigo, nombre, descripcion, costo, precio, stockMinimo, stockActual,
                activo, createdAt, updatedAt, null, null, null, null, null, null);
    }

    public static ProductoResponse desde(Producto producto) {
        return new ProductoResponse(
                producto.getId(),
                producto.getCodigo(),
                producto.getNombre(),
                producto.getDescripcion(),
                producto.getCosto(),
                producto.getPrecio(),
                producto.getStockMinimo(),
                producto.getStockActual(),
                producto.isActivo(),
                producto.getCreatedAt(),
                producto.getUpdatedAt(),
                producto.getCategoria(),
                producto.getMarca(),
                producto.getModelo(),
                producto.getColor(),
                producto.getVersion(),
                producto.getPresentacion()
        );
    }
}
