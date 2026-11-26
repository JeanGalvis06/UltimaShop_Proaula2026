package com.ultimashop.ventas.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ultimashop.comun.Auditoria;
import com.ultimashop.comun.Importes;
import com.ultimashop.comun.ProveedorAuditoria;
import com.ultimashop.comun.ZonaHoraria;
import com.ultimashop.inventario.domain.MovimientoInventario;
import com.ultimashop.inventario.domain.Producto;
import com.ultimashop.inventario.domain.TipoMovimiento;
import com.ultimashop.inventario.repository.MovimientoRepository;
import com.ultimashop.inventario.repository.ProductoRepository;
import com.ultimashop.servicios.domain.Servicio;
import com.ultimashop.servicios.repository.ServicioRepository;
import com.ultimashop.tienda.dto.VarianteResponse;
import com.ultimashop.tienda.service.TiendaService;
import com.ultimashop.ventas.domain.OutboxEvento;
import com.ultimashop.ventas.domain.TipoItemVenta;
import com.ultimashop.ventas.domain.Venta;
import com.ultimashop.ventas.domain.VentaDetalle;
import com.ultimashop.ventas.dto.VentaDetalleExtras;
import com.ultimashop.ventas.dto.VentaExtras;
import com.ultimashop.ventas.dto.VentaItemRequest;
import com.ultimashop.ventas.dto.VentaRequest;
import com.ultimashop.ventas.dto.VentaResponse;
import com.ultimashop.ventas.repository.OutboxEventoRepository;
import com.ultimashop.ventas.repository.VentaDetalleRepository;
import com.ultimashop.ventas.repository.VentaRepository;

import jakarta.persistence.EntityManager;

@Service
public class VentaService {

    private static final String MONEDA = "COP";
    private static final String EVENT_TYPE = "VentaRegistrada";
    private static final int SCHEMA_VERSION = 1;
    private static final String EXCHANGE_NAME = "ultima.events";
    private static final String ROUTING_KEY = "venta.registrada";
    /** NUMERIC(12,2) en precio unitario; NUMERIC(14,2) en descuento, subtotal y total. */

    @org.springframework.beans.factory.annotation.Value("${ultimashop.ventas.servicios-legacy-permitidos:false}")
    private boolean permitirServiciosLegacy;

    private final VentaRepository ventas;
    private final VentaDetalleRepository detalles;
    private final OutboxEventoRepository outbox;
    private final ProductoRepository productos;
    private final ServicioRepository servicios;
    private final MovimientoRepository movimientos;
    private final ProveedorAuditoria proveedorAuditoria;
    private final ObjectMapper objectMapper;
    private final EntityManager entityManager;
    private final TiendaService tienda;
    private final JdbcTemplate jdbc;

    public VentaService(VentaRepository ventas, VentaDetalleRepository detalles,
                        OutboxEventoRepository outbox, ProductoRepository productos,
                        ServicioRepository servicios, MovimientoRepository movimientos,
                        ProveedorAuditoria proveedorAuditoria, ObjectMapper objectMapper,
                        EntityManager entityManager, TiendaService tienda, JdbcTemplate jdbc) {
        this.ventas = ventas;
        this.detalles = detalles;
        this.outbox = outbox;
        this.productos = productos;
        this.servicios = servicios;
        this.movimientos = movimientos;
        this.proveedorAuditoria = proveedorAuditoria;
        this.objectMapper = objectMapper;
        this.entityManager = entityManager;
        this.tienda = tienda;
        this.jdbc = jdbc;
    }

