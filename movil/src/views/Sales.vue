<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import { cop, type Producto, type Servicio, type Venta, type VentaItem, type Variante } from '../types'
import { user } from '../session'
import { salesState, resetSales } from '../salesState'
import { claveItem, estimarVenta } from '../cart'
import { useTask } from '../useTask'
import ModalDialog from '../components/ModalDialog.vue'

if (salesState.owner !== user.value?.id) resetSales(user.value?.id ?? null)
const draft = computed(() => salesState.draft)
const list = ref<Venta[]>([]), products = ref<Producto[]>([]), services = ref<Servicio[]>([]), variantes = ref<Variante[]>([])
const detail = ref<Venta | null>(null), creating = ref(false), loaded = ref(false)
const selection = ref(''), amount = ref(1), search = ref(''), success = ref('')
const reviewing = ref(false)
const editando = ref(false), anulando = ref(false)
const clienteEdicion = ref(''), referenciaEdicion = ref(''), motivoAnulacion = ref('')
const { busy, error, run } = useTask()
const route = useRoute()
const creandoOpen = computed({
  get: () => creating.value,
  set: (abierto: boolean) => { creating.value = abierto }
})
const ventaBloqueada = computed(() => draft.value.pending || (draft.value.sent && !draft.value.confirmed))
const ocultarCarrito = () => {
  if (draft.value.pending || (draft.value.sent && !draft.value.confirmed)) return
  creating.value = false
}
const estadoVenta = computed(() => draft.value.sent && !draft.value.confirmed
  ? 'Venta enviada sin resultado confirmado. No cierres ni crees otra; revisa el historial con la clave indicada.'
  : draft.value.confirmed
    ? 'Venta registrada por el servidor. Puedes cerrar y consultar el detalle.'
    : `Clave de esta venta: ${draft.value.claveIdempotencia}. Se conserva al cambiar de sección.`)

type Opcion = { key: string; tipo: 'PRODUCTO' | 'SERVICIO'; referenciaId: number; varianteId?: number; nombre: string; codigo: string; precio: string; stock?: number }
const options = computed<Opcion[]>(() => {
  const productos: Opcion[] = products.value.filter(p => p.activo).flatMap(p => {
    const propias = variantes.value.filter(v => v.productoId === p.id && v.activo)
    if (!propias.length) return []
    return propias.map(v => ({
      key: `PRODUCTO:${p.id}:${v.id}`, tipo: 'PRODUCTO' as const, referenciaId: p.id, varianteId: v.id,
      nombre: `${p.nombre} · ${[v.color, v.version, v.presentacion].filter(Boolean).join(' / ') || v.sku}`,
      codigo: v.sku, precio: String(v.precioSugerido), stock: v.stock
    }))
  })
  const servicios: Opcion[] = services.value.filter(s => s.activo).map(s => ({
    key: `SERVICIO:${s.id}`, tipo: 'SERVICIO' as const, referenciaId: s.id,
    nombre: s.nombre, codigo: s.codigo, precio: String(s.precio)
  }))
  return productos.filter(o =>
    `${o.nombre} ${o.codigo}`.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))
})

function itemInfo(item: VentaItem) {
  if (item.tipo === 'PRODUCTO' && item.varianteId) {
    const variante = variantes.value.find(v => v.id === item.varianteId)
    if (variante) return { nombre: `${variante.productoNombre} · ${variante.sku}`, codigo: variante.sku }
  }
  const fuente = item.tipo === 'PRODUCTO' ? products.value : services.value
  const encontrado = fuente.find(p => p.id === item.referenciaId)
  return encontrado ? { nombre: encontrado.nombre, codigo: encontrado.codigo } : undefined
}
function subtotal(item: VentaItem) {
  const precio = Number(item.precioUnitario ?? 0)
  return Number.isFinite(precio) ? Math.round(precio * item.cantidad * 100) / 100 : 0
}
const estimate = computed(() => estimarVenta(draft.value.items, {}, draft.value.descuento))
const margen = computed(() => {
  if (!detail.value?.costoRegistrado || !detail.value.ganancia || Number(detail.value.total) === 0) return null
  return Math.round((Number(detail.value.ganancia) / Number(detail.value.total)) * 10000) / 100
})

