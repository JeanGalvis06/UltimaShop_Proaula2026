<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, ApiError } from '../api'
import { notice, user } from '../session'
import { cop } from '../types'
import {
  blankProductForm, erroresDelServidor, gananciaEstimada, productFormFrom, productPayload,
  validateProductForm, type ProductFieldErrors, type ProductFormValues
} from '../productForm'
import { useTask } from '../useTask'
import { useSalidaSegura } from '../navegacionSegura'
import {
  atributosCampo, contador, errorVisible, erroresTrasCorregir, marcarTocado, primerInvalido,
  resumenErrores, estadoInicial, type EstadoValidacion
} from '../validacionUI'

const ORDEN_CAMPOS: (keyof ProductFormValues)[] = [
  'codigo', 'nombre', 'categoria', 'marca', 'modelo', 'color', 'version', 'presentacion',
  'descripcion', 'costo', 'precio', 'stockMinimo', 'stockInicial', 'motivoStockInicial'
]
const ETIQUETAS: Record<string, string> = {
  codigo: 'Referencia', nombre: 'Nombre', categoria: 'Categoría', marca: 'Marca', modelo: 'Modelo',
  color: 'Color', version: 'Versión', presentacion: 'Presentación', descripcion: 'Descripción',
  costo: 'Costo', precio: 'Precio', stockMinimo: 'Stock mínimo',
  stockInicial: 'Cantidad inicial', motivoStockInicial: 'Motivo'
}

const props = withDefaults(defineProps<{ productoId?: number | 'nuevo' | null; embebido?: boolean }>(), {
  productoId: 'nuevo',
  embebido: false
})
const emit = defineEmits<{
  (evento: 'guardado', producto: { id: number; nombre: string }): void
  (evento: 'cancelar'): void
  (evento: 'ocupado', valor: boolean): void
}>()

const route = useRoute()
const router = useRouter()
const { busy, error, run } = useTask()
const editando = computed(() => props.productoId !== null && props.productoId !== 'nuevo' || route.name === 'producto-editar')
const admin = computed(() => ['ADMIN', 'EMPRENDEDOR'].includes(user.value?.rol ?? ''))
const id = computed(() => typeof props.productoId === 'number' ? props.productoId : Number(route.params.id))
const form = ref<ProductFormValues>(blankProductForm())
const errores = ref<ProductFieldErrors>({})
const estado = ref<EstadoValidacion>(estadoInicial())
const resumen = ref<string[]>([])
const cargado = ref(!editando.value)
// A11: snapshot para detectar cambios reales, no solo el hecho de abrir el form.
const original = ref(JSON.stringify(form.value))
const { autorizarSalida, preguntar } = useSalidaSegura(
  () => JSON.stringify(form.value) !== original.value,
  () => `el producto ${editando.value ? '#' + id.value : 'nuevo'}`
)

function atrib(campo: keyof ProductFormValues, ayuda: string[] = [], obligatorio = false) {
  return atributosCampo(campo, errores.value, estado.value, { ayuda, obligatorio })
}
function alSalir(campo: keyof ProductFormValues) {
  marcarTocado(estado.value, campo)
}
function enfocarPrimerError() {
  nextTick(() => {
    const campo = primerInvalido(ORDEN_CAMPOS, errores.value)
    if (campo) document.getElementById(campo)?.focus()
  })
}

/** A07: valida al salir del campo y al corregir uno ya marcado, sin anunciar cada pulsación. */
watch(form, () => {
  if (!estado.value.enviado && !Object.keys(estado.value.tocados).length) return
  errores.value = erroresTrasCorregir(
    errores.value, validateProductForm(form.value, editando.value), estado.value
  )
}, { deep: true })

watch(busy, valor => emit('ocupado', valor))
onUnmounted(() => emit('ocupado', false))

onMounted(() => {
  if (!editando.value || !Number.isSafeInteger(id.value)) return
  run(async () => {
    form.value = productFormFrom(await api.request(`/api/productos/${id.value}`))
    original.value = JSON.stringify(form.value)
    cargado.value = true
  })
})

function volver() {
  if (busy.value || !preguntar()) return
  autorizarSalida()
  if (props.embebido) emit('cancelar')
  else router.push('/inventario')
}

