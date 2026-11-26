package com.ultimashop.dashboard.web;

import java.math.BigDecimal;
import java.math.RoundingMode;
import com.ultimashop.dashboard.domain.ResumenDashboard;

/** Cálculos de presentación; no modifica stock, ventas ni su persistencia. */
public record DashboardPresentacion(
        BigDecimal ticketPromedio, BigDecimal brutoHoy,
        BigDecimal porcentajeProductos, BigDecimal porcentajeServicios,
        BigDecimal porcentajeMargen, BigDecimal porcentajeCosto,
        BigDecimal maxVenta, long agotados, boolean margenRepresentable) {
    private static final BigDecimal CIEN = new BigDecimal("100");

    public static DashboardPresentacion desde(ResumenDashboard resumen) {
        BigDecimal productos = valor(resumen.ingresosProductos());
        BigDecimal servicios = valor(resumen.ingresosServicios());
        BigDecimal bruto = productos.add(servicios);
        BigDecimal proporcion = bruto.signum() > 0
                ? productos.multiply(CIEN).divide(bruto, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        proporcion = acotar(proporcion);
        BigDecimal margen = valor(resumen.margenTotal());
        boolean representable = valor(resumen.ventasTotales()).signum() > 0
                && margen.signum() >= 0 && margen.compareTo(CIEN) <= 0;
        BigDecimal maximo = resumen.ventasRecientes().stream()
                .map(venta -> valor(venta.total())).max(BigDecimal::compareTo)
                .orElse(BigDecimal.ZERO);
        return new DashboardPresentacion(
                resumen.ventasHoy() > 0 ? valor(resumen.ingresosHoy())
                        .divide(BigDecimal.valueOf(resumen.ventasHoy()), 2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO,
                bruto, proporcion, bruto.signum() > 0 ? CIEN.subtract(proporcion) : BigDecimal.ZERO,
                representable ? margen : BigDecimal.ZERO,
                representable ? CIEN.subtract(margen) : BigDecimal.ZERO,
                maximo,
                resumen.productosStockBajo().stream().filter(p -> p.stockActual() <= 0).count(),
                representable);
    }
    private static BigDecimal valor(BigDecimal valor) { return valor == null ? BigDecimal.ZERO : valor; }
    private static BigDecimal acotar(BigDecimal valor) { return valor.max(BigDecimal.ZERO).min(CIEN); }
}