async function fetchLists() {
  const [sales, p, s, v] = await Promise.all([
    api.request<Venta[]>('/api/ventas'),
    api.request<Producto[]>('/api/productos?activo=true'),
    api.request<Servicio[]>('/api/servicios?activo=true'),
    api.request<Variante[]>('/api/variantes')
  ])
  list.value = sales; products.value = p; services.value = s; variantes.value = v; loaded.value = true
}
onMounted(() => run(async () => { await fetchLists(); if (route.query.venta) detail.value = await api.request(`/api/ventas/${encodeURIComponent(String(route.query.venta))}`) }))

function add() {
  error.value = ''
  if (draft.value.sent || busy.value || reviewing.value) return
  const opcion = options.value.find(o => o.key === selection.value)
  if (!opcion || !Number.isSafeInteger(amount.value) || amount.value <= 0) { error.value = 'Selecciona un artículo y una cantidad entera positiva.'; return }
  if (opcion.stock !== undefined && amount.value > opcion.stock) { error.value = `Solo hay ${opcion.stock} unidades disponibles en esa variante.`; return }
  const actual = draft.value.items.find(i => claveItem(i) === `PRODUCTO:${opcion.referenciaId}:${opcion.varianteId ?? 'auto'}` || (i.tipo === opcion.tipo && i.referenciaId === opcion.referenciaId && i.varianteId === opcion.varianteId))
  if (actual) {
    if (!Number.isSafeInteger(actual.cantidad + amount.value)) { error.value = 'La cantidad es demasiado grande.'; return }
    actual.cantidad += amount.value
  } else {
    const item: VentaItem = {
      tipo: opcion.tipo, referenciaId: opcion.referenciaId, cantidad: amount.value,
      precioUnitario: opcion.precio
    }
    if (opcion.varianteId) item.varianteId = opcion.varianteId
    draft.value.items.push(item)
  }
  amount.value = 1; selection.value = ''
}
function quitar(index: number) {
  if (draft.value.sent || busy.value) return
  draft.value.items.splice(index, 1)
  if (!draft.value.items.length) reviewing.value = false
}
function newCart() {
  if (draft.value.pending || busy.value || (draft.value.sent && !draft.value.confirmed)) return
  if (draft.value.items.length && !draft.value.confirmed && !window.confirm('¿Descartar el carrito actual?')) return
  resetSales(user.value!.id); creating.value = true; detail.value = null; error.value = ''; success.value = ''; reviewing.value = false
  editando.value = false; anulando.value = false
}
function revisar() {
  error.value = ''
  if (!draft.value.items.length) { error.value = 'Agrega artículos antes de revisar la venta.'; return }
  if (draft.value.descuento.trim() && !/^\d+(?:\.\d{1,2})?$/.test(draft.value.descuento.trim())) {
    error.value = 'El descuento debe ser un número positivo con máximo dos decimales.'
    return
  }
  reviewing.value = true
}
function confirmSale() {
  if (!window.confirm(`¿${draft.value.sent ? 'Reintentar la misma' : 'Confirmar la'} venta? Total estimado: ${cop(estimate.value)}. El servidor valida el precio cobrado, calcula totales, descuenta stock y registra movimientos y outbox.`)) return
  run(async () => {
    const sale = await draft.value.submit(api)
    detail.value = sale; success.value = `Venta #${sale.id} confirmada por el servidor.`; reviewing.value = false
    // Refresh failures do not invalidate a confirmed sale or permit another send.
    try { await fetchLists() } catch { success.value += ' No se pudo actualizar el catálogo. Usa Actualizar.' }
  })
}