function enviar() {
  if (busy.value || (editando.value && !cargado.value)) return
  error.value = ''
  resumen.value = []
  estado.value = estadoInicial()
  run(async () => {
    const validacion = validateProductForm(form.value, editando.value)
    estado.value.enviado = true
    errores.value = validacion
    if (Object.keys(validacion).length) {
      resumen.value = resumenErrores(validacion, estado.value, ETIQUETAS, ORDEN_CAMPOS)
      enfocarPrimerError()
      return
    }
    if (!admin.value) throw new Error('Debes iniciar sesión para guardar el catálogo.')
    const cuerpo = productPayload(form.value, editando.value)
    try {
      const respuesta = await api.request<{ id: number; nombre: string }>(
        editando.value ? `/api/productos/${id.value}` : '/api/productos',
        editando.value ? 'PUT' : 'POST', cuerpo)
      notice.value = editando.value
        ? `Producto «${respuesta.nombre}» actualizado sin perder sus existencias.`
        : `Producto «${respuesta.nombre}» creado${Number(cuerpo.stockInicial ?? 0) > 0 ? ' con su movimiento de entrada' : ''}.`
      original.value = JSON.stringify(form.value)
      autorizarSalida()
      if (props.embebido) emit('guardado', respuesta)
      else router.push('/inventario')
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.campos).length) {
        errores.value = erroresDelServidor(e.campos)
        resumen.value = resumenErrores(errores.value, estado.value, ETIQUETAS, ORDEN_CAMPOS)
        enfocarPrimerError()
        if (e.csrf) window.dispatchEvent(new Event('csrf-expired'))
        return
      }
      throw e
    }
  })
}

const costoCop = computed(() => cop(Number(form.value.costo) || 0))
const precioCop = computed(() => cop(Number(form.value.precio) || 0))
const ganancia = computed(() => gananciaEstimada(form.value.costo, form.value.precio))
</script>