    @Transactional
    public VentaResponse confirmar(VentaRequest solicitud) {
        String clave = validarClave(solicitud == null ? null : solicitud.claveIdempotencia());
        List<ItemConsolidado> items = consolidar(solicitud == null ? null : solicitud.items());
        BigDecimal descuento = descuento(solicitud == null ? null : solicitud.descuento());
        String cliente = textoOpcional(solicitud == null ? null : solicitud.cliente(), 120);
        String referencia = textoOpcional(solicitud == null ? null : solicitud.referencia(), 120);
        String hash = hashSolicitud(items, descuento, cliente, referencia);
        String hashLegacy = hashSolicitudLegacy(items);

        bloquearClave(clave);
        Optional<Venta> anterior = ventas.findByClaveIdempotencia(clave);
        if (anterior.isPresent()) {
            if (!hash.equals(anterior.get().getSolicitudHash())
                    && !hashLegacy.equals(anterior.get().getSolicitudHash())) {
                throw VentaException.conflicto(
                        "La clave de idempotencia ya se usó con datos distintos.");
            }
            return responder(anterior.get());
        }

        List<ItemConsolidado> itemsProducto = items.stream()
                .filter(item -> item.tipo() == TipoItemVenta.PRODUCTO)
                .sorted(Comparator.comparing(ItemConsolidado::referenciaId))
                .toList();
        List<ItemConsolidado> itemsServicio = items.stream()
                .filter(item -> item.tipo() == TipoItemVenta.SERVICIO)
                .sorted(Comparator.comparing(ItemConsolidado::referenciaId))
                .toList();

        if (!itemsServicio.isEmpty() && !permitirServiciosLegacy) {
            throw VentaException.invalido("Los servicios se registran como suscripciones en Servicios; no se agregan a una venta de productos.");
        }

        // Bloqueo pesimista siempre en orden ascendente de id para evitar interbloqueos.
        Map<Long, Producto> productosBloqueados = new LinkedHashMap<>();
        Map<Long, VarianteResponse> variantesPorItem = new LinkedHashMap<>();
        for (ItemConsolidado item : itemsProducto) {
            Producto producto = productos.findByIdForUpdate(item.referenciaId())
                    .orElseThrow(() -> VentaException.invalido(
                            "No existe el producto con identificador " + item.referenciaId() + "."));
            if (!producto.isActivo()) {
                throw VentaException.invalido(
                        "El producto " + producto.getCodigo() + " está inactivo y no se puede vender.");
            }
            VarianteResponse variante = resolverVariante(producto, item);
            if (!variante.activo()) {
                throw VentaException.invalido(
                        "La variante " + variante.sku() + " está inactiva y no se puede vender.");
            }
            if (tienda.stock(variante.id()) < item.cantidad()) {
                throw VentaException.conflicto("Stock insuficiente para " + variante.sku()
                        + ": hay " + tienda.stock(variante.id()) + " unidades y se solicitan "
                        + item.cantidad() + ".");
            }
            productosBloqueados.put(producto.getId(), producto);
            variantesPorItem.put(item.referenciaId(), variante);
        }

        Map<Long, Servicio> serviciosValidados = new LinkedHashMap<>();
        for (ItemConsolidado item : itemsServicio) {
            Servicio servicio = servicios.findById(item.referenciaId())
                    .orElseThrow(() -> VentaException.invalido(
                            "No existe el servicio con identificador " + item.referenciaId() + "."));
            if (!servicio.isActivo()) {
                throw VentaException.invalido(
                        "El servicio " + servicio.getNombre() + " está inactivo y no se puede vender.");
            }
            serviciosValidados.put(servicio.getId(), servicio);
        }

        List<DetalleCalculado> calculados = new ArrayList<>();
        BigDecimal totalProductos = BigDecimal.ZERO.setScale(2);
        BigDecimal totalServicios = BigDecimal.ZERO.setScale(2);
        for (ItemConsolidado item : items) {
            if (item.tipo() == TipoItemVenta.PRODUCTO) {
                Producto producto = productosBloqueados.get(item.referenciaId());
                VarianteResponse variante = variantesPorItem.get(item.referenciaId());
                BigDecimal precio = item.precioUnitario() == null
                        ? importe(variante.precioSugerido(), "precio cobrado")
                        : importe(item.precioUnitario(), "precio cobrado");
                BigDecimal subtotal = subtotal(precio, item.cantidad(), "subtotal producto");
                totalProductos = suma(totalProductos, subtotal, "total productos");
                calculados.add(new DetalleCalculado(item, producto.getNombre(), variante.sku(),
                        precio, subtotal, variante.id()));
            } else {
                Servicio servicio = serviciosValidados.get(item.referenciaId());
                BigDecimal precio = importe(servicio.getPrecio(), "precio del servicio");
                BigDecimal subtotal = subtotal(precio, item.cantidad(), "subtotal servicio");
                totalServicios = suma(totalServicios, subtotal, "total servicios");
                calculados.add(new DetalleCalculado(item, servicio.getNombre(), servicio.getCodigo(),
                        precio, subtotal, null));
            }
        }
        BigDecimal bruto = suma(totalProductos, totalServicios, "total");
        if (descuento.compareTo(bruto) > 0) {
            throw VentaException.invalido("descuento",
                    "El descuento no puede superar el subtotal de la venta.");
        }

        Auditoria auditoria = proveedorAuditoria.obtener();
        Venta venta = ventas.saveAndFlush(
                Venta.nueva(clave, hash, totalProductos, totalServicios, descuento, auditoria));
        jdbc.update("""
                UPDATE ventas SET cliente=?, referencia=?, descuento=?, costo_total=0,
                                  ganancia=?, costo_registrado=TRUE WHERE id=?
                """, cliente, referencia, descuento,
                venta.getTotal().subtract(BigDecimal.ZERO), venta.getId());

        List<VentaDetalle> detallesGuardados = new ArrayList<>();
        Map<Long, VentaDetalleExtras> extrasDetalles = new LinkedHashMap<>();
        BigDecimal costoTotal = BigDecimal.ZERO;
        for (DetalleCalculado calculado : calculados) {
            VentaDetalle detalle = detalles.saveAndFlush(VentaDetalle.nuevo(
                    venta, calculado.item().tipo(), calculado.item().referenciaId(),
                    calculado.nombre(), calculado.codigo(), calculado.item().cantidad(),
                    calculado.precio()));
            detallesGuardados.add(detalle);
            BigDecimal costoLinea = BigDecimal.ZERO;
            Long loteId = null;
            if (calculado.item().tipo() == TipoItemVenta.PRODUCTO) {
                Producto producto = productosBloqueados.get(calculado.item().referenciaId());
                VarianteResponse variante = variantesPorItem.get(calculado.item().referenciaId());
                int stockAnterior = producto.getStockActual();
                int resultante = stockAnterior - calculado.item().cantidad();
                MovimientoInventario salida = movimientos.saveAndFlush(
                        MovimientoInventario.registrarConAuditoria(
                                producto, TipoMovimiento.SALIDA, stockAnterior,
                                -calculado.item().cantidad(), resultante,
                                "Venta " + venta.getId() + " · " + clave, venta.getId(),
                                auditoria.usuarioId(), auditoria.nombreParaAuditoria()));
                TiendaService.Consumo consumo = tienda.consumirFifo(
                        variante.id(), calculado.item().cantidad());
                if (variante.seguimiento().equals("unidad")) {
                    tienda.retirarUnidades(calculado.item().unidadIds(), calculado.item().cantidad(), venta.getId());
                }
                tienda.registrarEnMovimiento(salida.getId(), consumo);
                costoLinea = consumo.costo();
                if (!consumo.lotes().isEmpty()) {
                    loteId = consumo.lotes().get(0).loteId();
                }
                costoTotal = costoTotal.add(costoLinea);
                jdbc.update("""
                        UPDATE movimientos_inventario SET variante_id=?, lote_id=?, clase='venta'
                        WHERE id=?
                        """, variante.id(), loteId, salida.getId());
            }
            BigDecimal costoUnitario = calculado.item().cantidad() == 0 ? BigDecimal.ZERO
                    : costoLinea.divide(BigDecimal.valueOf(calculado.item().cantidad()), 2,
                            RoundingMode.HALF_UP);
            jdbc.update("""
                    UPDATE venta_detalles SET variante_id=?, lote_id=?, costo_unitario=?, costo_subtotal=?
                    WHERE id=?
                    """, calculado.varianteId(), loteId, costoUnitario, costoLinea, detalle.getId());
            extrasDetalles.put(detalle.getId(),
                    new VentaDetalleExtras(calculado.varianteId(), costoUnitario, costoLinea));
        }

        BigDecimal ganancia = venta.getTotal().subtract(costoTotal).setScale(2, RoundingMode.HALF_UP);
        jdbc.update("UPDATE ventas SET costo_total=?, ganancia=? WHERE id=?",
                costoTotal, ganancia, venta.getId());
        guardarOutbox(venta);
        return VentaResponse.desde(venta, detallesGuardados,
                new VentaExtras(cliente, referencia, descuento, costoTotal, ganancia, true),
                extrasDetalles);
    }

