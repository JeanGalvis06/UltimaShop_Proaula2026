package com.ultimashop.tienda;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ultimashop.inventario.dto.ProductoResponse;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.tienda.dto.CompraLineaRequest;
import com.ultimashop.tienda.dto.CompraRequest;
import com.ultimashop.tienda.dto.CompraResponse;
import com.ultimashop.tienda.dto.VarianteRequest;
import com.ultimashop.tienda.dto.VarianteResponse;
import com.ultimashop.tienda.service.TiendaService;
import com.ultimashop.ventas.domain.OutboxEvento;
import com.ultimashop.ventas.dto.VentaItemRequest;
import com.ultimashop.ventas.dto.VentaRequest;
import com.ultimashop.ventas.dto.VentaResponse;
import com.ultimashop.ventas.repository.OutboxEventoRepository;
import com.ultimashop.ventas.service.VentaService;

import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** PostgreSQL real: variantes, compras, recepción idempotente, FIFO y costos. */
@Testcontainers
@SpringBootTest
@WithMockUser(username = "admin", roles = "ADMIN")
class TiendaIntegracionTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void conexionBaseDePruebas(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired private InventarioService inventario;
    @Autowired private TiendaService tienda;
    @Autowired private VentaService ventas;
    @Autowired private OutboxEventoRepository outboxRepository;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ObjectMapper objectMapper;

    @BeforeEach
    void limpiarBaseDePruebas() {
        jdbc.execute("""
                TRUNCATE TABLE comprobantes, eventos_procesados, ventas_proyectadas,
                    resumen_ventas_diario, outbox_eventos, movimiento_lotes,
                    venta_detalles, movimientos_inventario, lotes, unidades_inventario,
                    compra_lineas, compras, variantes, ventas, productos, servicios
                RESTART IDENTITY CASCADE
                """);
    }

    @Test
    void altaCreaVarianteConSkuUnicoYRechazaDuplicado() {
        Long producto = crearProducto("VAR-01", "sku-var-01", "cantidad", 0);
        List<VarianteResponse> variantes = tienda.variantes(producto);

        assertEquals(1, variantes.size());
        assertEquals("SKU-VAR-01", variantes.get(0).sku());
        assertEquals("cantidad", variantes.get(0).seguimiento());
        assertEquals(0, variantes.get(0).stock());

        TiendaException error = assertThrows(TiendaException.class, () ->
                tienda.agregarVariante(producto, variante("SKU-VAR-01", "1000", 1, "cantidad")));
        assertTrue(error.getCampos().containsKey("sku"));
        assertEquals(1, tienda.variantes(producto).size());
    }

    @Test
    void pedidoNoCambiaStockYRecepcionCreaLotesUnaSolaVez() {
        Long producto = crearProducto("COMP-01", "COMP-01", "cantidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();
        CompraRequest pedido = compra(UUID.randomUUID().toString(), "Proveedor A", "PEDIDO",
                "0", List.of(linea(variante, 4, "1000", null)));

        CompraResponse guardada = tienda.crearCompra(pedido);
        assertEquals("PEDIDO", guardada.estado());
        assertEquals(new BigDecimal("4000.00"), guardada.total());
        assertEquals(0, tienda.stock(variante));

        CompraResponse recibida = tienda.recibirCompra(guardada.id());
        assertEquals("RECIBIDO", recibida.estado());
        assertEquals(4, tienda.stock(variante));
        assertEquals(1, tienda.detalleVariante(variante).lotes().size());
        assertEquals(new BigDecimal("1000.00"),
                tienda.detalleVariante(variante).lotes().get(0).costoUnitario());
        assertEquals(1, (int) jdbc.queryForObject(
                "SELECT COUNT(*) FROM movimientos_inventario WHERE compra_id=?",
                Integer.class, guardada.id()));

        CompraResponse reintento = tienda.recibirCompra(guardada.id());
        assertEquals(recibida.id(), reintento.id());
        assertEquals(4, tienda.stock(variante));
        assertEquals(1, tienda.detalleVariante(variante).lotes().size());

        assertThrows(TiendaException.class, () -> tienda.editarCompra(guardada.id(), pedido));
        assertThrows(TiendaException.class, () -> tienda.cambiarEstado(guardada.id(), "PEDIDO"));
    }

    @Test
    void recepcionesConcurrentesNoDuplicanLotesNiMovimientos() throws Exception {
        Long producto = crearProducto("CONC-01", "CONC-01", "cantidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();
        CompraResponse guardada = tienda.crearCompra(compra(UUID.randomUUID().toString(),
                "Proveedor Concurrente", "PEDIDO", "0", List.of(linea(variante, 5, "1000", null))));

        SecurityContext contexto = SecurityContextHolder.getContext();
        CountDownLatch inicio = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            List<Future<CompraResponse>> resultados = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                resultados.add(pool.submit(() -> {
                    SecurityContextHolder.setContext(contexto);
                    try {
                        inicio.await();
                        return tienda.recibirCompra(guardada.id());
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            inicio.countDown();
            for (Future<CompraResponse> resultado : resultados) {
                assertEquals("RECIBIDO", resultado.get(30, TimeUnit.SECONDS).estado());
            }
        } finally {
            pool.shutdownNow();
        }

        assertEquals(5, tienda.stock(variante));
        assertEquals(1, (int) jdbc.queryForObject(
                "SELECT COUNT(*) FROM lotes WHERE variante_id=?", Integer.class, variante));
        assertEquals(1, (int) jdbc.queryForObject(
                "SELECT COUNT(*) FROM movimientos_inventario WHERE compra_id=?",
                Integer.class, guardada.id()));
        assertEquals(1, (int) jdbc.queryForObject("""
                SELECT COUNT(*) FROM movimiento_lotes ml
                JOIN movimientos_inventario m ON m.id=ml.movimiento_id
                WHERE m.compra_id=?
                """, Integer.class, guardada.id()));
    }

    @Test
    void ventaConsumeFifoYConservaCostoGananciaSinAmpliarOutbox() throws Exception {
        Long producto = crearProducto("FIFO-01", "FIFO-01", "cantidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();
        recibir("FIFO-01-A", variante, 2, "1000");
        recibir("FIFO-01-B", variante, 2, "2000");

        VentaResponse venta = ventas.confirmar(new VentaRequest(
                UUID.randomUUID().toString(),
                List.of(new VentaItemRequest("producto", producto, 3, variante,
                        new BigDecimal("3000"), null)),
                "Cliente Prueba", "REF-20", new BigDecimal("1000")));

        assertEquals(new BigDecimal("9000.00"), venta.totalProductos());
        assertEquals(new BigDecimal("8000.00"), venta.total());
        assertEquals(new BigDecimal("4000.00"), venta.costoTotal());
        assertEquals(new BigDecimal("4000.00"), venta.ganancia());
        assertTrue(venta.costoRegistrado());
        assertEquals("Cliente Prueba", venta.cliente());
        assertEquals(1, tienda.stock(variante));
        assertEquals(new BigDecimal("4000.00"), venta.items().get(0).costoSubtotal());

        List<OutboxEvento> eventos = outboxRepository.findAll();
        assertEquals(1, eventos.size());
        JsonNode payload = objectMapper.readTree(eventos.get(0).getPayload());
        assertEquals(1, payload.get("schemaVersion").asInt());
        assertEquals("VentaRegistrada", payload.get("eventType").asText());
        assertEquals("COP", payload.get("moneda").asText());
        assertEquals("8000.00", payload.get("total").asText());
        assertFalse(payload.has("costoTotal"));
        assertFalse(payload.has("ganancia"));
        assertFalse(payload.has("cliente"));
    }

    @Test
    void reintentoConClaveHeredadaSigueSiendoIdempotente() throws Exception {
        Long producto = crearProducto("IDEM-01", "IDEM-01", "cantidad", 1);
        String clave = UUID.randomUUID().toString();
        String hashV1 = sha256("v1;PRODUCTO|" + producto + "|1;");
        jdbc.update("""
                INSERT INTO ventas(clave_idempotencia,solicitud_hash,estado,total,
                                   total_productos,total_servicios,moneda,usuario_nombre)
                VALUES(?,?,'CONFIRMADA',3000,3000,0,'COP','heredado')
                """, clave, hashV1);

        VentaResponse reintento = ventas.confirmar(new VentaRequest(clave,
                List.of(new VentaItemRequest("producto", producto, 1, null,
                        new BigDecimal("3000"), null)),
                null, null, BigDecimal.ZERO));

        assertEquals(new BigDecimal("3000.00"), reintento.total());
        assertEquals(1, (int) jdbc.queryForObject("SELECT COUNT(*) FROM ventas", Integer.class));
        assertEquals(0, (int) jdbc.queryForObject("SELECT COUNT(*) FROM outbox_eventos", Integer.class));
    }

    @Test
    void ajusteNoPuedeDejarStockNegativo() {
        Long producto = crearProducto("AJU-01", "AJU-01", "cantidad", 3);
        Long variante = tienda.variantes(producto).get(0).id();

        assertThrows(TiendaException.class, () ->
                tienda.registrarAjuste(variante, -1, "Conteo erróneo", null));
        assertEquals(3, tienda.stock(variante));

        tienda.registrarAjuste(variante, 1, "Conteo correcto", null);
        assertEquals(1, tienda.stock(variante));
        assertEquals(1, inventario.obtener(producto).stockActual());
    }

    @Test
    void variantePorUnidadExigeSerialesYCreaUnidades() {
        Long producto = crearProducto("SER-01", "SER-01", "unidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();

        TiendaException error = assertThrows(TiendaException.class, () -> tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor B", "PEDIDO", "0",
                        List.of(linea(variante, 2, "1500", null)))));
        // A10: el aviso identifica la fila real, no solo el campo genérico.
        assertTrue(error.getCampos().containsKey("lineas[0].seriales"));

        CompraResponse recibida = tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor B", "PEDIDO", "0",
                        List.of(linea(variante, 2, "1500", List.of("SN-1", "SN-2")))));
        tienda.recibirCompra(recibida.id());

        assertEquals(2, (int) jdbc.queryForObject(
                "SELECT COUNT(*) FROM unidades_inventario WHERE variante_id=?",
                Integer.class, variante));
        assertEquals(2, tienda.stock(variante));
    }

    @Test
    void errorDeSerialesSenalaLaFilaRealConDosLineas() {
        Long producto = crearProducto("SER-02", "SER-02", "unidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();

        TiendaException error = assertThrows(TiendaException.class, () -> tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor D", "PEDIDO", "0",
                        List.of(linea(variante, 1, "1500", List.of("SN-1")),
                                linea(variante, 2, "1500", List.of("SN-2", "sn-2"))))));
        assertTrue(error.getCampos().containsKey("lineas[1].seriales"));
        assertEquals(0, (int) jdbc.queryForObject("SELECT COUNT(*) FROM compras", Integer.class));
        assertEquals(0, (int) jdbc.queryForObject("SELECT COUNT(*) FROM compra_lineas", Integer.class));
    }

    @Test
    void lineaDuplicadaSeRechazaSinDejarCompraParcial() {
        Long producto = crearProducto("DUP-01", "DUP-01", "cantidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();

        assertThrows(TiendaException.class, () -> tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor C", "BORRADOR", "0",
                        List.of(linea(variante, 1, "1000", null),
                                linea(variante, 2, "1000", null)))));

        assertEquals(0, (int) jdbc.queryForObject("SELECT COUNT(*) FROM compras", Integer.class));
        assertEquals(0, (int) jdbc.queryForObject("SELECT COUNT(*) FROM compra_lineas", Integer.class));
        assertEquals(0, tienda.stock(variante));
    }

    @Test
    void borradorSeEliminalogicamenteYPedidoNo() {
        Long producto = crearProducto("DEL-01", "DEL-01", "cantidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();
        CompraResponse borrador = tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor E", "BORRADOR", "0",
                        List.of(linea(variante, 1, "1000", null))));
        CompraResponse pedido = tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor E", "PEDIDO", "0",
                        List.of(linea(variante, 1, "1000", null))));

        tienda.eliminarCompra(borrador.id());

        assertTrue(tienda.compras().stream().noneMatch(c -> c.id().equals(borrador.id())));
        assertThrows(TiendaException.class, () -> tienda.compra(borrador.id()));
        assertThrows(TiendaException.class, () -> tienda.eliminarCompra(pedido.id()));
        assertEquals(1, (int) jdbc.queryForObject(
                "SELECT COUNT(*) FROM compras WHERE estado='ELIMINADO'", Integer.class));
    }

    @Test
    void pedidoPerdidoEsTerminalYSinInventario() {
        Long producto = crearProducto("PER-01", "PER-01", "cantidad", 0);
        Long variante = tienda.variantes(producto).get(0).id();
        CompraResponse pedido = tienda.crearCompra(
                compra(UUID.randomUUID().toString(), "Proveedor F", "PEDIDO", "0",
                        List.of(linea(variante, 2, "1000", null))));

        CompraResponse perdido = tienda.cambiarEstado(pedido.id(), "PERDIDO");

        assertEquals("PERDIDO", perdido.estado());
        assertEquals(0, tienda.stock(variante));
        assertEquals(0, (int) jdbc.queryForObject(
                "SELECT COUNT(*) FROM movimientos_inventario WHERE compra_id=?",
                Integer.class, pedido.id()));
        assertThrows(TiendaException.class, () -> tienda.cambiarEstado(pedido.id(), "BORRADOR"));
        assertThrows(TiendaException.class, () -> tienda.recibirCompra(pedido.id()));
        assertThrows(TiendaException.class, () -> tienda.eliminarCompra(pedido.id()));
    }

    private Long crearProducto(String codigo, String sku, String seguimiento, int stockInicial) {
        ProductoResponse producto = inventario.crear(new com.ultimashop.inventario.dto.ProductoCreateRequest(
                codigo, "Producto " + codigo, null,
                new BigDecimal("500"), new BigDecimal("3000"), 1,
                "Pruebas", "Marca", "Modelo", null, null, "Individual",
                stockInicial, stockInicial > 0 ? "Apertura de prueba" : null,
                sku, seguimiento));
        return producto.id();
    }

    private VarianteRequest variante(String sku, String precio, int minimo, String seguimiento) {
        return new VarianteRequest(sku, null, null, "Individual",
                new BigDecimal(precio), minimo, seguimiento);
    }

    private CompraRequest compra(String clave, String proveedor, String estado,
                                 String adicional, List<CompraLineaRequest> lineas) {
        return new CompraRequest(clave, proveedor, "REF-" + clave.substring(0, 4),
                LocalDate.now(), estado, new BigDecimal(adicional), lineas);
    }

    private CompraLineaRequest linea(Long variante, int cantidad, String costo,
                                     List<String> seriales) {
        return new CompraLineaRequest(variante, cantidad, new BigDecimal(costo), seriales);
    }

    private void recibir(String referencia, Long variante, int cantidad, String costo) {
        CompraResponse compra = tienda.crearCompra(new CompraRequest(
                UUID.randomUUID().toString(), "Proveedor FIFO", referencia,
                LocalDate.now(), "PEDIDO", BigDecimal.ZERO,
                List.of(linea(variante, cantidad, costo, null))));
        tienda.recibirCompra(compra.id());
    }

    private String sha256(String texto) throws Exception {
        byte[] resumen = MessageDigest.getInstance("SHA-256")
                .digest(texto.getBytes(StandardCharsets.UTF_8));
        StringBuilder hexadecimal = new StringBuilder(64);
        for (byte bytes : resumen) {
            hexadecimal.append(String.format("%02x", bytes & 0xff));
        }
        return hexadecimal.toString();
    }
}
