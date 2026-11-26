package com.ultimashop.tienda.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CompraRequest(
        @NotNull(message = "La clave de solicitud es obligatoria")
        String claveSolicitud,

        @NotBlank(message = "El proveedor es obligatorio")
        @Size(max = 120, message = "El proveedor no puede superar 120 caracteres")
        String proveedor,

        @Size(max = 120, message = "La referencia no puede superar 120 caracteres")
        String referencia,

        @NotNull(message = "La fecha es obligatoria")
        LocalDate fecha,

        @Pattern(regexp = "BORRADOR|PEDIDO|CANCELADO", message = "El estado inicial debe ser BORRADOR, PEDIDO o CANCELADO")
        String estado,

        @NotNull(message = "Los costos adicionales son obligatorios")
        @DecimalMin(value = "0", message = "Los costos adicionales no pueden ser negativos")
        BigDecimal costoAdicional,

        @NotEmpty(message = "Agregue al menos una línea a la compra")
        @Valid
        List<CompraLineaRequest> lineas
) {
}