    @Transactional(readOnly = true)
    public VentaResponse obtener(Long id) {
        return responder(ventas.findById(id).orElseThrow(() -> VentaException.noEncontrado(id)));
    }

    @Transactional(readOnly = true)
    public List<VentaResponse> listar() {
        return ventas.findAllByOrderByFechaDesc().stream().map(this::responder).toList();
    }

    @Transactional(readOnly = true)
    public List<VentaResponse> listarDelDia() {
        LocalDate hoy = ZonaHoraria.hoy();
        return ventas.findAllByFechaBetweenOrderByFechaDesc(
                ZonaHoraria.inicioDelDia(hoy), ZonaHoraria.finExclusivoDelDia(hoy))
                .stream().map(this::responder).toList();
    }

    /** Corrige únicamente cliente y referencia; ítems, totales y estado quedan intactos. */
    @Transactional
    public VentaResponse editarCabecera(Long id, String cliente, String referencia) {
        Venta venta = ventas.findByIdForUpdate(id)
                .orElseThrow(() -> VentaException.noEncontrado(id));
        if (!"CONFIRMADA".equals(venta.getEstado())) {
            throw VentaException.conflicto("Solo se puede editar la cabecera de una venta confirmada.");
        }
        jdbc.update("UPDATE ventas SET cliente=?, referencia=? WHERE id=?",
                textoOpcional(cliente, 120), textoOpcional(referencia, 120), id);
        return responder(venta);
    }

