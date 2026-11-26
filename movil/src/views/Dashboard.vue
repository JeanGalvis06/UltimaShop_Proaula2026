<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../api'
import type { Dashboard, Money } from '../types'
import { cop } from '../types'
import { user } from '../session'
import { useTask } from '../useTask'

type Panel = Dashboard & {
  valorInventario: Money; unidadesDisponibles: number; productosReponer: number;
  comprasPendientes: number; comprasRecibidas: number; ventasTotales: Money;
  gananciaTotal: Money; margenTotal: Money
}
const data = ref<Panel | null>(null)
const actualizado = ref('')
const { busy, error, run } = useTask()
const admin = computed(() => ['ADMIN', 'EMPRENDEDOR'].includes(user.value?.rol ?? ''))
const numero = (v: Money | undefined) => Number.isFinite(Number(v)) ? Number(v) : 0
const cantidad = (v: number) => new Intl.NumberFormat('es-CO').format(v)
const porcentaje = (v: number) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(v)
const netoHoy = computed(() => numero(data.value?.ingresosHoy))
const brutoHoy = computed(() => numero(data.value?.ingresosProductos) + numero(data.value?.ingresosServicios))
const ticket = computed(() => data.value?.ventasHoy ? netoHoy.value / data.value.ventasHoy : 0)
const participacionProductos = computed(() => brutoHoy.value > 0
  ? Math.min(100, Math.max(0, numero(data.value?.ingresosProductos) * 100 / brutoHoy.value)) : 0)
const participacionServicios = computed(() => brutoHoy.value > 0 ? 100 - participacionProductos.value : 0)
const agotados = computed(() => data.value?.productosStockBajo.filter(p => p.stockActual <= 0).length ?? 0)
const margen = computed(() => numero(data.value?.margenTotal))
const ganancia = computed(() => numero(data.value?.gananciaTotal))
const maxVenta = computed(() => Math.max(0, ...(data.value?.ventasRecientes.map(v => numero(v.total)) ?? [])))
const anchoVenta = (v: Money) => `${maxVenta.value > 0 ? Math.max(0, Math.min(100, numero(v) * 100 / maxVenta.value)) : 0}%`
const estiloComposicion = computed(() => ({ background: brutoHoy.value > 0
  ? `conic-gradient(#1d5b89 0% ${participacionProductos.value}%, #8eb6d4 ${participacionProductos.value}% 100%)`
  : '#e4eaf0' }))
const load = () => run(async () => {
  // Un contrato ya existente: evita combinar instantáneas de dos peticiones.
  const respuesta = await api.request<Panel>('/api/dashboard')
  data.value = respuesta
  actualizado.value = new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit', minute: '2-digit', timeZone: respuesta.zonaHoraria || 'America/Bogota'
  }).format(new Date())
})
onMounted(load)
</script>