function abrirEdicion() {
  if (!detail.value || detail.value.estado !== 'CONFIRMADA') return
  clienteEdicion.value = detail.value.cliente ?? ''
  referenciaEdicion.value = detail.value.referencia ?? ''
  editando.value = true
  anulando.value = false
  error.value = ''
}
function guardarCabecera() {
  const venta = detail.value
  if (!venta) return
  run(async () => {
    const actualizada = await api.request<Venta>(`/api/ventas/${venta.id}/cabecera`, 'PUT', {
      cliente: clienteEdicion.value, referencia: referenciaEdicion.value
    })
    detail.value = actualizada; editando.value = false
    success.value = `Cliente y referencia de la venta #${venta.id} actualizados. Ítems y totales no cambiaron.`
    await fetchLists()
  })
}
function abrirAnulacion() {
  if (!detail.value || detail.value.estado !== 'CONFIRMADA') return
  motivoAnulacion.value = ''
  anulando.value = true
  editando.value = false
  error.value = ''
}
function anularVenta() {
  const venta = detail.value
  if (!venta) return
  if (!motivoAnulacion.value.trim()) { error.value = 'Indica el motivo de la anulación.'; return }
  if (!window.confirm(`¿Anular la venta #${venta.id}? El historial se conserva y el stock vuelve a estar disponible.`)) return
  run(async () => {
    const anulada = await api.request<Venta>(`/api/ventas/${venta.id}/anulacion`, 'POST', {
      motivo: motivoAnulacion.value
    })
    detail.value = anulada; anulando.value = false
    success.value = `Venta #${venta.id} anulada. El stock fue devuelto y el historial se conserva.`
    await fetchLists()
  })
}
</script>

