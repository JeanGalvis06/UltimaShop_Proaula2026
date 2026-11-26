package com.ultimashop.tienda.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ultimashop.comun.Auditoria;
import com.ultimashop.comun.ProveedorAuditoria;
import com.ultimashop.tienda.TiendaException;
import com.ultimashop.tienda.dto.CompraLineaRequest;
import com.ultimashop.tienda.dto.CompraLineaResponse;
import com.ultimashop.tienda.dto.CompraRequest;
import com.ultimashop.tienda.dto.CompraResponse;
import com.ultimashop.tienda.dto.LoteResponse;
import com.ultimashop.tienda.dto.UnidadResponse;
import com.ultimashop.tienda.dto.VarianteDetalleResponse;
import com.ultimashop.tienda.dto.VarianteRequest;
import com.ultimashop.tienda.dto.VarianteResponse;

/** Reglas de catálogo extendido, lotes, FIFO, pedidos y recepción. */
@Service
public class TiendaService {

    private static final BigDecimal MAX_IMPORTE = new BigDecimal("9999999999.99");

    private final JdbcTemplate jdbc;
    private final ProveedorAuditoria proveedorAuditoria;
    private final ObjectMapper objectMapper;

    public TiendaService(JdbcTemplate jdbc, ProveedorAuditoria proveedorAuditoria,
                         ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.proveedorAuditoria = proveedorAuditoria;
        this.objectMapper = objectMapper;
    }

    /* ------------------------------------------------------------------ */
    /* Catálogo y variantes                                                */
    /* ------------------------------------------------------------------ */

    @Transactional
    public Long crearVarianteInicial(Long productoId, String sku, String color, String version,
                                     String presentacion, BigDecimal precio, int minimo,
                                     String seguimiento) {
        return crearVariante(productoId, new VarianteRequest(
                sku, color, version, presentacion, precio, minimo, seguimiento));
    }

    @Transactional
    public VarianteResponse agregarVariante(Long productoId, VarianteRequest solicitud) {
        crearVariante(productoId, solicitud);
        return variantes(productoId).stream()
                .filter(v -> v.sku().equalsIgnoreCase(solicitud.sku().trim()))
                .findFirst()
                .orElseThrow(() -> TiendaException.conflicto("No fue posible consultar la variante creada."));
    }