    /**
     * Anula conservando el historial. Devuelve el stock por los mismos lotes y unidades,
     * registra una reversa auditada y no genera un nuevo evento outbox.
     */
    @Transactional
    public VentaResponse anular(Long id, String motivo) {
        String motivoLimpio = textoOpcional(motivo, 300);
        if (motivoLimpio == null) {
            throw VentaException.invalido("Indique el motivo de la anulación.");
        }
        Venta venta = ventas.findByIdForUpdate(id)
                .orElseThrow(() -> VentaException.noEncontrado(id));
        if ("ANULADA".equals(venta.getEstado())) {
            return responder(venta);
        }
        if (!"CONFIRMADA".equals(venta.getEstado())) {
            throw VentaException.conflicto("La venta no se puede anular desde su estado actual.");
        }
        Auditoria auditoria = proveedorAuditoria.obtener();
        List<VentaDetalle> items = detalles.findByVentaIdOrderByIdAsc(id);
        for (VentaDetalle detalle : items) {
            if (detalle.getTipo() != TipoItemVenta.PRODUCTO) {
                continue;
            }
            Long varianteId = jdbc.queryForObject(
                    "SELECT variante_id FROM venta_detalles WHERE id=?", Long.class, detalle.getId());
            if (varianteId == null) {
                continue;
            }
            Producto producto = productos.findByIdForUpdate(detalle.getReferenciaId())
                    .orElseThrow(() -> VentaException.invalido(
                            "No existe el producto referenciado en la venta."));
            entityManager.refresh(producto);
            int anterior = producto.getStockActual();
            MovimientoInventario reversa = movimientos.saveAndFlush(
                    MovimientoInventario.registrarConAuditoria(
                            producto, TipoMovimiento.ENTRADA, anterior,
                            detalle.getCantidad(), anterior + detalle.getCantidad(),
                            "Anulación de venta " + id + " · " + motivoLimpio, id,
                            auditoria.usuarioId(), auditoria.nombreParaAuditoria()));
            jdbc.update("""
                    UPDATE movimientos_inventario SET variante_id=?, clase='venta_reversa'
                    WHERE id=?
                    """, varianteId, reversa.getId());
            Long salidaId = jdbc.queryForList("""
                    SELECT id FROM movimientos_inventario
                    WHERE venta_id=? AND variante_id=? AND clase='venta'
                    ORDER BY id DESC LIMIT 1
                    """, Long.class, id, varianteId).stream().findFirst().orElse(null);
            BigDecimal costoUnitario = jdbc.queryForObject(
                    "SELECT costo_unitario FROM venta_detalles WHERE id=?",
                    BigDecimal.class, detalle.getId());
            tienda.devolverConsumo(salidaId, reversa.getId(), varianteId, detalle.getCantidad(),
                    costoUnitario == null ? BigDecimal.ZERO : costoUnitario);
            tienda.devolverUnidades(id, varianteId);
        }
        venta.anular(motivoLimpio, auditoria);
        ventas.saveAndFlush(venta);
        return responder(venta);
    }

