package com.ultimashop.tienda.web;

import java.math.BigDecimal;

import com.ultimashop.tienda.dto.VarianteRequest;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Formulario del escritorio: se convierte al mismo DTO que valida la API móvil. */
public class VarianteForm {

    @NotNull(message = "Seleccione el producto.")
    private Long productoId;

    @NotBlank(message = "El SKU es obligatorio.")
    @Size(max = 60, message = "El SKU no puede superar 60 caracteres.")
    private String sku;

    @Size(max = 120, message = "El color no puede superar 120 caracteres.")
    private String color;

    @Size(max = 120, message = "La versión no puede superar 120 caracteres.")
    private String version;

    @Size(max = 120, message = "La presentación no puede superar 120 caracteres.")
    private String presentacion = "Individual";

    @NotNull(message = "El precio sugerido es obligatorio.")
    @DecimalMin(value = "0", message = "El precio sugerido no puede ser negativo.")
    private BigDecimal precioSugerido;

    @NotNull(message = "El mínimo es obligatorio.")
    @Min(value = 0, message = "El mínimo no puede ser negativo.")
    @Max(value = Integer.MAX_VALUE, message = "El mínimo debe ajustarse a INTEGER.")
    private Integer stockMinimo = 0;

    @NotBlank(message = "El seguimiento es obligatorio.")
    @Pattern(regexp = "cantidad|unidad", message = "El seguimiento debe ser cantidad o unidad.")
    private String seguimiento = "cantidad";

    public Long getProductoId() { return productoId; }
    public void setProductoId(Long productoId) { this.productoId = productoId; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public String getVersion() { return version; }
    public void setVersion(String version) { this.version = version; }
    public String getPresentacion() { return presentacion; }
    public void setPresentacion(String presentacion) { this.presentacion = presentacion; }
    public BigDecimal getPrecioSugerido() { return precioSugerido; }
    public void setPrecioSugerido(BigDecimal precioSugerido) { this.precioSugerido = precioSugerido; }
    public Integer getStockMinimo() { return stockMinimo; }
    public void setStockMinimo(Integer stockMinimo) { this.stockMinimo = stockMinimo; }
    public String getSeguimiento() { return seguimiento; }
    public void setSeguimiento(String seguimiento) { this.seguimiento = seguimiento; }

    public VarianteRequest toRequest() {
        return new VarianteRequest(sku, color, version, presentacion, precioSugerido,
                stockMinimo, seguimiento);
    }
}