<template>
  <div class="dashboard-auditado" :aria-busy="busy">
    <section class="page-heading">
      <div><span class="eyebrow">RESUMEN DEL NEGOCIO</span><h1>Hola, {{ user?.nombre }}.</h1>
        <p class="muted">Ventas de hoy, capital en inventario y pendientes en un solo lugar.</p></div>
      <button :disabled="busy" @click="load">{{ busy ? 'Actualizando…' : 'Actualizar' }}</button>
    </section>
    <p v-if="error" role="alert" class="error">{{ error }}
      <button type="button" :disabled="busy" @click="load">Reintentar consulta</button></p>
    <p v-if="error && data" class="notice">Se conserva la última consulta; estos datos pueden haber cambiado.</p>
    <p v-if="busy && !data" role="status" class="empty">Consultando el resumen del negocio…</p>
    <p v-if="actualizado" class="muted small" role="status">Consulta actualizada a las {{ actualizado }} · {{ data?.zonaHoraria }}</p>

    <section class="panel" aria-labelledby="acciones-dashboard">
      <h2 id="acciones-dashboard">Acciones rápidas</h2>
      <div class="dashboard-acciones">
        <RouterLink to="/ventas">Ir a ventas <span aria-hidden="true">→</span></RouterLink>
        <RouterLink v-if="admin" to="/inventario?crear=true">Crear producto <span aria-hidden="true">+</span></RouterLink>
        <RouterLink v-if="admin" to="/inventario?ingresar=true">Ingresar mercancía <span aria-hidden="true">↓</span></RouterLink>
        <RouterLink to="/compras">Ver compras <span aria-hidden="true">→</span></RouterLink>
        <RouterLink v-if="admin" to="/usuarios">Gestionar usuarios <span aria-hidden="true">→</span></RouterLink>
      </div>
    </section>

    <template v-if="data">
      <section v-if="data.productosReponer > 0 || data.comprasPendientes > 0" class="dashboard-alertas" aria-label="Pendientes">
        <RouterLink v-if="data.productosReponer > 0" to="/inventario/variantes" class="aviso-stock">
          <strong>{{ cantidad(data.productosReponer) }} referencias por reponer</strong><small>Revisa las existencias por variante.</small>
        </RouterLink>
        <RouterLink v-if="data.comprasPendientes > 0" to="/compras" class="aviso-compra">
          <strong>{{ cantidad(data.comprasPendientes) }} compras pendientes</strong><small>Borradores y pedidos todavía sin recibir.</small>
        </RouterLink>
      </section>
      <h2>Hoy</h2>
      <section class="dashboard-kpis" aria-label="Indicadores del día">
        <article class="panel"><small>Total cobrado hoy</small><strong>{{ cop(data.ingresosHoy) }}</strong><small>Después de descuentos</small></article>
        <article class="panel"><small>Ventas de hoy</small><strong>{{ cantidad(data.ventasHoy) }}</strong><small>Operaciones confirmadas</small></article>
        <article class="panel"><small>Ticket promedio</small><strong>{{ cop(ticket) }}</strong><small>Total cobrado dividido por ventas</small></article>
        <article class="panel"><small>Referencias por reponer</small><strong>{{ cantidad(data.productosReponer) }}</strong><small>En el mínimo o por debajo</small></article>
      </section>
      <h2>Rentabilidad registrada y capital</h2>
      <section class="dashboard-kpis" aria-label="Indicadores acumulados">
        <article class="panel"><small>Ganancia bruta registrada</small><strong :class="{ perdida: ganancia < 0 }">{{ cop(data.gananciaTotal) }}</strong><small>Según costos históricos registrados</small></article>
        <article class="panel"><small>Margen registrado</small><strong :class="{ perdida: margen < 0 }">{{ porcentaje(margen) }} %</strong><small>No equivale a utilidad neta</small></article>
        <article class="panel"><small>Ventas acumuladas</small><strong>{{ cop(data.ventasTotales) }}</strong><small>Historial completo</small></article>
        <article class="panel"><small>Valor del inventario</small><strong>{{ cop(data.valorInventario) }}</strong><small>Costo restante en lotes</small></article>
      </section>

      <div class="dashboard-columnas">
        <section class="panel" aria-labelledby="composicion-titulo">
          <h2 id="composicion-titulo">Composición antes de descuentos</h2>
          <div class="dashboard-dona" :style="estiloComposicion" aria-hidden="true"><span>Hoy</span></div>
          <p v-if="brutoHoy === 0" class="muted">Sin importes registrados hoy.</p>
          <dl class="dashboard-datos">
            <div><dt>Productos · {{ porcentaje(participacionProductos) }} %</dt><dd>{{ cop(data.ingresosProductos) }}</dd></div>
            <div><dt>Servicios · {{ porcentaje(participacionServicios) }} %</dt><dd>{{ cop(data.ingresosServicios) }}</dd></div>
            <div><dt>Bruto del día</dt><dd>{{ cop(brutoHoy) }}</dd></div>
          </dl>
          <p class="muted small">Esta composición es previa a descuentos; el total cobrado puede ser menor.</p>
        </section>
        <section class="panel" aria-labelledby="ventas-dashboard-titulo">
          <div class="section-title"><h2 id="ventas-dashboard-titulo">Últimas cinco ventas de hoy</h2><RouterLink to="/ventas">Ver todas →</RouterLink></div>
          <p v-if="!data.ventasRecientes.length" class="empty">Todavía no hay ventas registradas hoy.</p>
          <ul v-else class="dashboard-ventas">
            <li v-for="venta in data.ventasRecientes" :key="venta.id">
              <RouterLink :to="`/ventas?venta=${venta.id}`"><span>Venta #{{ venta.id }}</span><strong>{{ cop(venta.total) }}</strong></RouterLink>
              <small>{{ venta.fecha }} · {{ venta.usuarioNombre }}</small>
              <div class="dashboard-barra" aria-hidden="true"><span :style="{ width: anchoVenta(venta.total) }"></span></div>
            </li>
          </ul>
        </section>
        <section class="panel" aria-labelledby="stock-dashboard-titulo">
          <div class="section-title"><h2 id="stock-dashboard-titulo">Alertas de productos</h2><RouterLink to="/inventario?stockBajo=true">Ver inventario →</RouterLink></div>
          <p v-if="!data.productosStockBajo.length" class="empty">Sin alertas de productos registradas.</p>
          <p v-else class="muted small">{{ agotados }} agotados · {{ data.productosStockBajo.length - agotados }} con existencias bajas</p>
          <article v-for="producto in data.productosStockBajo.slice(0, 4)" :key="producto.id" class="row">
            <div><strong>{{ producto.nombre }}</strong><small>{{ producto.codigo }} · Mínimo {{ producto.stockMinimo }}</small></div>
            <span class="pill warning">{{ producto.stockActual <= 0 ? 'Agotado' : `${producto.stockActual} uds.` }}</span>
          </article>
          <RouterLink v-if="data.productosStockBajo.length > 4" to="/inventario?stockBajo=true">Ver {{ data.productosStockBajo.length - 4 }} restantes →</RouterLink>
          <p class="muted small">Aquí se agrupa por producto; el indicador de reposición cuenta variantes.</p>
        </section>
        <section class="panel" aria-labelledby="capital-dashboard-titulo">
          <h2 id="capital-dashboard-titulo">Inventario y compras</h2>
          <dl class="dashboard-datos">
            <div><dt>Unidades disponibles</dt><dd>{{ cantidad(data.unidadesDisponibles) }}</dd></div>
            <div><dt>Compras pendientes</dt><dd>{{ cantidad(data.comprasPendientes) }}</dd></div>
            <div><dt>Compras recibidas</dt><dd>{{ cantidad(data.comprasRecibidas) }}</dd></div>
          </dl>
          <RouterLink to="/compras">Consultar compras →</RouterLink>
        </section>
      </div>
      <section class="panel" aria-labelledby="actividad-dashboard-titulo">
        <div class="section-title"><h2 id="actividad-dashboard-titulo">Última actividad</h2><RouterLink to="/historial">Ver historial →</RouterLink></div>
        <p v-if="!data.ultimosMovimientos.length" class="empty">Todavía no hay movimientos.</p>
        <article v-for="movimiento in data.ultimosMovimientos" :key="movimiento.id" class="row">
          <div><strong>{{ movimiento.nombreProducto }}</strong><small>{{ movimiento.fechaLocal }} · {{ movimiento.motivo }}</small></div>
          <span>{{ movimiento.tipo }} <b>{{ movimiento.cambio > 0 ? '+' : '' }}{{ movimiento.cambio }}</b></span>
        </article>
      </section>
      <p class="muted small">La ganancia bruta no incluye todos los gastos del negocio. Las ventas antiguas sin costo registrado no permiten reconstruir la rentabilidad completa.</p>
    </template>
  </div>
