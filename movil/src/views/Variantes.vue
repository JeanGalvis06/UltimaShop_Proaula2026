<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, ApiError } from '../api'
import { user } from '../session'
import { cop, type Producto, type Variante } from '../types'
import {
  blankVarianteForm, erroresVarianteServidor, validateVarianteForm,
  varianteFormFrom, variantePayload, type VarianteFieldErrors, type VarianteFormValues
} from '../varianteForm'
import { useTask } from '../useTask'
import { useSalidaSegura } from '../navegacionSegura'
import ModalDialog from '../components/ModalDialog.vue'

const route = useRoute()
const admin = computed(() => ['ADMIN', 'EMPRENDEDOR'].includes(user.value?.rol ?? ''))
const productId = computed(() => {
  const raw = Number(route.query.productoId)
  return Number.isSafeInteger(raw) && raw > 0 ? raw : null
})
const variants = ref<Variante[]>([])
const productos = ref<Producto[]>([])
const loaded = ref(false)
const creando = ref(false)
const editandoId = ref<number | null>(null)
const form = ref<VarianteFormValues>(blankVarianteForm())
const productoSeleccionado = ref(0)
const errores = ref<VarianteFieldErrors>({})
const success = ref('')
const { busy, error, run } = useTask()
const formularioOpen = computed({
  get: () => creando.value,
  set: (abierto: boolean) => { creando.value = abierto }
})
// A11: la ventana modal también pierde datos al recargar o cambiar de ruta.
const original = ref(JSON.stringify(form.value))
const { autorizarSalida, reiniciarSalida, preguntar } = useSalidaSegura(
  () => creando.value && JSON.stringify(form.value) !== original.value,
  () => `la variante ${editandoId.value ? '#' + editandoId.value : 'nueva'}`
)

async function cargar() {
  const [lista, catalogo] = await Promise.all([
    api.request<Variante[]>('/api/variantes' + (productId.value ? `?productoId=${productId.value}` : '')),
    admin.value ? api.request<Producto[]>('/api/productos') : Promise.resolve([])
  ])
  variants.value = lista
  productos.value = catalogo.filter(p => p.activo)
  loaded.value = true
}
const actualizar = () => run(cargar)
onMounted(() => run(cargar))

function abrirFormulario(variante?: Variante) {
  success.value = ''
  error.value = ''
  errores.value = {}
  editandoId.value = variante?.id ?? null
  form.value = variante ? varianteFormFrom(variante) : { ...blankVarianteForm() }
  productoSeleccionado.value = variante?.productoId ?? productId.value ?? 0
  if (!variante && productId.value) form.value.sku = productos.value.find(p => p.id === productId.value)?.codigo ?? ''
  original.value = JSON.stringify(form.value)
  reiniciarSalida()
  creando.value = true
}

function guardar() {
  error.value = ''
  errores.value = {}
  run(async () => {
    const validacion = validateVarianteForm(form.value)
    errores.value = validacion
    if (Object.keys(validacion).length) return
    if (!admin.value) throw new Error('Solo ADMIN puede agregar variantes.')
    const destino = editandoId.value ? productoSeleccionado.value : (productId.value ?? productoSeleccionado.value)
    if (!editandoId.value && (!Number.isSafeInteger(destino) || destino <= 0)) {
      errores.value = { sku: 'Selecciona el producto al que pertenece la variante.' }
      return
    }
    try {
      if (editandoId.value) {
        await api.request(`/api/variantes/${editandoId.value}`, 'PUT', variantePayload(form.value))
      } else {
        await api.request(`/api/productos/${destino}/variantes`, 'POST', variantePayload(form.value))
      }
      original.value = JSON.stringify(form.value)
      autorizarSalida()
      creando.value = false
      success.value = editandoId.value
        ? 'Variante actualizada. El producto, el seguimiento, el estado y los lotes no cambiaron.'
        : 'Variante creada. Sus existencias se controlan por lote.'
      await cargar()
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.campos).length) {
        errores.value = erroresVarianteServidor(e.campos)
        return
      }
      throw e
    }
  })
}
</script>

