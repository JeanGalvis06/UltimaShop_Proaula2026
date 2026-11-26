package com.ultimashop.inventario.web;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class ProductoForm {

    @NotBlank(message = "El código es obligatorio.")
    @Size(max = 40, message = "El código no puede superar 40 caracteres.")
    private String codigo;

    @NotBlank(message = "El nombre es obligatorio.")
    @Size(max = 120, message = "El nombre no puede superar 120 caracteres.")
    private String nombre;

    @Size(max = 500, message = "La descripción no puede superar 500 caracteres.")
    private String descripcion;

    @Size(max = 120, message = "La categoría no puede superar 120 caracteres.")
    private String categoria;

    @Size(max = 120, message = "La marca no puede superar 120 caracteres.")
    private String marca;

    @Size(max = 120, message = "El modelo no puede superar 120 caracteres.")
    private String modelo;

    @Size(max = 120, message = "El color no puede superar 120 caracteres.")
    private String color;

    @Size(max = 120, message = "La versión no puede superar 120 caracteres.")
    private String version;

    @Size(max = 120, message = "La presentación no puede superar 120 caracteres.")
    private String presentacion;

    @NotNull(message = "El costo es obligatorio.")
    @DecimalMin(value = "0", message = "El costo no puede ser negativo.")
    @Digits(integer = 10, fraction = 2, message = "El costo debe ajustarse a NUMERIC(12,2).")
    private BigDecimal costo;

    @NotNull(message = "El precio es obligatorio.")
    @DecimalMin(value = "0", message = "El precio no puede ser negativo.")
    @Digits(integer = 10, fraction = 2, message = "El precio debe ajustarse a NUMERIC(12,2).")
    private BigDecimal precio;

    @NotNull(message = "El stock mínimo es obligatorio.")
    @Min(value = 0, message = "El stock mínimo no puede ser negativo.")
    @Max(value = Integer.MAX_VALUE, message = "El stock mínimo debe ajustarse a INTEGER.")
    private Integer stockMinimo;

    @Pattern(regexp = "\\d{0,10}", message = "La cantidad inicial debe ser un número entero.")
    @Digits(integer = 10, fraction = 0, message = "La cantidad inicial debe ajustarse a INTEGER.")
    private String stockInicial;

    @Size(max = 300, message = "El motivo no puede superar 300 caracteres.")
    private String motivoStockInicial;

    public String getCodigo() {
        return codigo;
    }

    public void setCodigo(String codigo) {
        this.codigo = codigo;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public void setDescripcion(String descripcion) {
        this.descripcion = descripcion;
    }

    public String getCategoria() {
        return categoria;
    }

    public void setCategoria(String categoria) {
        this.categoria = categoria;
    }

    public String getMarca() {
        return marca;
    }

    public void setMarca(String marca) {
        this.marca = marca;
    }

    public String getModelo() {
        return modelo;
    }

    public void setModelo(String modelo) {
        this.modelo = modelo;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public String getVersion() {
        return version;
    }

    public void setVersion(String version) {
        this.version = version;
    }

    public String getPresentacion() {
        return presentacion;
    }

    public void setPresentacion(String presentacion) {
        this.presentacion = presentacion;
    }

    public BigDecimal getCosto() {
        return costo;
    }

    public void setCosto(BigDecimal costo) {
        this.costo = costo;
    }

    public BigDecimal getPrecio() {
        return precio;
    }

    public void setPrecio(BigDecimal precio) {
        this.precio = precio;
    }

    public Integer getStockMinimo() {
        return stockMinimo;
    }

    public void setStockMinimo(Integer stockMinimo) {
        this.stockMinimo = stockMinimo;
    }

    public String getStockInicial() {
        return stockInicial;
    }

    public void setStockInicial(String stockInicial) {
        this.stockInicial = stockInicial;
    }

    public String getMotivoStockInicial() {
        return motivoStockInicial;
    }

    public void setMotivoStockInicial(String motivoStockInicial) {
        this.motivoStockInicial = motivoStockInicial;
    }
}