</template>

<style scoped>
.dashboard-auditado h2{font-size:1.05rem}.dashboard-acciones{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px}.dashboard-acciones>a{display:flex;justify-content:space-between;gap:12px;align-items:center;min-height:52px;padding:12px;border:1px solid var(--line);border-radius:10px;background:#f7f9fc;font-weight:650}.dashboard-alertas{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:24px}.dashboard-alertas>a{border:1px solid #ccdce8;border-radius:12px;padding:14px;min-width:0}.dashboard-alertas .aviso-stock{background:#fff8e9;border-color:#e6d3a7;color:#75531a}.dashboard-alertas .aviso-compra{background:#edf5fb}.dashboard-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:24px}.dashboard-kpis article{margin-bottom:0;padding:18px;min-width:0}.dashboard-kpis strong{display:block;font-size:1.45rem;margin:10px 0;overflow-wrap:anywhere;line-height:1.2}.dashboard-columnas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.dashboard-columnas>.panel{min-width:0}.dashboard-datos{margin:14px 0}.dashboard-datos>div{display:flex;justify-content:space-between;gap:14px;padding:12px 0;border-top:1px solid var(--line)}.dashboard-datos dt{color:var(--muted);font-size:.87rem}.dashboard-datos dd{margin:0;font-weight:700;overflow-wrap:anywhere;text-align:right}.dashboard-dona{width:138px;height:138px;border-radius:50%;display:grid;place-items:center;margin:20px auto}.dashboard-dona>span{display:grid;place-items:center;background:white;width:98px;height:98px;border-radius:50%;font-weight:700}.dashboard-ventas{list-style:none;padding:0;margin:0}.dashboard-ventas li{padding:12px 0;border-top:1px solid var(--line)}.dashboard-ventas a{display:flex;justify-content:space-between;gap:10px}.dashboard-ventas strong{overflow-wrap:anywhere;text-align:right}.dashboard-barra{height:7px;background:#e4eaf0;border-radius:20px;margin-top:8px;overflow:hidden}.dashboard-barra>span{display:block;height:100%;background:#1d5b89;border-radius:inherit}.perdida{color:#a52b24}.dashboard-auditado .row{gap:12px}.dashboard-auditado .row>div{min-width:0;overflow-wrap:anywhere}.dashboard-auditado .section-title{flex-wrap:wrap;gap:8px}
@media(max-width:1000px){.dashboard-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:650px){.dashboard-columnas{grid-template-columns:1fr}.dashboard-auditado .page-heading{align-items:flex-start}.dashboard-auditado .page-heading h1{font-size:1.65rem}}@media(max-width:420px){.dashboard-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-kpis article{padding:14px}.dashboard-kpis strong{font-size:1.18rem}.dashboard-alertas{grid-template-columns:1fr}.dashboard-acciones{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-acciones>a{font-size:.8rem;padding:10px}.dashboard-acciones{gap:8px}}@media(max-width:340px){.dashboard-kpis,.dashboard-acciones{grid-template-columns:1fr}}
</style>
