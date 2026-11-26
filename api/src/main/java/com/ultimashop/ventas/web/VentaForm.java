package com.ultimashop.ventas.web;

import java.util.ArrayList;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class VentaForm {

    @NotBlank(message = "Falta la clave de idempotencia. Recargue la pantalla e intente de nuevo.")
    private String claveIdempotencia;

    @Valid
    private List<ItemForm> items = new ArrayList<>(List.of(new ItemForm()));

    @Size(max = 120, message = "El cliente no puede superar 120 caracteres.")
    private String cliente;

    @Size(max = 120, message = "La referencia no puede superar 120 caracteres.")
    private String referencia;

    private String descuento = "0";

    public String getClaveIdempotencia() {
        return claveIdempotencia;
    }

    public void setClaveIdempotencia(String claveIdempotencia) {
        this.claveIdempotencia = claveIdempotencia;
    }

    public List<ItemForm> getItems() {
        return items;
    }

    public void setItems(List<ItemForm> items) {
        this.items = items;
    }

    public String getCliente() {
        return cliente;
    }

    public void setCliente(String cliente) {
        this.cliente = cliente;
    }

    public String getReferencia() {
        return referencia;
    }

    public void setReferencia(String referencia) {
        this.referencia = referencia;
    }

    public String getDescuento() {
        return descuento;
    }

    public void setDescuento(String descuento) {
        this.descuento = descuento;
    }

    public static class ItemForm {

        @NotBlank(message = "Seleccione producto o servicio.")
        private String tipo;

        @NotNull(message = "Seleccione el producto o servicio.")
        private Long referenciaId;

        @NotNull(message = "Indique la cantidad.")
        @Min(value = 1, message = "La cantidad debe ser mayor que cero.")
        private Integer cantidad;

        /** Opcional: si se omite, el servidor usa la primera variante del producto. */
        private Long varianteId;

        /** Precio realmente cobrado. Si se omite, el servidor usa el precio sugerido. */
        private String precioUnitario;

        /** Unidades disponibles a retirar cuando la variante lleva seguimiento por unidad. */
        private List<Long> unidadIds;

        public String getTipo() {
            return tipo;
        }

        public void setTipo(String tipo) {
            this.tipo = tipo;
        }

        public Long getReferenciaId() {
            return referenciaId;
        }

        public void setReferenciaId(Long referenciaId) {
            this.referenciaId = referenciaId;
        }

        public Integer getCantidad() {
            return cantidad;
        }

        public void setCantidad(Integer cantidad) {
            this.cantidad = cantidad;
        }

        public Long getVarianteId() {
            return varianteId;
        }

        public void setVarianteId(Long varianteId) {
            this.varianteId = varianteId;
        }

        public String getPrecioUnitario() {
            return precioUnitario;
        }

        public void setPrecioUnitario(String precioUnitario) {
            this.precioUnitario = precioUnitario;
        }

        public List<Long> getUnidadIds() {
            return unidadIds;
        }

        public void setUnidadIds(List<Long> unidadIds) {
            this.unidadIds = unidadIds;
        }
    }
}
