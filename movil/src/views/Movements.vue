<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, query } from '../api'
import { cop, type PaginaMovimientos, type Producto } from '../types'
import { useTask } from '../useTask'
const data = ref<PaginaMovimientos | null>(null)
const products = ref<Producto[]>([])
const product = ref(''), type = ref(''), from = ref(''), to = ref('')
const { busy, error, run } = useTask()
function load(page = 0) {
  run(async () => {
    if (from.value && to.value && from.value > to.value) throw new Error('La fecha inicial no puede ser posterior a la final.')
    data.value = await api.request('/api/movimientos' + query({ productoId: product.value, tipo: type.value, desde: from.value, hasta: to.value, page, size: 10 }))
  })
}
onMounted(() => run(async () => {
  const [page, catalog] = await Promise.all([api.request<PaginaMovimientos>('/api/movimientos?page=0&size=10'), api.request<Producto[]>('/api/productos')])
  data.value = page; products.value = catalog
}))
</script>
<template>
  <section class="page-heading"><div><span class="eyebrow">HISTORIAL</span><h1>Historial</h1><p class="muted">Entradas, salidas y ajustes: cada unidad tiene una historia.</p></div><RouterLink class="button-link" to="/compras">Ver compras →</RouterLink></section>
  <form class="filters panel" @submit.prevent="load()"><label>Producto<select v-model="product"><option value="">Todos los productos</option><option v-for="p in products" :key="p.id" :value="String(p.id)">{{ p.codigo }} · {{ p.nombre }}{{ p.activo ? '' : ' (inactivo)' }}</option></select></label><label>Tipo<select v-model="type"><option value="">Todos</option><option>ENTRADA</option><option>SALIDA</option><option>AJUSTE</option></select></label><label>Desde<input v-model="from" type="date"></label><label>Hasta<input v-model="to" type="date" :min="from || undefined"></label><button :disabled="busy">{{ busy ? 'Consultando…' : 'Filtrar / actualizar' }}</button></form>
  <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="busy" role="status" class="empty">Consultando movimientos…</p>
  <template v-if="data"><p class="muted small">{{ data.totalElements }} movimientos encontrados</p><p v-if="!data.content.length && !busy" class="empty">No hay movimientos para estos filtros.</p><article v-for="m in data.content" :key="m.id" class="panel movement"><div class="section-title"><span class="pill" :class="{ warning: m.tipo === 'AJUSTE' }">{{ m.tipo }}</span><small>{{ m.fechaLocal }}</small></div><h2>{{ m.nombreProducto }}</h2><p class="muted small">{{ m.codigoProducto }} · Producto #{{ m.productoId }} · Movimiento #{{ m.id }}</p><div class="movement-numbers"><span>Antes <b>{{ m.cantidadAnterior }}</b></span><span>Cambio <b>{{ m.cambio > 0 ? '+' : '' }}{{ m.cambio }}</b></span><span>Después <b>{{ m.cantidadResultante }}</b></span></div><p>{{ m.motivo }}</p><p v-if="m.clase === 'compra'" class="muted small">Costo de inventario: {{ cop(m.costo ?? 0) }}</p><p class="muted small">Registrado por {{ m.usuarioNombre }} <RouterLink v-if="m.ventaId" :to="`/ventas?venta=${m.ventaId}`">· Venta #{{ m.ventaId }} →</RouterLink><RouterLink v-if="m.compraId" :to="`/compras?compra=${m.compraId}`">· Compra #{{ m.compraId }} →</RouterLink></p></article><div class="pagination"><button :disabled="busy || data.page === 0" @click="load(data.page - 1)">Anterior</button><span>{{ data.totalPages ? data.page + 1 : 0 }} / {{ data.totalPages }}</span><button :disabled="busy || data.page + 1 >= data.totalPages" @click="load(data.page + 1)">Siguiente</button></div></template>
</template>
