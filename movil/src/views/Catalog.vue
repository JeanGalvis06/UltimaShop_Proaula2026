<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, query } from '../api'
import { user } from '../session'
import { cop, type Producto, type Servicio } from '../types'
import { blankServicioForm, codigoServicioVisible, servicioPayload, validateServicioForm } from '../serviciosForm'
import { useTask } from '../useTask'
import ModalDialog from '../components/ModalDialog.vue'
import ProductForm from './ProductForm.vue'

const props = defineProps<{ kind: 'productos' | 'servicios' }>()
const inventory = computed(() => props.kind === 'productos')
const admin = computed(() => ['ADMIN', 'EMPRENDEDOR'].includes(user.value?.rol ?? ''))
const endpoint = `/api/${props.kind}`
const route = useRoute()

const q = ref(''), active = ref('true'), low = ref(route.query.stockBajo === 'true')
const items = ref<(Producto & Servicio)[]>([]), loaded = ref(false), success = ref('')
const { busy, error, run } = useTask()
const detalle = ref<Producto | null>(null)
const move = ref<{ type: 'entradas' | 'ajustes'; product: Producto | null } | null>(null)
const moveProductId = ref<number | null>(null)
const quantity = ref(1), reason = ref('')
const showServiceForm = ref(false), serviceEditId = ref<number | null>(null)
const servicio = ref(blankServicioForm())
const erroresServicio = ref<Record<string, string>>({})
const productoModal = ref<number | 'nuevo' | null>(null)
const productoGuardando = ref(false)

const movimientoOpen = computed({
  get: () => move.value !== null,
  set: (abierto: boolean) => { if (!abierto) move.value = null }
})
const servicioOpen = computed({
  get: () => showServiceForm.value,
  set: (abierto: boolean) => { showServiceForm.value = abierto }
})
const productoOpen = computed({
  get: () => productoModal.value !== null,
  set: (abierto: boolean) => {
    if (!abierto) { productoModal.value = null; productoGuardando.value = false }
  }
})

async function fetchItems() {
  items.value = await api.request(endpoint + query({
    q: q.value, activo: active.value, stockBajo: inventory.value && low.value ? true : undefined
  }))
  loaded.value = true
}
const load = () => run(fetchItems)
onMounted(() => {
  load()
  if (inventory.value && route.query.ingresar === 'true' && admin.value) abrirMovimiento('entradas')
  if (inventory.value && route.query.crear === 'true' && admin.value) abrirProducto()
})

