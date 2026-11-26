<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, ApiError } from '../api'
import { user } from '../session'
import { cop, type Compra, type Variante } from '../types'
import {
  blankCompraForm, blankCompraLinea, claveLinea, compraPayload, erroresCompraServidor,
  seguimientoDe, subtotalEstimado, validateCompraForm,
  type CompraFieldErrors, type CompraFormValues
} from '../compras'
import { useTask } from '../useTask'
import { useSalidaSegura } from '../navegacionSegura'
import { mensajeCancelarCompra, requiereConfirmacionEstado } from '../confirmaciones'
import ModalDialog from '../components/ModalDialog.vue'

const admin = computed(() => ['ADMIN', 'EMPRENDEDOR'].includes(user.value?.rol ?? ''))
const route = useRoute()
const compras = ref<Compra[]>([])
const variantes = ref<Variante[]>([])
const form = ref<CompraFormValues>(blankCompraForm())
const errores = ref<CompraFieldErrors>({})
const editandoId = ref<number | null>(null)
const formularioAbierto = ref(false)
const detalle = ref<Compra | null>(null)
const confirmacionRecepcion = ref<Compra | null>(null)
const success = ref('')
const errorModal = ref('')
const { busy, error, run } = useTask()
const formularioOpen = computed({
  get: () => formularioAbierto.value,
  set: (abierto: boolean) => { formularioAbierto.value = abierto }
})
const recepcionOpen = computed({
  get: () => confirmacionRecepcion.value !== null,
  set: (abierto: boolean) => { if (!abierto) confirmacionRecepcion.value = null }
})
// A11: una compra abierta con datos escritos no se pierde con recarga ni cambio de ruta.
const original = ref(JSON.stringify(form.value))
const { autorizarSalida, reiniciarSalida, preguntar } = useSalidaSegura(
  () => formularioAbierto.value && JSON.stringify(form.value) !== original.value,
  () => `la compra ${editandoId.value ? '#' + editandoId.value : 'nueva'}`
)
function sincronizarOriginal() {
  original.value = JSON.stringify(form.value)
  autorizarSalida()
}

async function cargar() {
  const [lista, catalogo] = await Promise.all([
    api.request<Compra[]>('/api/compras'),
    api.request<Variante[]>('/api/variantes')
  ])
  compras.value = lista
  variantes.value = catalogo
}
onMounted(() => run(async () => {
  await cargar()
  const id = Number(route.query.compra)
  if (Number.isSafeInteger(id) && id > 0) {
    detalle.value = compras.value.find(c => c.id === id) ?? await api.request<Compra>(`/api/compras/${id}`)
  }
}))

function abrirNueva() {
  success.value = ''; error.value = ''; errorModal.value = ''; errores.value = {}
  form.value = blankCompraForm()
  editandoId.value = null
  detalle.value = null
  confirmacionRecepcion.value = null
  original.value = JSON.stringify(form.value)
  reiniciarSalida()
  formularioAbierto.value = true
}

function abrirEdicion(compra: Compra) {
  success.value = ''; error.value = ''; errorModal.value = ''; errores.value = {}
  form.value = {
    claveSolicitud: compra.claveSolicitud,
    proveedor: compra.proveedor,
    referencia: compra.referencia ?? '',
    fecha: compra.fecha,
    estado: 'BORRADOR',
    costoAdicional: String(compra.costoAdicional),
    lineas: compra.lineas.map(linea => ({
      varianteId: linea.varianteId,
      cantidad: String(linea.cantidad),
      costoUnitario: String(linea.costoUnitario),
      seriales: (linea.serialesGuardados ?? []).join('\n')
    }))
  }
  editandoId.value = compra.id
  detalle.value = null
  confirmacionRecepcion.value = null
  original.value = JSON.stringify(form.value)
  reiniciarSalida()
  formularioAbierto.value = true
}

function agregarLinea() { form.value.lineas.push(blankCompraLinea()) }
function quitarLinea(indice: number) {
  form.value.lineas.splice(indice, 1)
  const prefijo = `lineas.${indice}.`
  Object.keys(errores.value).filter(k => k.startsWith(prefijo)).forEach(k => delete errores.value[k])
}

