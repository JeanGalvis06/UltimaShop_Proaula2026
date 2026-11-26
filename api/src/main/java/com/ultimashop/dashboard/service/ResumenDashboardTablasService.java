package com.ultimashop.dashboard.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ultimashop.dashboard.domain.ResumenDashboard;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.movimientos.service.MovimientoConsultaService;
import com.ultimashop.tienda.service.TiendaService;
import com.ultimashop.ventas.dto.VentaResponse;
import com.ultimashop.ventas.service.VentaService;

@Service
@ConditionalOnProperty(name = "ultimashop.dashboard.fuente", havingValue = "tablas", matchIfMissing = true)
public class ResumenDashboardTablasService implements ProveedorResumenDashboard {

    private final VentaService ventas;
    private final InventarioService inventario;
    private final MovimientoConsultaService movimientos;
    private final TiendaService tienda;

    public ResumenDashboardTablasService(VentaService ventas, InventarioService inventario,
                                         MovimientoConsultaService movimientos, TiendaService tienda) {
        this.ventas = ventas;
        this.inventario = inventario;
        this.movimientos = movimientos;
        this.tienda = tienda;
    }

    @Override
    @Transactional(readOnly = true)
    public ResumenDashboard obtener() {
        List<VentaResponse> ventasHoy = ventas.listarDelDia().stream()
                .filter(venta -> "CONFIRMADA".equals(venta.estado())).toList();
        List<VentaResponse> todas = ventas.listar().stream()
                .filter(venta -> "CONFIRMADA".equals(venta.estado())).toList();
        BigDecimal ingresosProductos = ventasHoy.stream()
                .map(VentaResponse::totalProductos)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal ingresosServicios = ventasHoy.stream()
                .map(VentaResponse::totalServicios)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<String, Object> resumen = tienda.resumen();
        BigDecimal ventasTotales = todas.stream().map(VentaResponse::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal gananciaTotal = todas.stream().map(VentaResponse::ganancia)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal margen = ventasTotales.signum() == 0 ? BigDecimal.ZERO
                : gananciaTotal.multiply(BigDecimal.valueOf(100))
                        .divide(ventasTotales, 1, RoundingMode.HALF_UP);

        return new ResumenDashboard(
                "America/Bogota",
                ventasHoy.size(),
                ventasHoy.stream().map(VentaResponse::total).reduce(BigDecimal.ZERO, BigDecimal::add),
                ingresosProductos,
                ingresosServicios,
                inventario.listar(null, true, true),
                movimientos.ultimos(5),
                ventasHoy.stream().limit(5).toList(),
                (BigDecimal) resumen.get("valorInventario"),
                ((Number) resumen.get("unidadesDisponibles")).longValue(),
                ((Number) resumen.get("productosReponer")).longValue(),
                ((Number) resumen.get("comprasPendientes")).longValue(),
                ((Number) resumen.get("comprasRecibidas")).longValue(),
                ventasTotales,
                gananciaTotal,
                margen);
    }
}