function verDetalle(item: Producto & Servicio) {
  detalle.value = item as Producto
  move.value = null
  showServiceForm.value = false
  productoModal.value = null
  success.value = ''
}
function abrirProducto(id?: number) {
  detalle.value = null
  move.value = null
  showServiceForm.value = false
  productoModal.value = id ?? 'nuevo'
  success.value = ''
}
function productoGuardado(producto: { id: number; nombre: string }) {
  productoModal.value = null
  productoGuardando.value = false
  success.value = `Producto «${producto.nombre}» guardado por el servidor.`
  run(fetchItems)
}
function abrirMovimiento(type: 'entradas' | 'ajustes', product?: Producto) {
  detalle.value = null
  showServiceForm.value = false
  productoModal.value = null
  move.value = { type, product: product ?? null }
  moveProductId.value = product?.id ?? null
  quantity.value = type === 'ajustes' ? product?.stockActual ?? 0 : 1
  reason.value = ''
  success.value = ''
}
function guardarMovimiento() {
  run(async () => {
    if (!admin.value || !move.value) throw new Error('Operación no permitida.')
    const tipo = move.value.type
    const id = move.value.product?.id ?? moveProductId.value
    if (!id) throw new Error('Selecciona el producto al que se aplicará el movimiento.')
    if (!Number.isSafeInteger(quantity.value) || quantity.value < (tipo === 'entradas' ? 1 : 0)) {
      throw new Error('Ingresa una cantidad entera válida.')
    }
    if (!reason.value.trim()) throw new Error('Indica el motivo del movimiento.')
    await api.request(`${endpoint}/${id}/${tipo}`, 'POST', {
      [tipo === 'entradas' ? 'cantidad' : 'cantidadFinal']: quantity.value,
      motivo: reason.value.trim()
    })
    move.value = null
    success.value = tipo === 'entradas'
      ? 'Mercancía ingresada. El servidor registró la entrada y actualizó las existencias.'
      : 'Existencias corregidas. El servidor guardó el ajuste con su motivo.'
    await fetchItems()
    detalle.value = items.value.find(i => i.id === id) as Producto ?? null
  })
}
function cambiarActivo(item: Servicio) {
  if (!window.confirm(`¿${item.activo ? 'Desactivar' : 'Activar'} «${item.nombre}»? ${item.activo ? 'Dejará de estar disponible para nuevas ventas.' : ''}`)) return
  run(async () => {
    if (!admin.value) throw new Error('Tu cuenta no puede cambiar el estado.')
    await api.request(`${endpoint}/${item.id}/activo`, 'PATCH', { activo: !item.activo })
    success.value = 'Estado actualizado.'
    await fetchItems()
  })
}
function editarServicio(item?: Servicio) {
  success.value = ''
  error.value = ''
  erroresServicio.value = {}
  detalle.value = null
  move.value = null
  productoModal.value = null
  serviceEditId.value = item?.id ?? null
  servicio.value = {
    nombre: item?.nombre ?? '', descripcion: item?.descripcion ?? '',
    precio: item ? String(item.precio) : ''
  }
  showServiceForm.value = true
}
function guardarServicio() {
  erroresServicio.value = validateServicioForm(servicio.value)
  if (Object.keys(erroresServicio.value).length) return
  run(async () => {
    if (!admin.value) throw new Error('Tu cuenta no puede guardar el catálogo.')
    await api.request(endpoint + (serviceEditId.value ? `/${serviceEditId.value}` : ''),
      serviceEditId.value ? 'PUT' : 'POST',
      servicioPayload(servicio.value, true))
    showServiceForm.value = false
    success.value = 'Servicio guardado por el servidor.'
    await fetchItems()
  })
}
</script>