function guardar(estado: 'BORRADOR' | 'PEDIDO') {
  error.value = ''; errorModal.value = ''; errores.value = {}
  run(async () => {
    form.value.estado = estado
    const validacion = validateCompraForm(form.value, variantes.value)
    errores.value = validacion
    if (Object.keys(validacion).length) return
    if (!admin.value) throw new Error('Tu cuenta no puede guardar pedidos.')
    try {
      const respuesta = await api.request<Compra>(
        editandoId.value ? `/api/compras/${editandoId.value}` : '/api/compras',
        editandoId.value ? 'PUT' : 'POST', compraPayload(form.value))
      sincronizarOriginal()
      formularioAbierto.value = false
      detalle.value = respuesta
      success.value = estado === 'PEDIDO'
        ? `Compra #${respuesta.id} marcada como pedido. Las existencias no cambiaron.`
        : `Compra #${respuesta.id} guardada como borrador. Las existencias no cambiaron.`
      await cargar()
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.campos).length) {
        errores.value = erroresCompraServidor(e.campos)
        // A04/A10: si ninguna clave corresponde a un control visible, el aviso
        // debe leerse dentro de la ventana y no detrás del fondo modal.
        const visibles = Object.keys(errores.value).some(c =>
          ['proveedor', 'referencia', 'fecha', 'costoAdicional'].includes(c)
          || /^lineas\.\d+\.(varianteId|cantidad|costoUnitario|seriales)$/.test(c))
        if (!visibles) errorModal.value = e.message
        return
      }
      throw e
    }
  })
}

function cambiarEstado(compra: Compra, estado: string) {
  success.value = ''
  if (requiereConfirmacionEstado(compra.estado, estado)
      && !window.confirm(mensajeCancelarCompra(compra))) return
  run(async () => {
    if (!admin.value) throw new Error('Tu cuenta no puede cambiar el estado.')
    await api.request(`/api/compras/${compra.id}/estado`, 'POST', { estado })
    const etiquetas: Record<string, string> = {
      BORRADOR: 'en borrador', PEDIDO: 'marcada como pedido',
      CANCELADO: 'cancelada', PERDIDO: 'marcada como perdida (terminal)'
    }
    success.value = `Compra #${compra.id}: ${etiquetas[estado] ?? estado}.`
    await cargar()
    detalle.value = compras.value.find(c => c.id === compra.id) ?? null
  })
}

function marcarPerdido(compra: Compra) {
  if (!window.confirm(`¿Marcar la compra #${compra.id} como perdida? No se podrá recibir ni cambiar de estado.`)) return
  cambiarEstado(compra, 'PERDIDO')
}

function eliminarBorrador(compra: Compra) {
  if (!window.confirm(`¿Eliminar el borrador #${compra.id}? El registro se conserva oculto.`)) return
  success.value = ''
  run(async () => {
    if (!admin.value) throw new Error('Tu cuenta no puede eliminar pedidos.')
    await api.request(`/api/compras/${compra.id}`, 'DELETE')
    success.value = `Borrador #${compra.id} eliminado.`
    detalle.value = null
    await cargar()
  })
}

function recibir(compra: Compra) {
  success.value = ''
  error.value = ''
  confirmacionRecepcion.value = compra
}

function confirmarRecepcion() {
  const compra = confirmacionRecepcion.value
  if (!compra) return
  run(async () => {
    if (!admin.value) throw new Error('Tu cuenta no puede recibir mercancía.')
    const respuesta = await api.request<Compra>(`/api/compras/${compra.id}/recepcion`, 'POST')
    confirmacionRecepcion.value = null
    detalle.value = respuesta
    success.value = `Compra #${compra.id} recibida. Se crearon lotes y entradas; reintentar no duplica existencias.`
    await cargar()
  })
}

function ver(compra: Compra) {
  if (!preguntar()) return
  autorizarSalida()
  formularioAbierto.value = false
  confirmacionRecepcion.value = null
  detalle.value = compra
  success.value = ''
}
const etiquetaEstado = (estado: string) => ({ BORRADOR: 'Borrador', PEDIDO: 'Pedido', RECIBIDO: 'Recibido', CANCELADO: 'Cancelado', PERDIDO: 'Perdido' }[estado] ?? estado)
</script>