    private VentaResponse responder(Venta venta) {
        List<VentaDetalle> detallesVenta = detalles.findByVentaIdOrderByIdAsc(venta.getId());
        VentaExtras extras = jdbc.query("""
                SELECT cliente, referencia, descuento, costo_total, ganancia, costo_registrado
                FROM ventas WHERE id=?
                """, rs -> {
                    if (!rs.next()) {
                        return VentaExtras.VACIO;
                    }
                    return new VentaExtras(rs.getString("cliente"), rs.getString("referencia"),
                            importe(rs.getBigDecimal("descuento")),
                            importe(rs.getBigDecimal("costo_total")),
                            rs.getBigDecimal("ganancia") == null ? BigDecimal.ZERO
                                    : importe(rs.getBigDecimal("ganancia")),
                            rs.getBoolean("costo_registrado"));
                }, venta.getId());
        Map<Long, VentaDetalleExtras> extrasDetalles = new LinkedHashMap<>();
        jdbc.query("""
                SELECT id, variante_id, costo_unitario, costo_subtotal FROM venta_detalles WHERE venta_id=?
                """, rs -> {
                    BigDecimal unitario = rs.getBigDecimal("costo_unitario");
                    BigDecimal subtotal = rs.getBigDecimal("costo_subtotal");
                    extrasDetalles.put(rs.getLong("id"), new VentaDetalleExtras(
                            (Long) rs.getObject("variante_id"),
                            unitario == null ? BigDecimal.ZERO : importe(unitario),
                            subtotal == null ? BigDecimal.ZERO : importe(subtotal)));
                }, venta.getId());
        return VentaResponse.desde(venta, detallesVenta, extras, extrasDetalles);
    }

    private VarianteResponse resolverVariante(Producto producto, ItemConsolidado item) {
        List<VarianteResponse> variantes = tienda.variantes(producto.getId());
        if (variantes.isEmpty()) {
            throw VentaException.invalido("El producto " + producto.getCodigo()
                    + " no tiene una variante vendible.");
        }
        if (item.varianteId() == null) {
            return variantes.get(0);
        }
        return variantes.stream()
                .filter(v -> v.id().equals(item.varianteId()))
                .findFirst()
                .orElseThrow(() -> VentaException.invalido("La variante no pertenece al producto "
                        + producto.getCodigo() + "."));
    }