<template>
  <section class="page-heading">
    <div>
      <span class="eyebrow">CATÁLOGO DEL NEGOCIO</span>
      <h1>{{ inventory ? 'Inventario' : 'Servicios' }}</h1>
      <p class="muted">{{ inventory ? 'Nombre, referencia, precio y existencias en una sola tarjeta.' : 'El valor de lo que sabes hacer.' }}</p>
    </div>
    <button v-if="inventory && admin" class="primary" type="button" :disabled="busy" @click="abrirProducto()">+ Crear producto</button>
    <button v-else-if="admin" class="primary" :disabled="busy" @click="editarServicio()">+ Servicio</button>
  </section>
  <p v-if="!admin" class="notice">Consulta disponible. Administrar catálogo y existencias requiere una sesión activa.</p>
  <p v-if="error" role="alert" class="error">{{ error }}</p>
  <p v-if="success" role="status" class="notice">{{ success }}</p>

  <section v-if="detalle" class="panel editor detail-panel" aria-labelledby="detalle-titulo">
    <div class="section-title"><h2 id="detalle-titulo">{{ detalle.nombre }}</h2><button type="button" @click="detalle = null">Cerrar detalle</button></div>
    <p class="muted">Referencia <b>{{ detalle.codigo }}</b> · <span class="pill" :class="{ warning: !detalle.activo }">{{ detalle.activo ? 'Activo' : 'Inactivo' }}</span></p>
    <div class="detail-grid">
      <div><small>Categoría</small><strong>{{ detalle.categoria || '—' }}</strong></div>
      <div><small>Marca</small><strong>{{ detalle.marca || '—' }}</strong></div>
      <div><small>Modelo</small><strong>{{ detalle.modelo || '—' }}</strong></div>
      <div><small>Color</small><strong>{{ detalle.color || '—' }}</strong></div>
      <div><small>Versión</small><strong>{{ detalle.version || '—' }}</strong></div>
      <div><small>Presentación</small><strong>{{ detalle.presentacion || 'Individual' }}</strong></div>
      <div><small>Precio de venta</small><strong>{{ cop(detalle.precio) }}</strong></div>
      <div><small>Costo</small><strong>{{ cop(detalle.costo) }}</strong></div>
      <div><small>Existencias</small><strong>{{ detalle.stockActual }} uds.</strong></div>
      <div><small>Stock mínimo</small><strong>{{ detalle.stockMinimo }} uds.</strong></div>
      <div class="wide"><small>Descripción</small><strong>{{ detalle.descripcion || 'Sin descripción' }}</strong></div>
    </div>
    <div class="actions detail-actions">
      <RouterLink class="button-link" :to="`/inventario/variantes?productoId=${detalle.id}`">Ver presentaciones →</RouterLink>
    </div>
    <div v-if="admin" class="actions detail-actions">
      <button class="primary" type="button" :disabled="busy" @click="abrirProducto(detalle.id)">Editar producto</button>
      <button type="button" :disabled="busy" @click="cambiarActivo(detalle)">{{ detalle.activo ? 'Desactivar' : 'Activar' }}</button>
      <button type="button" :disabled="busy" @click="abrirMovimiento('entradas', detalle!)">Ingresar mercancía</button>
      <button type="button" :disabled="busy" @click="abrirMovimiento('ajustes', detalle!)">Corregir existencias</button>
    </div>
    <p v-if="admin" class="muted small">Ingresar mercancía suma lo que entra. Corregir existencias ajusta el conteo real después de contar.</p>
  </section>

  <ModalDialog v-model:open="movimientoOpen"
               :titulo="move?.type === 'entradas' ? 'Ingresar mercancía' : 'Corregir existencias'"
               :ocupado="busy"
               estado="El servidor registra el movimiento con su motivo y actualiza las existencias.">
    <template v-if="move">
      <p class="muted small">{{ move.type === 'entradas' ? 'Registra mercancía que entra y suma unidades al stock.' : 'Ajusta las existencias al conteo real; el motivo deja constancia del cambio.' }}</p>
      <form @submit.prevent="guardarMovimiento">
        <fieldset :disabled="busy">
          <label v-if="!move.product">Producto
            <select v-model.number="moveProductId" required>
              <option :value="null" disabled>Selecciona un producto</option>
              <option v-for="item in items.filter(i => i.activo)" :key="item.id" :value="item.id">{{ item.nombre }} · {{ item.codigo }}</option>
            </select>
          </label>
          <p v-else class="notice">{{ move.product.nombre }} · {{ move.product.codigo }} · Stock actual: {{ move.product.stockActual }}</p>
          <label>{{ move.type === 'entradas' ? 'Unidades que ingresan' : 'Cantidad final real' }}
            <input v-model.number="quantity" type="number" :min="move.type === 'entradas' ? 1 : 0" step="1" inputmode="numeric" required>
          </label>
          <label>Motivo<textarea v-model="reason" required maxlength="300" rows="2" placeholder="Ej. Compra a proveedor, conteo físico, mermas"></textarea></label>
          <p class="muted small">Ante una respuesta incierta revisa el Historial antes de repetir: las entradas no son idempotentes.</p>
          <div class="actions"><button class="primary">{{ move.type === 'entradas' ? 'Registrar entrada' : 'Guardar corrección' }}</button></div>
        </fieldset>
      </form>
    </template>
  </ModalDialog>

  <ModalDialog v-model:open="servicioOpen"
               :titulo="serviceEditId ? 'Editar servicio' : 'Crear servicio'"
               :ocupado="busy"
               estado="Nombre, precio fijo y estado los valida el servidor.">
    <template v-if="showServiceForm">
      <p class="notice">Código: {{ codigoServicioVisible(serviceEditId) }}. Lo asigna el servidor desde el id; no se edita.</p>
      <form novalidate @submit.prevent="guardarServicio">
        <fieldset :disabled="busy">
          <div class="form-grid">
            <label>Nombre
              <input id="servicio-nombre" v-model="servicio.nombre" maxlength="120" required
                     :aria-invalid="!!erroresServicio.nombre" aria-describedby="servicio-nombre-error">
              <small id="servicio-nombre-error" v-if="erroresServicio.nombre" class="field-error" role="alert">{{ erroresServicio.nombre }}</small>
            </label>
            <label class="wide">Descripción
              <textarea v-model="servicio.descripcion" maxlength="500" rows="2"></textarea>
            </label>
            <label>Precio (COP)
              <input id="servicio-precio" v-model="servicio.precio" inputmode="decimal" required
                     :aria-invalid="!!erroresServicio.precio" aria-describedby="servicio-precio-error">
              <small id="servicio-precio-error" v-if="erroresServicio.precio" class="field-error" role="alert">{{ erroresServicio.precio }}</small>
            </label>
          </div>
          <div class="actions"><button class="primary">Guardar servicio</button></div>
        </fieldset>
      </form>
    </template>
  </ModalDialog>

  <ModalDialog v-model:open="productoOpen"
               :titulo="productoModal === 'nuevo' ? 'Crear producto' : 'Editar producto'"
               :ocupado="busy || productoGuardando"
               estado="Los importes y el motivo de existencias iniciales los valida el servidor.">
    <ProductForm v-if="productoModal !== null"
                 :key="String(productoModal)"
                 :producto-id="productoModal"
                 embebido
                 @ocupado="productoGuardando = $event"
                 @guardado="productoGuardado"
                 @cancelar="productoModal = null" />
  </ModalDialog>

  <form class="filters panel" @submit.prevent="load">
    <label class="search">Buscar por nombre o código<input v-model="q" type="search" placeholder="Buscar en el catálogo"></label>
    <label>Estado<select v-model="active"><option value="">Todos</option><option value="true">Activos</option><option value="false">Inactivos</option></select></label>
    <label v-if="inventory" class="check"><input v-model="low" type="checkbox">Solo stock bajo</label>
    <button :disabled="busy">{{ busy ? 'Consultando…' : 'Filtrar / actualizar' }}</button>
  </form>
  <p v-if="busy" role="status" class="empty">Consultando catálogo…</p>
  <p v-else-if="loaded && !items.length" class="empty">No hay {{ inventory ? 'productos' : 'servicios' }} con estos filtros.</p>

  <div class="catalog-grid">
    <article v-for="item in items" :key="item.id" class="panel catalog-card">
      <div class="section-title"><span class="code">{{ item.codigo }}</span><span class="pill" :class="{ warning: !item.activo }">{{ item.activo ? 'Activo' : 'Inactivo' }}</span></div>
      <h2>{{ item.nombre }}</h2>
      <p class="muted description">{{ item.descripcion || 'Sin descripción' }}</p>
      <strong class="price">{{ cop(item.precio) }}</strong>
      <div v-if="inventory" class="stock">
        <span :class="{ low: item.stockActual <= item.stockMinimo }"><b>{{ item.stockActual }}</b> unidades</span>
        <small>Mínimo {{ item.stockMinimo }} · Costo {{ cop(item.costo) }}</small>
      </div>
      <div v-if="inventory" class="actions">
        <button class="primary full" type="button" :disabled="busy" @click="verDetalle(item)">Ver detalle →</button>
      </div>
      <div v-else-if="admin" class="actions">
        <button type="button" :disabled="busy" @click="editarServicio(item)">Editar</button>
        <button type="button" :disabled="busy" @click="cambiarActivo(item)">{{ item.activo ? 'Desactivar' : 'Activar' }}</button>
      </div>
    </article>
  </div>
</template>