    /** Edita datos descriptivos y precio sin cambiar producto, seguimiento ni actividad. */
    @Transactional
    public VarianteResponse editarVariante(Long id, VarianteRequest solicitud) {
        variante(id);
        String sku = textoObligatorio(solicitud.sku(), "sku", 60).toUpperCase(Locale.ROOT);
        if (jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM variantes WHERE lower(sku)=lower(?) AND id<>?)
                """, Boolean.class, sku, id)) {
            throw TiendaException.conflicto("sku", "Ya existe una variante con el SKU " + sku + ".");
        }
        jdbc.update("""
                UPDATE variantes
                   SET sku=?, color=?, version=?, presentacion=?, precio_sugerido=?, stock_minimo=?,
                       updated_at=now()
                 WHERE id=?
                """, sku, textoOpcional(solicitud.color(), 120),
                textoOpcional(solicitud.version(), 120), textoOpcional(solicitud.presentacion(), 120),
                importe(solicitud.precioSugerido(), "precio sugerido"), minimo(solicitud.stockMinimo()),
                id);
        return variante(id);
    }

    private Long crearVariante(Long productoId, VarianteRequest solicitud) {
        if (productoId == null || !jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM productos WHERE id=?)",
                Boolean.class, productoId)) {
            throw TiendaException.noEncontrado("No existe el producto con identificador " + productoId + ".");
        }
        String sku = textoObligatorio(solicitud.sku(), "sku", 60).toUpperCase(Locale.ROOT);
        if (jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM variantes WHERE lower(sku)=lower(?))",
                Boolean.class, sku)) {
            throw TiendaException.conflicto("sku", "Ya existe una variante con el SKU " + sku + ".");
        }
        String seguimiento = solicitud.seguimiento() == null ? "cantidad"
                : solicitud.seguimiento().trim().toLowerCase(Locale.ROOT);
        if (!seguimiento.equals("cantidad") && !seguimiento.equals("unidad")) {
            throw TiendaException.invalido("seguimiento", "El seguimiento debe ser cantidad o unidad.");
        }
        return jdbc.queryForObject("""
                INSERT INTO variantes (producto_id, sku, color, version, presentacion,
                                       precio_sugerido, stock_minimo, seguimiento, activo)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)
                RETURNING id
                """, Long.class, productoId, sku,
                textoOpcional(solicitud.color(), 120), textoOpcional(solicitud.version(), 120),
                textoOpcional(solicitud.presentacion(), 120),
                importe(solicitud.precioSugerido(), "precio sugerido"),
                minimo(solicitud.stockMinimo()), seguimiento);
    }

    @Transactional(readOnly = true)
    public List<VarianteResponse> variantes(Long productoId) {
        return jdbc.query("""
                SELECT v.id, v.producto_id, p.codigo, p.nombre, v.sku, v.color, v.version,
                       v.presentacion, v.precio_sugerido, v.stock_minimo, v.seguimiento, v.activo,
                       COALESCE(SUM(l.restante), 0) AS stock,
                       COALESCE(SUM(l.costo_restante), 0) AS valor,
                       CASE WHEN COALESCE(SUM(l.restante), 0) = 0 THEN v.precio_sugerido
                            ELSE COALESCE(SUM(l.costo_restante), 0) / SUM(l.restante) END AS promedio
                FROM variantes v
                JOIN productos p ON p.id = v.producto_id
                LEFT JOIN lotes l ON l.variante_id = v.id
                WHERE (CAST(? AS BIGINT) IS NULL OR v.producto_id = CAST(? AS BIGINT))
                GROUP BY v.id, p.codigo, p.nombre
                ORDER BY v.id
                """, (rs, row) -> mapVariante(rs, "promedio"), productoId, productoId);
    }

    @Transactional(readOnly = true)
    public VarianteDetalleResponse detalleVariante(Long id) {
        List<VarianteResponse> encontradas = variantes(null).stream().filter(v -> v.id().equals(id)).toList();
        if (encontradas.isEmpty()) {
            throw TiendaException.noEncontrado("No existe la variante con identificador " + id + ".");
        }
        List<LoteResponse> lotes = jdbc.query("""
                SELECT l.id, l.cantidad, l.restante, l.costo_unitario, l.costo_total,
                       l.costo_restante, l.origen, l.fecha, l.compra_linea_id, cl.compra_id
                FROM lotes l
                LEFT JOIN compra_lineas cl ON cl.id = l.compra_linea_id
                LEFT JOIN compras c ON c.id = cl.compra_id
                WHERE l.variante_id = ?
                ORDER BY l.fecha, l.created_at, l.id
                """, (rs, row) -> new LoteResponse(
                        rs.getLong("id"), rs.getInt("cantidad"), rs.getInt("restante"),
                        dinero(rs, "costo_unitario"), dinero(rs, "costo_total"),
                        dinero(rs, "costo_restante"), rs.getString("origen"),
                        rs.getDate("fecha").toLocalDate(), (Long) rs.getObject("compra_id")), id);
        List<UnidadResponse> unidades = jdbc.query("""
                SELECT id, serial, estado FROM unidades_inventario
                WHERE variante_id = ? ORDER BY id
                """, (rs, row) -> new UnidadResponse(rs.getLong("id"),
                        String.format("US-%06d", rs.getLong("id")), rs.getString("serial"),
                        rs.getString("estado")), id);
        List<String> destinos = jdbc.queryForList("""
                SELECT COALESCE(m.motivo, m.clase) FROM movimientos_inventario m
                WHERE m.variante_id = ? ORDER BY m.id DESC LIMIT 20
                """, String.class, id);
        return new VarianteDetalleResponse(encontradas.get(0), lotes, unidades, destinos);
    }

    @Transactional
    public void registrarAjuste(Long varianteId, int cantidadFinal, String motivo, Long movimientoId) {
        if (cantidadFinal < 0) {
            throw TiendaException.invalido("cantidadFinal",
                    "La cantidad final no puede ser negativa.");
        }
        VarianteResponse variante = variante(varianteId);
        int anterior = variante.stock();
        int cambio = cantidadFinal - anterior;
        if (cambio == 0) {
            return;
        }
        if (cambio > 0) {
            abrirLote(varianteId, cambio, variante.costoPromedio(), "AJUSTE", LocalDate.now(),
                    null, movimientoId);
        } else {
            Consumo consumo = consumirFifo(varianteId, -cambio);
            registrarEnMovimiento(movimientoId, consumo);
        }
    }

    @Transactional
    public void cambiarActivoVariantes(Long productoId, boolean activo) {
        jdbc.update("UPDATE variantes SET activo=?, updated_at=now() WHERE producto_id=?",
                activo, productoId);
    }

    @Transactional(readOnly = true)
    public VarianteResponse variante(Long id) {
        return variantes(null).stream().filter(v -> v.id().equals(id)).findFirst()
                .orElseThrow(() -> TiendaException.noEncontrado("No existe la variante con identificador " + id + "."));
    }

    /* ------------------------------------------------------------------ */
    /* Lotes, FIFO y unidades                                              */
    /* ------------------------------------------------------------------ */

    /** Abre un lote. El producto ya debe estar bloqueado por el llamador. */
    @Transactional
    public Long abrirLote(Long varianteId, int cantidad, BigDecimal costoUnitario, String origen,
                          LocalDate fecha, Long compraLineaId, Long movimientoId) {
        if (cantidad <= 0) {
            throw TiendaException.invalido("La cantidad del lote debe ser positiva.");
        }
        BigDecimal unitario = importe(costoUnitario, "costo unitario");
        BigDecimal total = unitario.multiply(BigDecimal.valueOf(cantidad)).setScale(2, RoundingMode.HALF_UP);
        Long productoId = jdbc.queryForObject("SELECT producto_id FROM variantes WHERE id=?",
                Long.class, varianteId);
        Long loteId = jdbc.queryForObject("""
                INSERT INTO lotes (variante_id, cantidad, restante, costo_unitario,
                                   costo_total, costo_restante, origen, fecha, compra_linea_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, varianteId, cantidad, cantidad, unitario, total, total,
                origen, fecha, compraLineaId);
        if (movimientoId != null) {
            jdbc.update("INSERT INTO movimiento_lotes(movimiento_id,lote_id,cantidad,costo) VALUES(?,?,?,?)",
                    movimientoId, loteId, cantidad, total);
        }
        actualizarCostoPromedio(productoId, varianteId);
        return loteId;
    }

    /**
     * Consume lotes en FIFO. Bloquea la variante y devuelve el costo histórico
     * realmente retirado, conservando los centavos residuales de cada lote.
     */
    @Transactional
    public Consumo consumirFifo(Long varianteId, int cantidad) {
        if (cantidad <= 0) {
            throw TiendaException.invalido("La cantidad a consumir debe ser positiva.");
        }
        jdbc.queryForObject("SELECT id FROM variantes WHERE id=? FOR UPDATE", Long.class, varianteId);
        int disponible = stock(varianteId);
        if (disponible < cantidad) {
            throw TiendaException.conflicto("Stock insuficiente: hay " + disponible
                    + " unidades y se solicitan " + cantidad + ".");
        }
        List<LoteFifo> lotes = jdbc.query("""
                SELECT id, cantidad, restante, costo_total, costo_restante
                FROM lotes
                WHERE variante_id=? AND restante > 0
                ORDER BY fecha, created_at, id
                FOR UPDATE
                """, (rs, row) -> new LoteFifo(rs.getLong("id"), rs.getInt("cantidad"),
                        rs.getInt("restante"), dinero(rs, "costo_total"),
                        dinero(rs, "costo_restante")), varianteId);
        int pendiente = cantidad;
        BigDecimal costoTotal = BigDecimal.ZERO;
        List<LoteConsumido> consumidos = new ArrayList<>();
        for (LoteFifo lote : lotes) {
            if (pendiente == 0) {
                break;
            }
            int toma = Math.min(pendiente, lote.restante());
            BigDecimal costoParte;
            if (toma == lote.restante()) {
                costoParte = lote.costoRestante();
            } else {
                BigDecimal nuevoRestante = lote.costoTotal()
                        .multiply(BigDecimal.valueOf(lote.restante() - toma))
                        .divide(BigDecimal.valueOf(lote.cantidad()), 2, RoundingMode.HALF_UP);
                costoParte = lote.costoRestante().subtract(nuevoRestante);
                jdbc.update("UPDATE lotes SET restante=?, costo_restante=? WHERE id=?",
                        lote.restante() - toma, nuevoRestante, lote.id());
            }
            if (toma == lote.restante()) {
                jdbc.update("UPDATE lotes SET restante=0, costo_restante=0 WHERE id=?", lote.id());
            }
            pendiente -= toma;
            costoTotal = costoTotal.add(costoParte);
            consumidos.add(new LoteConsumido(lote.id(), toma, costoParte));
        }
        if (pendiente > 0) {
            throw TiendaException.conflicto("No fue posible consumir el stock solicitado.");
        }
        Long productoId = jdbc.queryForObject("SELECT producto_id FROM variantes WHERE id=?",
                Long.class, varianteId);
        actualizarCostoPromedio(productoId, varianteId);
        return new Consumo(cantidad, costoTotal.setScale(2, RoundingMode.HALF_UP), consumidos);
    }

    @Transactional
    public void retirarUnidades(List<Long> unidadIds, int cantidad) {
        retirarUnidades(unidadIds, cantidad, null);
    }

    @Transactional
    public void retirarUnidades(List<Long> unidadIds, int cantidad, Long ventaId) {
        if (unidadIds == null || unidadIds.size() != cantidad) {
            throw TiendaException.invalido("Seleccione exactamente " + cantidad + " unidades disponibles.");
        }
        for (Long id : unidadIds) {
            int actualizados = jdbc.update("""
                    UPDATE unidades_inventario SET estado='RETIRADA', venta_id=?
                    WHERE id=? AND estado='DISPONIBLE'
                    """, ventaId, id);
            if (actualizados != 1) {
                throw TiendaException.conflicto("Una de las unidades seleccionadas ya no está disponible.");
            }
        }
    }

    /** Devuelve al estado disponible las unidades retiradas por una venta al anularla. */
    @Transactional
    public void devolverUnidades(Long ventaId, Long varianteId) {
        if (ventaId == null) {
            return;
        }
        if (varianteId == null) {
            jdbc.update("""
                    UPDATE unidades_inventario SET estado='DISPONIBLE', venta_id=NULL
                    WHERE venta_id=? AND estado='RETIRADA'
                    """, ventaId);
        } else {
            jdbc.update("""
                    UPDATE unidades_inventario SET estado='DISPONIBLE', venta_id=NULL
                    WHERE venta_id=? AND variante_id=? AND estado='RETIRADA'
                    """, ventaId, varianteId);
        }
    }

    @Transactional
    public void registrarEnMovimiento(Long movimientoId, Consumo consumo) {
        if (movimientoId == null) {
            return;
        }
        for (LoteConsumido lote : consumo.lotes()) {
            jdbc.update("""
                    INSERT INTO movimiento_lotes(movimiento_id,lote_id,cantidad,costo)
                    VALUES(?,?,?,?)
                    ON CONFLICT (movimiento_id, lote_id) DO NOTHING
                    """, movimientoId, lote.loteId(), -lote.cantidad(), lote.costo().negate());
        }
        jdbc.update("UPDATE movimientos_inventario SET costo=? WHERE id=?",
                consumo.costo().negate(), movimientoId);
    }

    /**
     * Revierte exactamente los lotes consumidos por una salida. Conserva el costo histórico y
     * deja constancia positiva en el movimiento de reversa. Si el lote ya no existe, abre uno
     * nuevo con el costo registrado en el detalle de la venta.
     */
    @Transactional
    public void devolverConsumo(Long movimientoSalidaId, Long movimientoEntradaId,
                                Long varianteId, int cantidad, BigDecimal costoUnitarioFallback) {
        List<LoteConsumido> lotes = jdbc.query("""
                SELECT lote_id, -cantidad AS cantidad, -costo AS costo
                FROM movimiento_lotes WHERE movimiento_id=? ORDER BY lote_id
                """, (rs, fila) -> new LoteConsumido(rs.getLong("lote_id"),
                        rs.getInt("cantidad"), dinero(rs, "costo")), movimientoSalidaId);
        if (lotes.isEmpty()) {
            abrirLote(varianteId, cantidad, costoUnitarioFallback, "AJUSTE", LocalDate.now(),
                    null, movimientoEntradaId);
            return;
        }
        BigDecimal total = BigDecimal.ZERO;
        for (LoteConsumido lote : lotes) {
            jdbc.update("UPDATE lotes SET restante=restante+?, costo_restante=costo_restante+? WHERE id=?",
                    lote.cantidad(), lote.costo(), lote.loteId());
            jdbc.update("""
                    INSERT INTO movimiento_lotes(movimiento_id,lote_id,cantidad,costo)
                    VALUES(?,?,?,?)
                    """, movimientoEntradaId, lote.loteId(), lote.cantidad(), lote.costo());
            total = total.add(lote.costo());
        }
        jdbc.update("UPDATE movimientos_inventario SET costo=? WHERE id=?",
                total.setScale(2, RoundingMode.HALF_UP), movimientoEntradaId);
        Long productoId = jdbc.queryForObject("SELECT producto_id FROM variantes WHERE id=?",
                Long.class, varianteId);
        actualizarCostoPromedio(productoId, varianteId);
    }

    @Transactional(readOnly = true)
    public int stock(Long varianteId) {
        Integer valor = jdbc.queryForObject("""
                SELECT COALESCE(SUM(restante), 0) FROM lotes WHERE variante_id=?
                """, Integer.class, varianteId);
        return valor == null ? 0 : valor;
    }

    private void actualizarCostoPromedio(Long productoId, Long varianteId) {
        jdbc.update("""
                UPDATE productos p SET costo = COALESCE((
                    SELECT SUM(costo_restante) / NULLIF(SUM(restante), 0)
                    FROM lotes WHERE variante_id=?), p.costo)
                WHERE p.id=?
                """, varianteId, productoId);
    }

    /* ------------------------------------------------------------------ */
    /* Compras y recepción                                                 */
    /* ------------------------------------------------------------------ */

    @Transactional
    public CompraResponse crearCompra(CompraRequest solicitud) {
        String clave = claveSolicitud(solicitud.claveSolicitud());
        String hash = hashCompra(solicitud);
        CompraResponse existente = buscarCompraPorClave(clave);
        if (existente != null) {
            if (!hash.equals(hashCompraExistente(clave))) {
                throw TiendaException.conflicto("La clave de solicitud ya se usó con otros datos.");
            }
            return existente;
        }
        String proveedor = textoObligatorio(solicitud.proveedor(), "proveedor", 120);
        String referencia = textoOpcional(solicitud.referencia(), 120);
        LocalDate fecha = solicitud.fecha();
        if (fecha == null || fecha.isAfter(LocalDate.now())) {
            throw TiendaException.invalido("fecha", "La fecha de la compra no puede ser futura.");
        }
        BigDecimal adicional = importe(solicitud.costoAdicional(), "costo adicional");
        String estado = solicitud.estado() == null ? "BORRADOR" : solicitud.estado().trim().toUpperCase(Locale.ROOT);
        if (!List.of("BORRADOR", "PEDIDO", "CANCELADO").contains(estado)) {
            throw TiendaException.invalido("estado", "El estado inicial debe ser BORRADOR, PEDIDO o CANCELADO.");
        }
        Long id = jdbc.queryForObject("""
                INSERT INTO compras(clave_solicitud,payload_hash,proveedor,referencia,fecha,costo_adicional,estado)
                VALUES(?,?,?,?,?,?,?)
                RETURNING id
                """, Long.class, UUID.fromString(clave), hash, proveedor, referencia, fecha, adicional, estado);
        guardarLineas(id, solicitud.lineas());
        return compra(id);
    }

    @Transactional
    public CompraResponse editarCompra(Long id, CompraRequest solicitud) {
        CompraResponse actual = compra(id);
        if (!actual.estado().equals("BORRADOR")) {
            throw TiendaException.conflicto("Solo se puede editar una compra en borrador.");
        }
        String hash = hashCompra(solicitud);
        jdbc.update("""
                UPDATE compras SET payload_hash=?, proveedor=?, referencia=?, fecha=?, costo_adicional=?
                WHERE id=?
                """, hash, textoObligatorio(solicitud.proveedor(), "proveedor", 120),
                textoOpcional(solicitud.referencia(), 120), solicitud.fecha(),
                importe(solicitud.costoAdicional(), "costo adicional"), id);
        jdbc.update("DELETE FROM compra_lineas WHERE compra_id=?", id);
        guardarLineas(id, solicitud.lineas());
        return compra(id);
    }

    @Transactional
    public CompraResponse cambiarEstado(Long id, String estadoSolicitado) {
        CompraResponse actual = compra(id);
        String estado = estadoSolicitado == null ? "" : estadoSolicitado.trim().toUpperCase(Locale.ROOT);
        if (estado.equals("RECIBIDO")) {
            throw TiendaException.invalido("Use la recepción de mercancía para marcar una compra como recibida.");
        }
        if (!List.of("BORRADOR", "PEDIDO", "CANCELADO", "PERDIDO").contains(estado)) {
            throw TiendaException.invalido("estado", "Estado de compra no válido.");
        }
        if (actual.estado().equals("RECIBIDO")) {
            throw TiendaException.conflicto("Una compra recibida no cambia de estado.");
        }
        if (actual.estado().equals("PERDIDO")) {
            throw TiendaException.conflicto("Un pedido perdido es terminal: no cambia de estado ni se recibe.");
        }
        if (actual.estado().equals("CANCELADO") && !estado.equals("BORRADOR")) {
            throw TiendaException.conflicto("Una compra cancelada solo puede volver a borrador.");
        }
        if (estado.equals("PERDIDO") && !actual.estado().equals("PEDIDO")) {
            throw TiendaException.conflicto("Solo se puede marcar como perdido un pedido.");
        }
        jdbc.update("""
                UPDATE compras SET estado=?,
                       perdida_en=CASE WHEN ?='PERDIDO' THEN now() ELSE perdida_en END,
                       updated_at=now()
                WHERE id=?
                """, estado, estado, id);
        return compra(id);
    }

    /** Borrado lógico: solo un borrador puede eliminarse; el registro queda oculto. */
    @Transactional
    public void eliminarCompra(Long id) {
        String estado;
        try {
            estado = jdbc.queryForObject("SELECT estado FROM compras WHERE id=? FOR UPDATE",
                    String.class, id);
        } catch (EmptyResultDataAccessException ex) {
            throw TiendaException.noEncontrado("No existe la compra #" + id + ".");
        }
        if (!estado.equals("BORRADOR")) {
            throw TiendaException.conflicto("Solo se puede eliminar un borrador.");
        }
        jdbc.update("UPDATE compras SET estado='ELIMINADO', eliminada_en=now(), updated_at=now() WHERE id=?",
                id);
    }

    @Transactional
    public CompraResponse recibirCompra(Long id) {
        jdbc.queryForObject("SELECT id FROM compras WHERE id=? FOR UPDATE", Long.class, id);
        CompraResponse compra = compra(id);
        if (compra.estado().equals("RECIBIDO")) {
            return compra;
        }
        if (compra.estado().equals("CANCELADO")) {
            throw TiendaException.conflicto("Una compra cancelada no se puede recibir.");
        }
        if (compra.estado().equals("PERDIDO")) {
            throw TiendaException.conflicto("Un pedido perdido no se puede recibir.");
        }
        BigDecimal base = compra.lineas().stream()
                .map(l -> l.costoUnitario().multiply(BigDecimal.valueOf(l.cantidad())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal extraAcumulado = BigDecimal.ZERO;
        Auditoria auditoria = proveedorAuditoria.obtener();
        List<LineaRecepcion> lineas = new ArrayList<>();
        for (CompraLineaResponse linea : compra.lineas()) {
            VarianteResponse variante = variante(linea.varianteId());
            lineas.add(new LineaRecepcion(linea, variante, BigDecimal.ZERO));
        }
        lineas.sort(Comparator.comparing(l -> l.variante().id()));
        int indice = 0;
        for (LineaRecepcion linea : lineas) {
            CompraLineaResponse datos = linea.linea();
            BigDecimal aporte = datos.costoUnitario().multiply(BigDecimal.valueOf(datos.cantidad()));
            BigDecimal nuevoAcumulado = base.signum() == 0 ? BigDecimal.ZERO : compra.costoAdicional()
                    .multiply(extraAcumulado.add(aporte)).divide(base, 2, RoundingMode.HALF_UP);
            BigDecimal extraLinea = nuevoAcumulado.subtract(extraAcumulado);
            extraAcumulado = nuevoAcumulado;
            if (indice == lineas.size() - 1) {
                extraLinea = compra.costoAdicional().subtract(
                        extraAcumulado.subtract(extraLinea));
            }
            BigDecimal totalLinea = aporte.add(extraLinea);
            BigDecimal costoUnitario = totalLinea.divide(BigDecimal.valueOf(datos.cantidad()), 2,
                    RoundingMode.HALF_UP);
            Long productoId = linea.variante().productoId();
            jdbc.queryForObject("SELECT id FROM productos WHERE id=? FOR UPDATE", Long.class, productoId);
            int anterior = jdbc.queryForObject("SELECT stock_actual FROM productos WHERE id=?",
                    Integer.class, productoId);
            Long loteId = jdbc.queryForObject("""
                    INSERT INTO lotes(variante_id,cantidad,restante,costo_unitario,costo_total,
                                      costo_restante,origen,fecha,compra_linea_id)
                    VALUES(?,?,?,?,?,?,'COMPRA',?,?)
                    RETURNING id
                    """, Long.class, datos.varianteId(), datos.cantidad(), datos.cantidad(),
                    costoUnitario, totalLinea, totalLinea, compra.fecha(), datos.id());
            if (linea.variante().seguimiento().equals("unidad")) {
                List<String> seriales = seriales(datos.id());
                for (String serial : seriales) {
                    jdbc.update("""
                            INSERT INTO unidades_inventario(variante_id,lote_id,serial)
                            VALUES(?,?,?)
                            """, datos.varianteId(), loteId,
                            serial == null || serial.isBlank() || serial.equals("-") ? null : serial);
                }
            }
            jdbc.update("""
                    INSERT INTO movimientos_inventario
                        (producto_id,tipo,cantidad_anterior,cambio,cantidad_resultante,fecha,motivo,
                         usuario_id,usuario_nombre,variante_id,lote_id,compra_id,costo,clase)
                    VALUES(?,'ENTRADA',?,?,?,now(),?,?,?,?,?,?,?, 'compra')
                    """, productoId, anterior, datos.cantidad(), anterior + datos.cantidad(),
                    "Recepción de compra · " + compra.proveedor(), auditoria.usuarioId(),
                    auditoria.nombreParaAuditoria(), datos.varianteId(), loteId, id, totalLinea);
            jdbc.update("INSERT INTO movimiento_lotes(movimiento_id,lote_id,cantidad,costo) "
                            + "SELECT id,?,?,? FROM movimientos_inventario "
                            + "WHERE compra_id=? AND lote_id=? ORDER BY id DESC LIMIT 1",
                    loteId, datos.cantidad(), totalLinea, id, loteId);
            actualizarCostoPromedio(productoId, datos.varianteId());
            indice++;
        }
        jdbc.update("UPDATE compras SET estado='RECIBIDO', confirmada_en=now(), updated_at=now() WHERE id=?", id);
        return compra(id);
    }

    @Transactional(readOnly = true)
    public CompraResponse compra(Long id) {
        Map<String, Object> cabecera;
        try {
            cabecera = jdbc.queryForMap("""
                    SELECT id, clave_solicitud, proveedor, referencia, fecha, estado,
                           costo_adicional, confirmada_en
                    FROM compras WHERE id=?
                    """, id);
        } catch (EmptyResultDataAccessException ex) {
            throw TiendaException.noEncontrado("No existe la compra #" + id + ".");
        }
        if ("ELIMINADO".equals(cabecera.get("estado"))) {
            throw TiendaException.noEncontrado("No existe la compra #" + id + ".");
        }
        List<CompraLineaResponse> lineas = jdbc.query("""
                SELECT cl.id, cl.variante_id, v.sku, p.nombre, cl.cantidad, cl.costo_unitario,
                       COALESCE(jsonb_array_length(cl.seriales), 0) AS seriales,
                       cl.seriales::text AS seriales_json
                FROM compra_lineas cl
                JOIN variantes v ON v.id=cl.variante_id
                JOIN productos p ON p.id=v.producto_id
                WHERE cl.compra_id=?
                ORDER BY cl.id
                """, (rs, row) -> new CompraLineaResponse(
                        rs.getLong("id"), rs.getLong("variante_id"), rs.getString("sku"),
                        rs.getString("nombre"), rs.getInt("cantidad"),
                        dinero(rs, "costo_unitario"), rs.getInt("seriales"),
                        dinero(rs, "costo_unitario").multiply(BigDecimal.valueOf(rs.getInt("cantidad"))),
                        serialesDeJson(rs.getString("seriales_json"))), id);
        BigDecimal total = lineas.stream().map(CompraLineaResponse::subtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .add((BigDecimal) cabecera.get("costo_adicional"));
        Object confirmada = cabecera.get("confirmada_en");
        return new CompraResponse(
                ((Number) cabecera.get("id")).longValue(),
                cabecera.get("clave_solicitud").toString(),
                cabecera.get("proveedor").toString(),
                cabecera.get("referencia") == null ? null : cabecera.get("referencia").toString(),
                ((java.sql.Date) cabecera.get("fecha")).toLocalDate(),
                cabecera.get("estado").toString(),
                (BigDecimal) cabecera.get("costo_adicional"),
                total.setScale(2, RoundingMode.HALF_UP),
                confirmada == null ? null : ((java.sql.Timestamp) confirmada).toInstant(),
                lineas);
    }

    @Transactional(readOnly = true)
    public List<CompraResponse> compras() {
        List<Long> ids = jdbc.queryForList("SELECT id FROM compras WHERE estado <> 'ELIMINADO' ORDER BY id DESC", Long.class);
        return ids.stream().map(this::compra).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> resumen() {
        Map<String, Object> datos = new LinkedHashMap<>();
        datos.put("valorInventario", jdbc.queryForObject(
                "SELECT COALESCE(SUM(costo_restante),0) FROM lotes", BigDecimal.class));
        datos.put("unidadesDisponibles", jdbc.queryForObject(
                "SELECT COALESCE(SUM(restante),0) FROM lotes", Integer.class));
        datos.put("productosReponer", jdbc.queryForObject("""
                SELECT COUNT(*) FROM (
                  SELECT v.id FROM variantes v
                  LEFT JOIN lotes l ON l.variante_id=v.id
                  GROUP BY v.id, v.stock_minimo
                  HAVING COALESCE(SUM(l.restante),0) <= v.stock_minimo
                ) x
                """, Long.class));
        datos.put("comprasPendientes", jdbc.queryForObject(
                "SELECT COUNT(*) FROM compras WHERE estado IN ('BORRADOR','PEDIDO')", Long.class));
        datos.put("comprasRecibidas", jdbc.queryForObject(
                "SELECT COUNT(*) FROM compras WHERE estado='RECIBIDO'", Long.class));
        return datos;
    }

    /* ------------------------------------------------------------------ */
    /* Utilidades                                                          */
    /* ------------------------------------------------------------------ */

    private void guardarLineas(Long compraId, List<CompraLineaRequest> lineas) {
        if (lineas == null || lineas.isEmpty()) {
            throw TiendaException.invalido("Agregue al menos una línea a la compra.");
        }
        for (int indice = 0; indice < lineas.size(); indice++) {
            CompraLineaRequest linea = lineas.get(indice);
            // A10: el error nombra la fila que el usuario ve, no siempre la primera.
            String fila = "lineas[" + indice + "]";
            if (linea.varianteId() == null || !jdbc.queryForObject(
                    "SELECT EXISTS(SELECT 1 FROM variantes WHERE id=?)", Boolean.class, linea.varianteId())) {
                throw TiendaException.invalido(fila + ".varianteId", "La variante seleccionada no existe.");
            }
            if (linea.cantidad() == null || linea.cantidad() < 1 || linea.cantidad() > 10000) {
                throw TiendaException.invalido(fila + ".cantidad", "La cantidad debe estar entre 1 y 10000.");
            }
            String seguimiento = jdbc.queryForObject(
                    "SELECT seguimiento FROM variantes WHERE id=?", String.class, linea.varianteId());
            List<String> seriales = validarSeriales(linea.seriales(), seguimiento, linea.cantidad(), fila);
            BigDecimal costo;
            try {
                costo = importe(linea.costoUnitario(), "costo unitario");
            } catch (TiendaException ex) {
                throw TiendaException.invalido(fila + ".costoUnitario", ex.getMessage());
            }
            try {
                jdbc.update("""
                        INSERT INTO compra_lineas(compra_id,variante_id,cantidad,costo_unitario,seriales)
                        VALUES(?,?,?,?,?::jsonb)
                        """, compraId, linea.varianteId(), linea.cantidad(),
                        costo, objectMapper.writeValueAsString(seriales));
            } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {
                throw new IllegalStateException("No fue posible guardar los seriales.", ex);
            } catch (org.springframework.dao.DataIntegrityViolationException ex) {
                throw TiendaException.conflicto(fila + ".varianteId",
                        "La variante ya aparece en otra línea de esta compra.");
            }
        }
    }

    /** Seriales reales: sin nulos, dentro de VARCHAR(120) y sin duplicados por línea. */
    private List<String> validarSeriales(List<String> seriales, String seguimiento, Integer cantidad, String fila) {
        String campo = fila + ".seriales";
        List<String> resultado = new ArrayList<>();
        Set<String> vistos = new HashSet<>();
        for (String serial : seriales == null ? List.<String>of() : seriales) {
            if (serial == null || serial.trim().isEmpty()) {
                throw TiendaException.invalido(campo, "Hay un serial vacío en esta línea.");
            }
            String valor = serial.trim();
            if (valor.length() > 120) {
                throw TiendaException.invalido(campo, "Cada serial debe tener máximo 120 caracteres.");
            }
            // «-» marca unidades sin serial conocido y se convierte en NULL al recibir.
            if (!"-".equals(valor) && !vistos.add(valor.toLowerCase(Locale.ROOT))) {
                throw TiendaException.invalido(campo, "No repitas seriales dentro de la misma línea.");
            }
            resultado.add(valor);
        }
        if ("unidad".equals(seguimiento) && resultado.size() != (cantidad == null ? 0 : cantidad)) {
            throw TiendaException.invalido(campo,
                    "Esta variante requiere un serial o guion por cada unidad.");
        }
        return resultado;
    }

    private List<String> serialesDeJson(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json,
                    objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
        } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {
            throw new IllegalStateException("Los seriales guardados no son válidos.", ex);
        }
    }

    private List<String> seriales(Long lineaId) {
        return serialesDeJson(jdbc.queryForObject("SELECT seriales::text FROM compra_lineas WHERE id=?",
                String.class, lineaId));
    }

    private CompraResponse buscarCompraPorClave(String clave) {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM compras WHERE clave_solicitud=?::uuid", Long.class, clave);
        return ids.isEmpty() ? null : compra(ids.get(0));
    }

    private String hashCompraExistente(String clave) {
        return jdbc.queryForObject("SELECT payload_hash FROM compras WHERE clave_solicitud=?::uuid",
                String.class, clave);
    }

    private String hashCompra(CompraRequest solicitud) {
        StringBuilder canonico = new StringBuilder("compra-v1;");
        canonico.append(solicitud.proveedor() == null ? "" : solicitud.proveedor().trim())
                .append('|').append(solicitud.referencia() == null ? "" : solicitud.referencia().trim())
                .append('|').append(solicitud.fecha())
                .append('|').append(solicitud.costoAdicional() == null ? "0"
                        : solicitud.costoAdicional().stripTrailingZeros().toPlainString());
        if (solicitud.lineas() != null) {
            solicitud.lineas().stream()
                    .sorted(Comparator.comparing(l -> String.valueOf(l.varianteId())))
                    .forEach(l -> canonico.append('|').append(l.varianteId())
                            .append(':').append(l.cantidad())
                            .append(':').append(l.costoUnitario() == null ? "" : l.costoUnitario()
                                    .stripTrailingZeros().toPlainString())
                            .append(':').append(l.seriales() == null ? "" : String.join(",", l.seriales())));
        }
        return sha256(canonico.toString());
    }

    private String claveSolicitud(String texto) {
        if (texto == null || texto.isBlank()) {
            throw TiendaException.invalido("claveSolicitud", "La clave de solicitud es obligatoria.");
        }
        try {
            return UUID.fromString(texto.trim()).toString().toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException ex) {
            throw TiendaException.invalido("claveSolicitud", "La clave de solicitud debe ser un UUID válido.");
        }
    }

    private VarianteResponse mapVariante(ResultSet rs, String promedioColumna) throws SQLException {
        return new VarianteResponse(
                rs.getLong("id"), rs.getLong("producto_id"), rs.getString("codigo"),
                rs.getString("nombre"), rs.getString("sku"), rs.getString("color"),
                rs.getString("version"), rs.getString("presentacion"),
                dinero(rs, "precio_sugerido"), rs.getInt("stock_minimo"),
                rs.getString("seguimiento"), rs.getBoolean("activo"), rs.getInt("stock"),
                dinero(rs, "valor"), dinero(rs, promedioColumna));
    }

    private static BigDecimal dinero(ResultSet rs, String columna) throws SQLException {
        BigDecimal valor = rs.getBigDecimal(columna);
        return valor == null ? BigDecimal.ZERO : valor.setScale(2, RoundingMode.HALF_UP);
    }

    private String textoObligatorio(String valor, String campo, int maxima) {
        if (valor == null || valor.trim().isEmpty()) {
            throw TiendaException.invalido(campo, "El " + campo + " es obligatorio.");
        }
        String texto = valor.trim();
        if (texto.length() > maxima) {
            throw TiendaException.invalido(campo, "El " + campo + " no puede superar " + maxima + " caracteres.");
        }
        return texto;
    }

    private String textoOpcional(String valor, int maxima) {
        if (valor == null || valor.trim().isEmpty()) {
            return null;
        }
        String texto = valor.trim();
        if (texto.length() > maxima) {
            throw TiendaException.invalido("El texto no puede superar " + maxima + " caracteres.");
        }
        return texto;
    }

    private BigDecimal importe(BigDecimal valor, String campo) {
        if (valor == null) {
            throw TiendaException.invalido("El " + campo + " es obligatorio.");
        }
        if (valor.signum() < 0) {
            throw TiendaException.invalido("El " + campo + " no puede ser negativo.");
        }
        BigDecimal normalizado = valor.stripTrailingZeros();
        if (normalizado.scale() > 2) {
            throw TiendaException.invalido("El " + campo + " admite máximo dos decimales.");
        }
        if (normalizado.compareTo(MAX_IMPORTE) > 0) {
            throw TiendaException.invalido("El " + campo + " supera el límite permitido.");
        }
        return normalizado.setScale(2, RoundingMode.UNNECESSARY);
    }

    private int minimo(Integer valor) {
        if (valor == null || valor < 0) {
            throw TiendaException.invalido("El mínimo no puede ser negativo.");
        }
        return valor;
    }

    private static String sha256(String texto) {
        try {
            byte[] resumen = MessageDigest.getInstance("SHA-256")
                    .digest(texto.getBytes(StandardCharsets.UTF_8));
            StringBuilder hexadecimal = new StringBuilder(64);
            for (byte b : resumen) {
                hexadecimal.append(String.format("%02x", b & 0xff));
            }
            return hexadecimal.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 no está disponible.", ex);
        }
    }

    public record Consumo(int cantidad, BigDecimal costo, List<LoteConsumido> lotes) {
    }

    public record LoteConsumido(Long loteId, int cantidad, BigDecimal costo) {
    }

    private record LoteFifo(Long id, int cantidad, int restante,
                            BigDecimal costoTotal, BigDecimal costoRestante) {
    }

    private record LineaRecepcion(CompraLineaResponse linea, VarianteResponse variante,
                                  BigDecimal extra) {
    }
}