    private void guardarOutbox(Venta venta) {
        UUID eventId = UUID.randomUUID();
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("eventId", eventId.toString());
        payload.put("eventType", EVENT_TYPE);
        payload.put("schemaVersion", SCHEMA_VERSION);
        payload.put("occurredAt", Instant.now().toString());
        payload.put("ventaId", venta.getId());
        payload.put("total", venta.getTotal().toPlainString());
        payload.put("totalProductos", venta.getTotalProductos().toPlainString());
        payload.put("totalServicios", venta.getTotalServicios().toPlainString());
        payload.put("moneda", MONEDA);
        String json;
        try {
            json = objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("No fue posible serializar el evento de la venta.", ex);
        }
        outbox.saveAndFlush(OutboxEvento.nuevo(eventId, EVENT_TYPE, SCHEMA_VERSION,
                EXCHANGE_NAME, ROUTING_KEY, "venta", venta.getId(), json));
    }

    private void bloquearClave(String clave) {
        entityManager.createNativeQuery(
                        "SELECT pg_advisory_xact_lock(hashtext(:clave)::bigint)")
                .setParameter("clave", clave)
                .getResultList();
    }

    private String validarClave(String texto) {
        if (texto == null || texto.isBlank()) {
            throw VentaException.invalido("La clave de idempotencia es obligatoria.");
        }
        try {
            return UUID.fromString(texto.trim()).toString().toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException ex) {
            throw VentaException.invalido("La clave de idempotencia debe ser un UUID válido.");
        }
    }

    private List<ItemConsolidado> consolidar(List<VentaItemRequest> items) {
        if (items == null || items.isEmpty()) {
            throw VentaException.invalido("Agregue al menos un producto o servicio a la venta.");
        }
        Map<String, ItemConsolidado> consolidados = new LinkedHashMap<>();
        for (VentaItemRequest item : items) {
            if (item == null) {
                throw VentaException.invalido("Hay un ítem vacío en la solicitud.");
            }
            TipoItemVenta tipo = tipo(item.tipo());
            Long referenciaId = item.referenciaId();
            if (referenciaId == null || referenciaId <= 0) {
                throw VentaException.invalido("La referencia del producto o servicio es obligatoria.");
            }
            Integer cantidad = item.cantidad();
            if (cantidad == null || cantidad <= 0) {
                throw VentaException.invalido("La cantidad debe ser un entero positivo.");
            }
            Long varianteId = item.varianteId();
            BigDecimal precio = item.precioUnitario();
            if (precio != null) {
                precio = importe(precio, "precio cobrado");
            }
            String claveItem = tipo.name() + ":" + referenciaId
                    + ":" + (varianteId == null ? "auto" : varianteId)
                    + ":" + (precio == null ? "sugerido" : precio.toPlainString());
            ItemConsolidado actual = consolidados.get(claveItem);
            List<Long> unidades = item.unidadIds() == null ? List.of() : item.unidadIds();
            if (actual == null) {
                consolidados.put(claveItem, new ItemConsolidado(tipo, referenciaId, cantidad,
                        varianteId, precio, unidades));
            } else {
                int suma;
                try {
                    suma = Math.addExact(actual.cantidad(), cantidad);
                } catch (ArithmeticException ex) {
                    throw VentaException.invalido("La cantidad consolidada supera el límite permitido.");
                }
                List<Long> todas = new ArrayList<>(actual.unidadIds());
                todas.addAll(unidades);
                consolidados.put(claveItem, new ItemConsolidado(tipo, referenciaId, suma,
                        varianteId, precio, todas));
            }
        }
        return consolidados.values().stream()
                .sorted(Comparator.comparing((ItemConsolidado item) -> item.tipo().name())
                        .thenComparing(ItemConsolidado::referenciaId)
                        .thenComparing(item -> item.varianteId() == null ? 0 : item.varianteId()))
                .toList();
    }

