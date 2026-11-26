package com.ultimashop.tienda.web;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Formulario del escritorio; el servidor convierte y valida con los mismos DTOs de la API. */
public class CompraForm {

    @NotBlank(message = "Falta la clave de solicitud. Recargue la pantalla.")
    private String claveSolicitud = UUID.randomUUID().toString();

    @NotBlank(message = "El proveedor es obligatorio.")
    @Size(max = 120, message = "El proveedor no puede superar 120 caracteres.")
    private String proveedor;

    @Size(max = 120, message = "La referencia no puede superar 120 caracteres.")
    private String referencia;

    @NotBlank(message = "La fecha es obligatoria.")
    private String fecha;

    @Pattern(regexp = "BORRADOR|PEDIDO|CANCELADO", message = "El estado inicial debe ser BORRADOR, PEDIDO o CANCELADO.")
    private String estado = "BORRADOR";

    @NotBlank(message = "Los costos adicionales son obligatorios.")
    private String costoAdicional = "0";

    @NotEmpty(message = "Agregue al menos una línea a la compra.")
    @Valid
    private List<LineaForm> lineas = new ArrayList<>(List.of(new LineaForm()));

    public String getClaveSolicitud() { return claveSolicitud; }
    public void setClaveSolicitud(String claveSolicitud) { this.claveSolicitud = claveSolicitud; }
    public String getProveedor() { return proveedor; }
    public void setProveedor(String proveedor) { this.proveedor = proveedor; }
    public String getReferencia() { return referencia; }
    public void setReferencia(String referencia) { this.referencia = referencia; }
    public String getFecha() { return fecha; }
    public void setFecha(String fecha) { this.fecha = fecha; }
    public String getEstado() { return estado; }
    public void setEstado(String estado) { this.estado = estado; }
    public String getCostoAdicional() { return costoAdicional; }
    public void setCostoAdicional(String costoAdicional) { this.costoAdicional = costoAdicional; }
    public List<LineaForm> getLineas() { return lineas; }
    public void setLineas(List<LineaForm> lineas) { this.lineas = lineas; }

    public static class LineaForm {
        @NotNull(message = "Seleccione una variante.")
        private Long varianteId;

        @NotBlank(message = "La cantidad es obligatoria.")
        private String cantidad = "1";

        @NotBlank(message = "El costo unitario es obligatorio.")
        private String costoUnitario;

        private String seriales;

        public Long getVarianteId() { return varianteId; }
        public void setVarianteId(Long varianteId) { this.varianteId = varianteId; }
        public String getCantidad() { return cantidad; }
        public void setCantidad(String cantidad) { this.cantidad = cantidad; }
        public String getCostoUnitario() { return costoUnitario; }
        public void setCostoUnitario(String costoUnitario) { this.costoUnitario = costoUnitario; }
        public String getSeriales() { return seriales; }
        public void setSeriales(String seriales) { this.seriales = seriales; }
    }
}
