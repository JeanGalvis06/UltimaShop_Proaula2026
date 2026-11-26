<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import { cop, type VarianteDetalle } from '../types'
import { useTask } from '../useTask'

const route = useRoute()
const id = computed(() => Number(route.params.id))
const data = ref<VarianteDetalle | null>(null)
const { busy, error, run } = useTask()
const load = () => run(async () => {
  if (!Number.isSafeInteger(id.value) || id.value <= 0) throw new Error('Identificador de variante no válido.')
  data.value = await api.request<VarianteDetalle>(`/api/variantes/${id.value}`)
})
onMounted(load)
</script>

<template>
  <section class="page-heading">
    <div>
      <span class="eyebrow">CATÁLOGO · VARIANTES</span>
      <h1>Detalle de presentación</h1>
      <p class="muted">Lotes en orden FIFO, unidades identificadas y destinos de movimiento.</p>
    </div>
    <button :disabled="busy" @click="load">Actualizar</button>
  </section>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="busy && !data" role="status" class="empty">Cargando detalle…</p>

  <template v-if="data">
    <section class="panel editor" aria-labelledby="variante-titulo">
      <div class="section-title"><h2 id="variante-titulo">{{ data.variante.productoNombre }}</h2><button type="button" @click="$router.push('/inventario/variantes')">← Volver</button></div>
      <p class="muted">Referencia <b>{{ data.variante.productoCodigo }}</b> · SKU <b>{{ data.variante.sku }}</b></p>
      <div class="detail-grid">
        <div><small>Color</small><strong>{{ data.variante.color || '—' }}</strong></div>
        <div><small>Versión</small><strong>{{ data.variante.version || '—' }}</strong></div>
        <div><small>Presentación</small><strong>{{ data.variante.presentacion || 'Individual' }}</strong></div>
        <div><small>Seguimiento</small><strong>{{ data.variante.seguimiento === 'unidad' ? 'Por unidad' : 'Por cantidad' }}</strong></div>
        <div><small>Precio sugerido</small><strong>{{ cop(data.variante.precioSugerido) }}</strong></div>
        <div><small>Costo promedio</small><strong>{{ cop(data.variante.costoPromedio) }}</strong></div>
        <div><small>Existencias</small><strong>{{ data.variante.stock }} uds.</strong></div>
        <div><small>Valor de inventario</small><strong>{{ cop(data.variante.valorInventario) }}</strong></div>
        <div><small>Stock mínimo</small><strong>{{ data.variante.stockMinimo }} uds.</strong></div>
        <div><small>Estado</small><strong>{{ data.variante.activo ? 'Activa' : 'Inactiva' }}</strong></div>
      </div>
      <p class="muted small">El stock se calcula desde los lotes. No se edita directamente: entra por recepciones y sale por ventas con FIFO.</p>
    </section>

    <section class="panel" aria-labelledby="lotes-titulo">
      <h2 id="lotes-titulo">Lotes disponibles</h2>
      <p v-if="!data.lotes.length" class="empty">Esta presentación aún no tiene lotes con existencias.</p>
      <div v-else class="table-wrap">
        <table>
          <thead><tr><th>Orden FIFO</th><th>Entrada</th><th>Quedan</th><th>Costo unitario</th><th>Valor restante</th><th>Origen</th></tr></thead>
          <tbody>
            <tr v-for="(lote, indice) in data.lotes" :key="lote.id">
              <td>{{ indice + 1 }}</td>
              <td>{{ lote.cantidad }}</td>
              <td>{{ lote.restante }}</td>
              <td>{{ cop(lote.costoUnitario) }}</td>
              <td>{{ cop(lote.costoRestante) }}</td>
              <td>{{ lote.origen }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="data.variante.seguimiento === 'unidad'" class="panel" aria-labelledby="unidades-titulo">
      <h2 id="unidades-titulo">Unidades identificadas</h2>
      <p v-if="!data.unidades.length" class="empty">No hay unidades registradas.</p>
      <div v-else class="table-wrap">
        <table>
          <thead><tr><th>Código</th><th>Serial</th><th>Estado</th></tr></thead>
          <tbody>
            <tr v-for="unidad in data.unidades" :key="unidad.id">
              <td>{{ unidad.codigo }}</td>
              <td>{{ unidad.serial || '—' }}</td>
              <td>{{ unidad.estado }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel" aria-labelledby="destinos-titulo">
      <h2 id="destinos-titulo">Movimientos de esta presentación</h2>
      <p class="muted">{{ data.destinos.length ? data.destinos.join(' · ') : 'Sin movimientos registrados.' }}</p>
    </section>
  </template>
</template>