    private TipoItemVenta tipo(String texto) {
        if (texto == null || texto.isBlank()) {
            throw VentaException.invalido("Indique si el ítem es producto o servicio.");
        }
        try {
            return TipoItemVenta.valueOf(texto.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw VentaException.invalido("El tipo de ítem debe ser PRODUCTO o SERVICIO.");
        }
    }

    private BigDecimal importe(BigDecimal valor) {
        if (valor == null) {
            return BigDecimal.ZERO;
        }
        return valor.setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal importe(BigDecimal valor, String campo) {
        return importe(valor, campo, Importes.MAX_UNITARIO);
    }

    private BigDecimal importe(BigDecimal valor, String campo, BigDecimal maximo) {
        try {
            return Importes.entrada(valor, campo, maximo);
        } catch (IllegalArgumentException ex) {
            throw VentaException.invalido(campo, ex.getMessage());
        }
    }

    private BigDecimal subtotal(BigDecimal precio, int cantidad, String campo) {
        try {
            return Importes.subtotal(precio, cantidad, campo);
        } catch (IllegalArgumentException ex) {
            throw VentaException.invalido(campo, ex.getMessage());
        }
    }

    private BigDecimal suma(BigDecimal actual, BigDecimal sumando, String campo) {
        try {
            return Importes.suma(actual, sumando, campo);
        } catch (IllegalArgumentException ex) {
            throw VentaException.invalido(campo, ex.getMessage());
        }
    }

    private BigDecimal descuento(BigDecimal valor) {
        if (valor == null) {
            return BigDecimal.ZERO.setScale(2);
        }
        return importe(valor, "descuento", Importes.MAX_TOTAL);
    }

    private String textoOpcional(String valor, int maxima) {
        if (valor == null || valor.trim().isEmpty()) {
            return null;
        }
        String texto = valor.trim();
        if (texto.length() > maxima) {
            throw VentaException.invalido("El texto no puede superar " + maxima + " caracteres.");
        }
        return texto;
    }

    /** Formato anterior: se conserva para que reintentos de ventas ya registradas sigan siendo idempotentes. */
    private String hashSolicitudLegacy(List<ItemConsolidado> items) {
        StringBuilder canonico = new StringBuilder("v1;");
        for (ItemConsolidado item : items) {
            canonico.append(item.tipo().name())
                    .append('|').append(item.referenciaId())
                    .append('|').append(item.cantidad())
                    .append(';');
        }
        return sha256(canonico.toString());
    }

    private String hashSolicitud(List<ItemConsolidado> items, BigDecimal descuento,
                                 String cliente, String referencia) {
        StringBuilder canonico = new StringBuilder("v2;");
        canonico.append(cliente == null ? "" : cliente).append('|')
                .append(referencia == null ? "" : referencia).append('|')
                .append(descuento.toPlainString()).append(';');
        for (ItemConsolidado item : items) {
            canonico.append(item.tipo().name())
                    .append('|').append(item.referenciaId())
                    .append('|').append(item.cantidad())
                    .append('|').append(item.varianteId() == null ? "auto" : item.varianteId())
                    .append('|').append(item.precioUnitario() == null ? "sugerido"
                            : item.precioUnitario().toPlainString())
                    .append('|').append(item.unidadIds().stream()
                            .map(String::valueOf).collect(java.util.stream.Collectors.joining(",")))
                    .append(';');
        }
        return sha256(canonico.toString());
    }

    private String sha256(String canonico) {
        try {
            byte[] resumen = MessageDigest.getInstance("SHA-256")
                    .digest(canonico.getBytes(StandardCharsets.UTF_8));
            StringBuilder hexadecimal = new StringBuilder(64);
            for (byte bytes : resumen) {
                hexadecimal.append(String.format("%02x", bytes & 0xff));
            }
            return hexadecimal.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 no está disponible en este entorno.", ex);
        }
    }

    private record ItemConsolidado(TipoItemVenta tipo, Long referenciaId, int cantidad,
                                   Long varianteId, BigDecimal precioUnitario, List<Long> unidadIds) {
    }

    private record DetalleCalculado(ItemConsolidado item, String nombre, String codigo,
                                    BigDecimal precio, BigDecimal subtotal, Long varianteId) {
    }
}
