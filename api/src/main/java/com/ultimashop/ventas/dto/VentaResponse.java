package com.ultimashop.ventas.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import com.ultimashop.comun.ZonaHoraria;
import com.ultimashop.ventas.domain.Venta;
import com.ultimashop.ventas.domain.VentaDetalle;

public record VentaResponse(
        Long id,
        String claveIdempotencia,
        Instant fechaUtc,
        String fecha,
        String estado,
        BigDecimal total,
        BigDecimal totalProductos,
        BigDecimal totalServicios,
        String moneda,
        String usuarioNombre,
        List<VentaDetalleResponse> items,
        String cliente,
        String referencia,
        BigDecimal descuento,
        BigDecimal costoTotal,
        BigDecimal ganancia,
        boolean costoRegistrado,
        Instant anuladaEn,
        String anuladaPor,
        String motivoAnulacion
) {
    /** Contrato anterior, previo a costos. */
    public VentaResponse(Long id, String claveIdempotencia, Instant fechaUtc, String fecha,
                         String estado, BigDecimal total, BigDecimal totalProductos,
                         BigDecimal totalServicios, String moneda, String usuarioNombre,
                         List<VentaDetalleResponse> items) {
        this(id, claveIdempotencia, fechaUtc, fecha, estado, total, totalProductos, totalServicios,
                moneda, usuarioNombre, items, null, null, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, false, null, null, null);
    }

    /** Contrato con costos, previo a anulación. */
    public VentaResponse(Long id, String claveIdempotencia, Instant fechaUtc, String fecha,
                         String estado, BigDecimal total, BigDecimal totalProductos,
                         BigDecimal totalServicios, String moneda, String usuarioNombre,
                         List<VentaDetalleResponse> items, String cliente, String referencia,
                         BigDecimal descuento, BigDecimal costoTotal, BigDecimal ganancia,
                         boolean costoRegistrado) {
        this(id, claveIdempotencia, fechaUtc, fecha, estado, total, totalProductos, totalServicios,
                moneda, usuarioNombre, items, cliente, referencia, descuento, costoTotal,
                ganancia, costoRegistrado, null, null, null);
    }

    public static VentaResponse desde(Venta venta, List<VentaDetalle> detalles) {
        return desde(venta, detalles, VentaExtras.VACIO, Map.of());
    }

    public static VentaResponse desde(Venta venta, List<VentaDetalle> detalles,
                                      VentaExtras extras, Map<Long, VentaDetalleExtras> extrasDetalles) {
        List<VentaDetalleResponse> items = detalles.stream()
                .map(detalle -> {
                    VentaDetalleExtras extra = extrasDetalles.getOrDefault(detalle.getId(),
                            VentaDetalleExtras.VACIO);
                    return new VentaDetalleResponse(
                            detalle.getId(), detalle.getTipo().name(), detalle.getReferenciaId(),
                            detalle.getNombre(), detalle.getCodigo(), detalle.getCantidad(),
                            detalle.getPrecioUnitario(), detalle.getSubtotal(),
                            extra.varianteId(), extra.costoUnitario(), extra.costoSubtotal());
                })
                .toList();
        return new VentaResponse(
                venta.getId(), venta.getClaveIdempotencia(), venta.getFecha(),
                ZonaHoraria.formatear(venta.getFecha()), venta.getEstado(),
                venta.getTotal(), venta.getTotalProductos(), venta.getTotalServicios(),
                venta.getMoneda(), venta.getUsuarioNombre(), items,
                extras.cliente(), extras.referencia(), extras.descuento(),
                extras.costoTotal(), extras.ganancia(), extras.costoRegistrado(),
                venta.getAnuladaEn(), venta.getAnuladaPor(), venta.getMotivoAnulacion());
    }
}