<template>
  <section class="page-heading">
    <div>
      <span class="eyebrow">CATÁLOGO · VARIANTES</span>
      <h1>Inventario</h1>
      <p class="muted">Cada SKU tiene su propio precio, mínimo y existencias por lote. El stock del producto es la suma de sus presentacións.</p>
    </div>
    <button v-if="admin" class="primary" :disabled="busy" @click="abrirFormulario()">+ Nueva presentación</button>
  </section>

  <p v-if="!admin" class="notice" role="status">Consulta disponible. Crear presentacións requiere un usuario ADMIN.</p>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="success" class="notice" role="status">{{ success }}</p>

  <ModalDialog v-model:open="formularioOpen"
               :titulo="editandoId ? 'Editar variante' : 'Nueva variante'"
               :ocupado="busy"
               :estado="editandoId ? 'El producto, el seguimiento y los lotes se conservan.' : 'El SKU debe ser único entre todas las variantes.'">
    <template v-if="creando">
      <p v-if="editandoId" class="notice">Puedes ajustar SKU, descripción, precio y mínimo. No se cambia el producto ni el seguimiento para conservar el historial.</p>
      <form novalidate @submit.prevent="guardar">
        <fieldset :disabled="busy">
          <div class="form-grid">
            <label v-if="!editandoId && !productId">Producto
              <select v-model="productoSeleccionado" required>
                <option :value="0" disabled>Selecciona un producto</option>
                <option v-for="p in productos" :key="p.id" :value="p.id">{{ p.nombre }} · {{ p.codigo }}</option>
              </select>
            </label>
            <p v-else class="notice">{{ productos.find(p => p.id === productoSeleccionado)?.nombre ?? 'Producto de la variante' }}</p>
            <label>SKU *
              <input v-model="form.sku" maxlength="60" placeholder="Ej. INT-V6-NEG-1" autocomplete="off">
              <small v-if="errores.sku" class="field-error" role="alert">{{ errores.sku }}</small>
            </label>
            <label>Color
              <input v-model="form.color" maxlength="120" placeholder="Ej. Negro">
              <small v-if="errores.color" class="field-error" role="alert">{{ errores.color }}</small>
            </label>
            <label>Versión
              <input v-model="form.version" maxlength="120" placeholder="Ej. Bluetooth 5.1">
              <small v-if="errores.version" class="field-error" role="alert">{{ errores.version }}</small>
            </label>
            <label>Presentación
              <input v-model="form.presentacion" maxlength="120" placeholder="Ej. Caja individual">
              <small v-if="errores.presentacion" class="field-error" role="alert">{{ errores.presentacion }}</small>
            </label>
            <label>Precio sugerido (COP) *
              <input v-model="form.precioSugerido" inputmode="decimal" placeholder="0.00">
              <small class="field-hint">Se guardará como {{ cop(Number(form.precioSugerido) || 0) }}</small>
              <small v-if="errores.precioSugerido" class="field-error" role="alert">{{ errores.precioSugerido }}</small>
            </label>
            <label>Stock mínimo
              <input v-model="form.stockMinimo" inputmode="numeric" placeholder="0">
              <small v-if="errores.stockMinimo" class="field-error" role="alert">{{ errores.stockMinimo }}</small>
            </label>
            <label>Seguimiento
              <select v-model="form.seguimiento" :disabled="editandoId !== null">
                <option value="cantidad">Por cantidad</option>
                <option value="unidad">Por unidad (serial)</option>
              </select>
              <small v-if="errores.seguimiento" class="field-error" role="alert">{{ errores.seguimiento }}</small>
              <small class="field-hint">{{ editandoId ? 'El seguimiento original no se cambia al editar.' : 'Si eliges unidad, la recepción exigirá un serial o guion por cada unidad.' }}</small>
            </label>
          </div>
          <div class="actions">
            <button class="primary">{{ busy ? 'Guardando…' : editandoId ? 'Guardar cambios' : 'Guardar variante' }}</button>
          </div>
        </fieldset>
      </form>
    </template>
  </ModalDialog>

  <form class="filters panel" @submit.prevent="actualizar">
    <button :disabled="busy">{{ busy ? 'Consultando…' : 'Actualizar' }}</button>
  </form>
  <p v-if="busy && !loaded" role="status" class="empty">Consultando presentacións…</p>
  <p v-else-if="loaded && !variants.length" class="empty">No hay presentacións para este producto.</p>

  <div class="catalog-grid">
    <article v-for="v in variants" :key="v.id" class="panel catalog-card">
      <div class="section-title"><span class="code">{{ v.sku }}</span><span class="pill" :class="{ warning: !v.activo }">{{ v.activo ? 'Activa' : 'Inactiva' }}</span></div>
      <h2>{{ v.productoNombre }}</h2>
      <p class="muted description">{{ [v.color, v.version, v.presentacion].filter(Boolean).join(' · ') || 'Sin características adicionales' }}</p>
      <strong class="price">{{ cop(v.precioSugerido) }}</strong>
      <div class="stock">
        <span :class="{ low: v.stock <= v.stockMinimo }"><b>{{ v.stock }}</b> unidades</span>
        <small>Mínimo {{ v.stockMinimo }} · Seguimiento {{ v.seguimiento === 'unidad' ? 'por unidad' : 'por cantidad' }}</small>
      </div>
      <div class="actions">
        <button v-if="admin" type="button" :disabled="busy" @click="abrirFormulario(v)">Editar</button>
        <RouterLink class="button-link primary full" :to="`/inventario/variantes/${v.id}`">Ver lotes y detalle →</RouterLink>
      </div>
    </article>
  </div>
</template>