<template>
  <section class="page-heading"><div><span class="eyebrow">OPERACIÓN DIARIA</span><h1>Ventas</h1><p class="muted">Buscar presentación → agregar → revisar precios y total → confirmar → ver resultado.</p></div><button class="primary" :disabled="busy || draft.pending || (draft.sent && !draft.confirmed)" @click="newCart">+ Nueva venta</button></section>
  <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="success" role="status" class="notice">{{ success }}</p>
  <ModalDialog v-model:open="creandoOpen"
               :titulo="draft.confirmed ? 'Venta registrada' : reviewing ? 'Revisar venta' : 'Tu carrito'"
               :ocupado="busy"
               :bloqueado="ventaBloqueada"
               :estado="estadoVenta">
    <template v-if="creating">
      <button type="button" class="modal-cerrar" :disabled="draft.pending || (draft.sent && !draft.confirmed)"
              aria-label="Ocultar ventana" @click="ocultarCarrito">Ocultar</button>
    <template v-if="!draft.confirmed">
      <template v-if="!reviewing">
        <form @submit.prevent="add"><fieldset :disabled="busy || draft.sent || !loaded">
          <label>Buscar artículo<input v-model="search" type="search" placeholder="Nombre, SKU o código"></label>
          <label>Producto<select v-model="selection" required><option value="" disabled>Selecciona un artículo</option><option v-for="o in options" :key="o.key" :value="o.key">{{ o.tipo === 'PRODUCTO' ? 'Producto' : 'Servicio' }} · {{ o.nombre }} · {{ cop(o.precio) }}{{ o.stock !== undefined ? ` · ${o.stock} uds.` : '' }}</option></select></label>
          <div class="actions"><label class="quantity">Cantidad<input v-model.number="amount" type="number" min="1" step="1" inputmode="numeric" required></label><button>Agregar al carrito</button></div>
        </fieldset></form>
        <p v-if="!draft.items.length" class="empty">Agrega productos o servicios para comenzar.</p>
        <article v-for="(item, index) in draft.items" :key="claveItem(item)" class="row">
          <div><strong>{{ itemInfo(item)?.nombre ?? `${item.tipo} #${item.referenciaId}` }}</strong><small>{{ item.tipo }} · {{ item.cantidad }} × {{ cop(item.precioUnitario ?? 0) }}</small></div>
          <button :disabled="busy || draft.sent" @click="quitar(index)">Quitar</button>
        </article>
        <div class="total"><span>Total estimado</span><strong>{{ cop(estimate) }}</strong></div>
        <p class="muted small">El precio cobrado se toma del sugerido y puedes cambiarlo en la revisión. El servidor valida los importes y calcula el total, el costo y la ganancia definitivos.</p>
        <p v-if="draft.sent" class="notice">Este carrito ya se envió y permanece bloqueado. Si hubo un error, consulta el Historial y reintenta con la misma clave. No crees otra venta para resolver una respuesta incierta.</p>
        <button class="primary full" :disabled="busy || draft.sent || !draft.items.length" @click="revisar">Revisar cantidades y total →</button>
      </template>
      <template v-else>
        <p class="muted small">Confirma el precio realmente cobrado, las cantidades y el total estimado. El servidor vuelve a calcular precios, descuenta stock por FIFO y registra movimientos y outbox.</p>
        <article v-for="item in draft.items" :key="`revision:${claveItem(item)}`" class="row">
          <div><strong>{{ itemInfo(item)?.nombre ?? `${item.tipo} #${item.referenciaId}` }}</strong><small>{{ item.cantidad }} uds.</small><label>Precio cobrado (COP)<input v-model="item.precioUnitario" inputmode="decimal" :disabled="busy || draft.sent || draft.pending"></label></div>
          <strong>{{ cop(subtotal(item)) }}</strong>
        </article>
        <div class="form-grid">
          <label>Cliente (opcional)<input v-model="draft.cliente" maxlength="120" :disabled="busy || draft.sent || draft.pending" placeholder="Nombre o referencia del cliente"></label>
          <label>Referencia (opcional)<input v-model="draft.referencia" maxlength="120" :disabled="busy || draft.sent || draft.pending" placeholder="Ej. Pedido 123"></label>
          <label>Descuento (COP)<input v-model="draft.descuento" inputmode="decimal" :disabled="busy || draft.sent || draft.pending" placeholder="0.00"></label>
        </div>
        <div class="total"><span>Total estimado</span><strong>{{ cop(estimate) }}</strong></div>
        <p class="muted small wrap">Clave de esta venta: {{ draft.claveIdempotencia }}. Se conserva al cambiar de sección; no cierres ni recargues la app si el resultado es incierto.</p>
        <div class="actions">
          <button class="primary" :disabled="busy || draft.pending" @click="confirmSale">{{ busy || draft.pending ? 'Esperando confirmación… No vuelvas a enviar.' : draft.sent ? 'Reintentar la misma venta' : 'Confirmar venta' }}</button>
          <button :disabled="busy || draft.pending || draft.sent" @click="reviewing = false">Volver a editar</button>
        </div>
      </template>
    </template>
    <p v-else class="notice">Esta venta ya se confirmó. Para otra operación pulsa Nueva venta.</p>
    </template>
  </ModalDialog>
  <button v-if="!creating && draft.items.length" :disabled="busy" @click="creating = true">Ver ventana de la venta {{ draft.confirmed ? 'confirmada' : 'pendiente' }}</button>
  <section v-if="detail" class="panel">
    <div class="section-title"><h2>Venta #{{ detail.id }}</h2><button @click="detail = null">Cerrar detalle</button></div>
    <p>{{ detail.fecha }} · {{ detail.usuarioNombre }} <span class="pill">{{ detail.estado }}</span></p>
    <article v-for="item in detail.items" :key="item.id" class="row"><div><strong>{{ item.nombre }}</strong><small>{{ item.codigo }} · {{ item.tipo }} · {{ item.cantidad }} × {{ cop(item.precioUnitario) }}</small><small v-if="detail.costoRegistrado">Costo de inventario: {{ cop(item.costoSubtotal ?? 0) }}</small></div><strong>{{ cop(item.subtotal) }}</strong></article>
    <div class="total"><span>Total definitivo</span><strong>{{ cop(detail.total) }}</strong></div>
    <p class="muted small">Productos {{ cop(detail.totalProductos) }} · Servicios {{ cop(detail.totalServicios) }} · Descuento {{ cop(detail.descuento ?? 0) }} · {{ detail.moneda }}</p>
    <p v-if="detail.cliente || detail.referencia" class="muted small">Cliente: {{ detail.cliente || '—' }} · Referencia: {{ detail.referencia || '—' }}</p>
    <p v-if="detail.costoRegistrado" class="muted small">Costo de inventario {{ cop(detail.costoTotal ?? 0) }} · Ganancia <strong>{{ cop(detail.ganancia ?? 0) }}</strong><template v-if="margen !== null"> · Margen {{ margen }}%</template></p>
    <p v-if="detail.estado === 'ANULADA'" class="notice small">
      Anulada el {{ detail.anuladaEn ? new Date(detail.anuladaEn).toLocaleString('es-CO') : '—' }} por {{ detail.anuladaPor || '—' }}.
      Motivo: {{ detail.motivoAnulacion || 'No indicado' }}. Ítems y totales se conservan; el stock fue devuelto.
    </p>
    <div v-if="detail.estado === 'CONFIRMADA'" class="actions detail-actions">
      <button type="button" :disabled="busy" @click="abrirEdicion">Editar cabecera</button>
      <button type="button" :disabled="busy" @click="abrirAnulacion">Anular venta</button>
    </div>
  </section>

  <ModalDialog v-model:open="editando" titulo="Corregir cabecera de venta" :ocupado="busy"
               estado="Solo cliente y referencia. Ítems, totales y estado no se modifican.">
    <template v-if="detail">
      <p class="muted small">Venta #{{ detail.id }} · Total {{ cop(detail.total) }}.</p>
      <label>Cliente<input v-model="clienteEdicion" maxlength="120" placeholder="Nombre o 'Mostrador'"></label>
      <label>Referencia<input v-model="referenciaEdicion" maxlength="120" placeholder="Ej. Pedido 123"></label>
    </template>
    <template #acciones>
      <button type="button" class="primary" :disabled="busy" @click="guardarCabecera">Guardar cabecera</button>
    </template>
  </ModalDialog>

  <ModalDialog v-model:open="anulando" titulo="Anular venta" :ocupado="busy"
               estado="La venta pasa a ANULADA: se devuelve el stock y se conserva el historial.">
    <template v-if="detail">
      <p class="muted small">Venta #{{ detail.id }} · Total {{ cop(detail.total) }}.</p>
      <label>Motivo de la anulación<textarea v-model="motivoAnulacion" maxlength="300" rows="3" placeholder="Ej. Cliente canceló antes de la entrega"></textarea></label>
    </template>
    <template #acciones>
      <button type="button" class="primary" :disabled="busy" @click="anularVenta">Sí, anular</button>
    </template>
  </ModalDialog>
  <section class="panel"><div class="section-title"><h2>Historial de ventas</h2><button :disabled="busy" @click="run(fetchLists)">Actualizar</button></div><p v-if="busy" role="status" class="empty">Consultando / esperando al servidor…</p><p v-else-if="loaded && !list.length" class="empty">Aún no hay ventas registradas.</p><button v-for="sale in list" :key="sale.id" class="row sale-row" :disabled="busy" @click="run(async () => { detail = await api.request(`/api/ventas/${sale.id}`) })"><span><strong>Venta #{{ sale.id }}</strong><small>{{ sale.fecha }} · {{ sale.usuarioNombre }}<template v-if="sale.ganancia != null"> · Ganancia {{ cop(sale.ganancia) }}</template></small></span><span><strong>{{ cop(sale.total) }}</strong><small>Ver detalle →</small></span></button></section>
</template>
