package com.ultimashop.dashboard;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import com.ultimashop.dashboard.service.ResumenDashboardTablasService;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.movimientos.service.MovimientoConsultaService;
import com.ultimashop.tienda.service.TiendaService;
import com.ultimashop.ventas.service.VentaService;
import com.ultimashop.ventas.dto.VentaResponse;

/** Regresión: total cobrado no debe sumar de nuevo los descuentos. */
class ResumenDashboardDescuentoTest {
    @Test void ingresosDelDiaUsanTotalConfirmadoYComposicionConservaBruto() {
        var ventas = mock(VentaService.class);
        var inventario = mock(InventarioService.class);
        var movimientos = mock(MovimientoConsultaService.class);
        var tienda = mock(TiendaService.class);
        var venta = new VentaResponse(9L, "prueba", Instant.parse("2026-11-25T15:00:00Z"),
                "25/11/2026 10:00", "CONFIRMADA", new BigDecimal("5500.00"),
                new BigDecimal("6000.00"), BigDecimal.ZERO, "COP", "Prueba", List.of(),
                null, null, new BigDecimal("500.00"), new BigDecimal("2000.00"),
                new BigDecimal("3500.00"), true);
        when(ventas.listarDelDia()).thenReturn(List.of(venta));
        when(ventas.listar()).thenReturn(List.of(venta));
        when(inventario.listar(null, true, true)).thenReturn(List.of());
        when(movimientos.ultimos(5)).thenReturn(List.of());
        when(tienda.resumen()).thenReturn(Map.of("valorInventario", BigDecimal.ZERO,
                "unidadesDisponibles", 0, "productosReponer", 0,
                "comprasPendientes", 0, "comprasRecibidas", 0));
        var resumen = new ResumenDashboardTablasService(ventas, inventario, movimientos, tienda).obtener();
        assertEquals(0, new BigDecimal("5500").compareTo(resumen.ingresosHoy()));
        assertEquals(0, new BigDecimal("6000").compareTo(resumen.ingresosProductos()));
        assertEquals(0, new BigDecimal("3500").compareTo(resumen.gananciaTotal()));
    }
}
