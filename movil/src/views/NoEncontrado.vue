<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <section class="panel"
           role="alert"
           aria-labelledby="no-encontrado-titulo">
    <span class="eyebrow">RUTA INEXISTENTE</span>
    <h1 id="no-encontrado-titulo">No encontramos esta pantalla</h1>
    <p class="muted">La dirección no corresponde a una sección de Ultima Shop. No se hizo ningún cambio.</p>
    <div class="actions">
      <RouterLink class="primary" to="/inicio">Ir al inicio</RouterLink>
      <button type="button" @click="router.back()">Volver</button>
    </div>
  </section>
</template>