<template>
  <section v-if="!embebido" class="page-heading">
    <div>
      <span class="eyebrow">CATÁLOGO · PRODUCTOS</span>
      <h1>{{ editando ? 'Editar producto' : 'Crear producto' }}</h1>
      <p class="muted">Completa la información que identifica, describe y valora el producto. Los campos con * son obligatorios.</p>
    </div>
    <button type="button" @click="volver">← Volver</button>
  </section>

  <p v-if="!admin" class="notice" role="status">Estás consultando. Guardar productos requiere un usuario ADMIN.</p>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <div v-if="resumen.length" class="banner error resumen-errores" role="alert" tabindex="-1">
    <p><strong>Revisa estos campos antes de guardar:</strong></p>
    <ul><li v-for="(aviso, indice) in resumen" :key="indice">{{ aviso }}</li></ul>
  </div>
  <p v-if="busy && !cargado" class="empty" role="status">Cargando producto…</p>

  <form v-if="cargado" class="panel product-form" novalidate @submit.prevent="enviar">
    <fieldset :disabled="busy || !admin">
      <fieldset class="form-section">
        <legend>Información básica</legend>
        <div class="form-grid">
          <label for="codigo">Referencia / código *
            <input v-bind="atrib('codigo', [], true)" v-model="form.codigo" maxlength="40" placeholder="Ej. INT-V6-NEG-1" autocomplete="off" @blur="alSalir('codigo')">
            <small v-if="errorVisible(errores, estado, 'codigo')" id="codigo-error" class="field-error" role="alert">{{ errores.codigo }}</small>
          </label>
          <label for="nombre">Nombre *
            <input v-bind="atrib('nombre', [], true)" v-model="form.nombre" maxlength="120" placeholder="Ej. Intercomunicador V6 Pro" @blur="alSalir('nombre')">
            <small v-if="errorVisible(errores, estado, 'nombre')" id="nombre-error" class="field-error" role="alert">{{ errores.nombre }}</small>
          </label>
          <label for="categoria">Categoría
            <input v-bind="atrib('categoria')" v-model="form.categoria" maxlength="120" placeholder="Ej. Intercomunicadores" @blur="alSalir('categoria')">
            <small v-if="errorVisible(errores, estado, 'categoria')" id="categoria-error" class="field-error" role="alert">{{ errores.categoria }}</small>
          </label>
          <label for="marca">Marca
            <input v-bind="atrib('marca')" v-model="form.marca" maxlength="120" placeholder="Ej. Ejeas" @blur="alSalir('marca')">
            <small v-if="errorVisible(errores, estado, 'marca')" id="marca-error" class="field-error" role="alert">{{ errores.marca }}</small>
          </label>
          <label for="modelo">Modelo
            <input v-bind="atrib('modelo')" v-model="form.modelo" maxlength="120" placeholder="Ej. V6 Pro" @blur="alSalir('modelo')">
            <small v-if="errorVisible(errores, estado, 'modelo')" id="modelo-error" class="field-error" role="alert">{{ errores.modelo }}</small>
          </label>
        </div>
      </fieldset>

      <fieldset class="form-section">
        <legend>Características</legend>
        <div class="form-grid">
          <label for="color">Color
            <input v-bind="atrib('color')" v-model="form.color" maxlength="120" placeholder="Ej. Negro" @blur="alSalir('color')">
            <small v-if="errorVisible(errores, estado, 'color')" id="color-error" class="field-error" role="alert">{{ errores.color }}</small>
          </label>
          <label for="version">Versión
            <input v-bind="atrib('version')" v-model="form.version" maxlength="120" placeholder="Ej. Bluetooth 5.1" @blur="alSalir('version')">
            <small v-if="errorVisible(errores, estado, 'version')" id="version-error" class="field-error" role="alert">{{ errores.version }}</small>
          </label>
          <label for="presentacion">Presentación
            <input v-bind="atrib('presentacion')" v-model="form.presentacion" maxlength="120" placeholder="Ej. Individual o caja" @blur="alSalir('presentacion')">
            <small v-if="errorVisible(errores, estado, 'presentacion')" id="presentacion-error" class="field-error" role="alert">{{ errores.presentacion }}</small>
          </label>
          <label class="wide" for="descripcion">Descripción / especificaciones
            <textarea v-bind="atrib('descripcion', ['descripcion-ayuda'])" v-model="form.descripcion" maxlength="500" rows="3" placeholder="Conectividad, contenido del empaque, medidas…" @blur="alSalir('descripcion')"></textarea>
            <small id="descripcion-ayuda" class="field-hint">{{ contador(form.descripcion, 500) }}</small>
            <small v-if="errorVisible(errores, estado, 'descripcion')" id="descripcion-error" class="field-error" role="alert">{{ errores.descripcion }}</small>
          </label>
        </div>
      </fieldset>

      <fieldset class="form-section">
        <legend>Precios</legend>
        <div class="form-grid">
          <label for="costo">Costo de compra *
            <input v-bind="atrib('costo', ['costo-ayuda'], true)" v-model="form.costo" inputmode="decimal" placeholder="0.00" @blur="alSalir('costo')">
            <small id="costo-ayuda" class="field-hint">COP · se guardará como {{ costoCop }}</small>
            <small v-if="errorVisible(errores, estado, 'costo')" id="costo-error" class="field-error" role="alert">{{ errores.costo }}</small>
          </label>
          <label for="precio">Precio de venta *
            <input v-bind="atrib('precio', ['precio-ayuda'], true)" v-model="form.precio" inputmode="decimal" placeholder="0.00" @blur="alSalir('precio')">
            <small id="precio-ayuda" class="field-hint">COP · se guardará como {{ precioCop }}</small>
            <small v-if="errorVisible(errores, estado, 'precio')" id="precio-error" class="field-error" role="alert">{{ errores.precio }}</small>
          </label>
        </div>
        <p v-if="ganancia !== null" class="muted small">Ganancia estimada por unidad: <strong>{{ cop(ganancia) }}</strong> (precio menos costo; no incluye otros gastos).</p>
        <p class="muted small">Escribe solo números con hasta dos decimales. El servidor valida y devuelve los importes definitivos.</p>
      </fieldset>

      <fieldset class="form-section">
        <legend>Existencias</legend>
        <div class="form-grid">
          <label for="stockMinimo">Stock mínimo *
            <input v-bind="atrib('stockMinimo', [], true)" v-model="form.stockMinimo" inputmode="numeric" placeholder="0" @blur="alSalir('stockMinimo')">
            <small v-if="errorVisible(errores, estado, 'stockMinimo')" id="stockMinimo-error" class="field-error" role="alert">{{ errores.stockMinimo }}</small>
          </label>
          <template v-if="!editando">
            <label for="stockInicial">Cantidad inicial (opcional)
              <input v-bind="atrib('stockInicial', ['stockInicial-ayuda'])" v-model="form.stockInicial" inputmode="numeric" placeholder="0" @blur="alSalir('stockInicial')">
              <small id="stockInicial-ayuda" class="field-hint">Entero. Cero o vacío no genera movimiento.</small>
              <small v-if="errorVisible(errores, estado, 'stockInicial')" id="stockInicial-error" class="field-error" role="alert">{{ errores.stockInicial }}</small>
            </label>
            <label class="wide" for="motivoStockInicial">Motivo de las existencias iniciales
              <input v-bind="atrib('motivoStockInicial', ['motivoStockInicial-ayuda'])" v-model="form.motivoStockInicial" maxlength="300" placeholder="Ej. Inventario inicial contado" @blur="alSalir('motivoStockInicial')">
              <small id="motivoStockInicial-ayuda" class="field-hint">Obligatorio solo si la cantidad inicial es mayor que cero. {{ contador(form.motivoStockInicial, 300) }}</small>
              <small v-if="errorVisible(errores, estado, 'motivoStockInicial')" id="motivoStockInicial-error" class="field-error" role="alert">{{ errores.motivoStockInicial }}</small>
            </label>
          </template>
        </div>
        <p v-if="editando" class="muted small">Las existencias actuales no se editan aquí: usa «Ingresar mercancía» o «Corregir existencias» desde el detalle.</p>
      </fieldset>
    </fieldset>
    <p v-if="editando && !cargado" class="empty" role="status">Cargando producto…</p>

    <div class="actions form-actions">
      <button class="primary" :disabled="busy || !admin || (editando && !cargado)">{{ busy ? 'Guardando…' : 'Guardar producto' }}</button>
      <button v-if="!embebido" type="button" :disabled="busy" @click="volver">Cancelar</button>
    </div>
  </form>
</template>