<template>
  <section class="page-heading">
    <div>
      <span class="eyebrow">INVENTARIO · PEDIDOS</span>
      <h1>Pedidos</h1>
      <p class="muted">Guardar o marcar un pedido no aumenta stock. Solo la recepción crea lotes, entradas y costos.</p>
    </div>
    <button v-if="admin" class="primary" :disabled="busy" @click="abrirNueva">+ Nuevo pedido</button>
  </section>

  <p v-if="!admin" class="notice" role="status">Tu cuenta tiene acceso de consulta.</p>
  <p v-if="error && !formularioOpen" class="error" role="alert">{{ error }}</p>
  <p v-if="success && !formularioOpen" class="notice" role="status">{{ success }}</p>

  <ModalDialog v-model:open="formularioOpen"
               :titulo="editandoId ? `Editar compra #${editandoId}` : 'Nuevo pedido'"
               :ocupado="busy"
               estado="Guardar o marcar pedido no cambia existencias; la recepción sí crea lotes una sola vez.">
    <template v-if="formularioAbierto">
      <p v-if="errorModal || (error && formularioOpen)" class="error" role="alert">{{ errorModal || error }}</p>
      <p v-if="success && formularioOpen" class="notice" role="status">{{ success }}</p>
      <p v-if="editandoId" class="notice">Los seriales guardados se conservan al editar; revisa que sigan correspondiendo a la cantidad.</p>
      <form novalidate @submit.prevent="guardar('BORRADOR')">
        <fieldset :disabled="busy">
          <div class="form-grid">
            <label>Proveedor *
              <input v-model="form.proveedor" maxlength="120" placeholder="Ej. Distribuidora ficticia">
              <small v-if="errores.proveedor" class="field-error" role="alert">{{ errores.proveedor }}</small>
            </label>
            <label>Referencia
              <input v-model="form.referencia" maxlength="120" placeholder="Ej. OC-2026-001">
              <small v-if="errores.referencia" class="field-error" role="alert">{{ errores.referencia }}</small>
            </label>
            <label>Fecha *
              <input v-model="form.fecha" type="date">
              <small v-if="errores.fecha" class="field-error" role="alert">{{ errores.fecha }}</small>
            </label>
            <label>Costos adicionales (COP)
              <input v-model="form.costoAdicional" inputmode="decimal" placeholder="0.00">
              <small class="field-hint">Se prorratean entre las líneas al recibir: {{ cop(Number(form.costoAdicional) || 0) }}</small>
              <small v-if="errores.costoAdicional" class="field-error" role="alert">{{ errores.costoAdicional }}</small>
            </label>
          </div>
          <fieldset class="form-section">
            <legend>Ítems de la compra</legend>
            <p v-if="errores.lineas" class="field-error" role="alert">{{ errores.lineas }}</p>
            <div v-for="(linea, indice) in form.lineas" :key="indice" class="form-section">
              <div class="form-grid">
                <label>Variante *
                  <select v-model.number="linea.varianteId">
                    <option :value="0" disabled>Selecciona una variante</option>
                    <option v-for="v in variantes" :key="v.id" :value="v.id">{{ v.productoNombre }} · {{ v.sku }}</option>
                  </select>
                  <small v-if="errores[claveLinea(indice, 'varianteId')]" class="field-error" role="alert">{{ errores[claveLinea(indice, 'varianteId')] }}</small>
                </label>
                <label>Cantidad *
                  <input v-model="linea.cantidad" inputmode="numeric" placeholder="1">
                  <small v-if="errores[claveLinea(indice, 'cantidad')]" class="field-error" role="alert">{{ errores[claveLinea(indice, 'cantidad')] }}</small>
                </label>
                <label>Costo unitario (COP) *
                  <input v-model="linea.costoUnitario" inputmode="decimal" placeholder="0.00">
                  <small v-if="errores[claveLinea(indice, 'costoUnitario')]" class="field-error" role="alert">{{ errores[claveLinea(indice, 'costoUnitario')] }}</small>
                </label>
                <label v-if="seguimientoDe(variantes, linea.varianteId) === 'unidad'" class="wide">Seriales (uno por línea)
                  <textarea v-model="linea.seriales" rows="3" placeholder="Un serial o - por cada unidad"></textarea>
                  <small v-if="errores[claveLinea(indice, 'seriales')]" class="field-error" role="alert">{{ errores[claveLinea(indice, 'seriales')] }}</small>
                  <small class="field-hint">Esta variante se controla por unidad.</small>
                </label>
              </div>
              <button type="button" :disabled="busy" @click="quitarLinea(indice)">Quitar línea</button>
            </div>
            <button type="button" :disabled="busy" @click="agregarLinea">+ Agregar línea</button>
          </fieldset>
          <p class="muted small">Subtotal orientativo: <strong>{{ cop(subtotalEstimado(form)) }}</strong>. El servidor calcula el total definitivo y prorratea los costos adicionales.</p>
          <div class="actions">
            <button type="button" class="primary" :disabled="busy" @click="guardar('BORRADOR')">{{ busy ? 'Guardando…' : 'Guardar borrador' }}</button>
            <button type="button" :disabled="busy" @click="guardar('PEDIDO')">Marcar como pedido</button>
          </div>
        </fieldset>
      </form>
    </template>
  </ModalDialog>

  <section v-if="detalle" class="panel editor" aria-labelledby="compra-detalle-titulo">
    <div class="section-title"><h2 id="compra-detalle-titulo">Compra #{{ detalle.id }}</h2><button type="button" :disabled="busy" @click="detalle = null">Cerrar detalle</button></div>
    <p class="muted">{{ detalle.proveedor }} · {{ detalle.referencia || 'Sin referencia' }} · {{ detalle.fecha }} · <span class="pill">{{ etiquetaEstado(detalle.estado) }}</span></p>
    <div class="detail-grid">
      <div><small>Total</small><strong>{{ cop(detalle.total) }}</strong></div>
      <div><small>Costos adicionales</small><strong>{{ cop(detalle.costoAdicional) }}</strong></div>
      <div><small>Líneas</small><strong>{{ detalle.lineas.length }}</strong></div>
      <div><small>Confirmada</small><strong>{{ detalle.confirmadaEn ? new Date(detalle.confirmadaEn).toLocaleString('es-CO') : 'Pendiente' }}</strong></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Variante</th><th>Cantidad</th><th>Costo unitario</th><th>Subtotal</th></tr></thead>
        <tbody>
          <tr v-for="linea in detalle.lineas" :key="linea.id">
            <td>{{ linea.productoNombre }} · {{ linea.sku }}</td>
            <td>{{ linea.cantidad }}</td>
            <td>{{ cop(linea.costoUnitario) }}</td>
            <td>{{ cop(linea.subtotal) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="admin" class="actions detail-actions">
      <button v-if="detalle.estado === 'BORRADOR'" type="button" :disabled="busy" @click="abrirEdicion(detalle)">Editar borrador</button>
      <button v-if="detalle.estado === 'BORRADOR'" type="button" :disabled="busy" @click="cambiarEstado(detalle, 'PEDIDO')">Marcar pedido</button>
      <button v-if="detalle.estado === 'PEDIDO'" type="button" :disabled="busy" @click="cambiarEstado(detalle, 'BORRADOR')">Volver a borrador</button>
      <button v-if="detalle.estado === 'PEDIDO'" type="button" :disabled="busy" @click="marcarPerdido(detalle)">Marcar perdido</button>
      <button v-if="['BORRADOR', 'PEDIDO'].includes(detalle.estado)" type="button" :disabled="busy" @click="cambiarEstado(detalle, 'CANCELADO')">Cancelar compra</button>
      <button v-if="detalle.estado === 'BORRADOR'" type="button" :disabled="busy" @click="eliminarBorrador(detalle)">Eliminar borrador</button>
      <button v-if="['BORRADOR', 'PEDIDO'].includes(detalle.estado)" class="primary" type="button" :disabled="busy" @click="recibir(detalle)">Recibir mercancía</button>
    </div>
    <p v-if="detalle.estado === 'RECIBIDO'" class="muted small">Compra inmutable: los lotes ya se crearon y una nueva recepción no duplica existencias.</p>
    <p v-if="detalle.estado === 'PERDIDO'" class="notice small">Pedido perdido: estado terminal, sin recepción, sin stock y sin movimientos.</p>
  </section>

  <ModalDialog v-model:open="recepcionOpen"
               titulo="Confirmar recepción"
               :ocupado="busy"
               estado="El servidor crea lotes, unidades, movimientos y costos en una sola transacción.">
    <template v-if="confirmacionRecepcion">
      <p class="muted">Compra #{{ confirmacionRecepcion.id }} · {{ confirmacionRecepcion.proveedor }} · {{ cop(confirmacionRecepcion.total) }}</p>
      <p class="notice">Esta acción crea los lotes y el movimiento una sola vez. La compra quedará inmutable; reintentar la recepción no duplica existencias.</p>
    </template>
    <template #acciones>
      <button type="button" class="primary" :disabled="busy" @click="confirmarRecepcion">
        {{ busy ? 'Recibiendo…' : 'Confirmar recepción' }}
      </button>
    </template>
  </ModalDialog>

  <p v-if="busy && !compras.length" role="status" class="empty">Consultando compras…</p>
  <p v-else-if="!compras.length" class="empty">Todavía no hay compras registradas.</p>
  <div class="catalog-grid">
    <article v-for="compra in compras" :key="compra.id" class="panel catalog-card">
      <div class="section-title"><span class="code">Compra #{{ compra.id }}</span><span class="pill" :class="{ warning: compra.estado === 'CANCELADO' || compra.estado === 'PERDIDO' }">{{ etiquetaEstado(compra.estado) }}</span></div>
      <h2>{{ compra.proveedor }}</h2>
      <p class="muted description">{{ compra.referencia || 'Sin referencia' }} · {{ compra.fecha }} · {{ compra.lineas.length }} línea(s)</p>
      <strong class="price">{{ cop(compra.total) }}</strong>
      <div class="actions"><button class="primary full" type="button" :disabled="busy" @click="ver(compra)">Ver detalle →</button></div>
    </article>
  </div>
</template>
