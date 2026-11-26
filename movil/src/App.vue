<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, ApiError } from './api'
import { enlacesPara, rutaPermitida } from './navegacionRoles'
import { clearSession, notice, sessionEpoch, user } from './session'
import { resetSales, salesState } from './salesState'
import { useTask } from './useTask'

const { busy, error, run, reintentar, puedeReintentar } = useTask()
const checking = ref(true), username = ref(''), password = ref(''), renewNeeded = ref(false)
const baseUrl = import.meta.env.BASE_URL
const ruta = useRoute()
const router = useRouter()
const links = computed(() => enlacesPara(user.value?.rol))
const iniciales = computed(() => (user.value?.nombre ?? '').trim().split(/\s+/).slice(0, 2).map(n => n[0] ?? '').join('').toUpperCase())
watch(user, (actual) => {
  if (actual && !rutaPermitida(ruta.path, actual.rol)) router.replace('/usuarios')
}, { immediate: true })
function csrfExpired() { renewNeeded.value = true }
function warnUncertainSale(event: BeforeUnloadEvent) {
  if (salesState.draft.sent && !salesState.draft.confirmed) { event.preventDefault(); event.returnValue = '' }
}
onMounted(async () => {
  window.addEventListener('csrf-expired', csrfExpired)
  window.addEventListener('beforeunload', warnUncertainSale)
  await run(async () => {
    try { user.value = await api.me(); await api.refreshCsrf() }
    catch (e) { if (e instanceof ApiError && e.status === 401) notice.value = ''; else throw e }
  }, { reintentable: true })
  checking.value = false
})
onUnmounted(() => { window.removeEventListener('csrf-expired', csrfExpired); window.removeEventListener('beforeunload', warnUncertainSale) })
async function login() {
  await run(async () => {
    try {
      const authenticated = await api.login(username.value.trim(), password.value)
      user.value = authenticated; notice.value = ''; renewNeeded.value = false
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) throw new Error('No se confirmó la sesión. Revisa tu usuario y contraseña.')
      throw e
    } finally { password.value = '' }
  })
}
async function logout() {
  if (salesState.draft.pending) return
  if (salesState.draft.sent && !salesState.draft.confirmed && !window.confirm('Hay una venta sin resultado confirmado. Cerrar sesión borrará su clave de memoria. Revisa el historial antes de salir. ¿Cerrar sesión de todos modos?')) return
  await run(async () => {
    let message = 'Sesión cerrada y confirmada por el servidor.'
    try { await api.logout() }
    catch { message = 'Cierre local realizado. El servidor no confirmó el cierre: la cookie podría seguir activa. Vuelve a conectar y cierra sesión otra vez.' }
    finally { resetSales(); clearSession(message); password.value = ''; renewNeeded.value = false }
  })
}
async function renew() {
  await run(async () => {
    const authenticated = await api.me()
    await api.refreshCsrf(); user.value = authenticated; renewNeeded.value = false
    notice.value = 'Seguridad renovada. Puedes reintentar la operación; no se reenvió automáticamente.'
  })
}
</script>

<template>
  <header class="topbar"><a class="brand" :href="user?.rol === 'ADMIN' ? '#/usuarios' : '#/inicio'"><img :src="`${baseUrl}icon.svg`" alt=""><span>ULTIMA <b>SHOP</b><small>Tu negocio en movimiento</small></span></a>
    <details v-if="user" class="perfil-menu-movil"><summary><span class="avatar-iniciales">{{ iniciales }}</span>Mi perfil</summary><div class="perfil-opciones-movil"><RouterLink v-if="user.rol === 'ADMIN'" to="/usuarios">Usuarios</RouterLink><RouterLink to="/perfil">Editar perfil</RouterLink><button type="button" :disabled="busy || salesState.draft.pending" @click="logout">Cerrar sesión</button></div></details>
  </header>
  <main>
    <p v-if="notice" class="notice" role="status">{{ notice }} <button class="text" @click="notice = ''" aria-label="Cerrar aviso">×</button></p>
    <p v-if="error" class="error" role="alert">
      {{ error }}
      <button v-if="puedeReintentar" class="text" :disabled="busy" @click="reintentar">Reintentar consulta</button>
    </p>
    <div v-if="renewNeeded && user" class="notice">Renueva la seguridad antes de reintentar. Si persiste el rechazo, tu rol no permite la operación. <button :disabled="busy" @click="renew">Renovar seguridad</button></div>
    <p v-if="checking" class="empty" role="status">Verificando sesión…</p>
    <section v-else-if="!user" class="login panel">
      <span class="eyebrow">GESTIÓN MÓVIL</span><h1>Todo tu negocio,<br>al alcance de tu mano.</h1><p class="muted">Ingresa para consultar tu operación y seguir vendiendo.</p>
      <form @submit.prevent="login"><label>Usuario<input v-model="username" name="username" autocomplete="username" required maxlength="120" :disabled="busy"></label><label>Contraseña<input v-model="password" name="password" type="password" autocomplete="current-password" required :disabled="busy"></label><button class="primary" :disabled="busy">{{ busy ? 'Verificando…' : 'Ingresar a Ultima Shop' }}</button></form>
      <a class="button-link" href="/registro">Crear usuario</a>
      <p class="muted small">Conexión por sesión del servidor. Esta app necesita conexión para consultar y guardar.</p>
      <button class="text" :disabled="busy" @click="run(async () => { user = await api.me(); await api.refreshCsrf() })">Comprobar sesión existente</button>
      <button v-if="notice.includes('Cierre local')" :disabled="busy" @click="logout">Reintentar cierre en servidor</button>
    </section>
    <RouterView v-else :key="`${sessionEpoch}-${$route.path}`" />
  </main>
  <nav v-if="user" class="bottom-nav" aria-label="Navegación principal"><RouterLink v-for="[path, icon, label] in links" :key="path" :to="`/${path}`"><span aria-hidden="true">{{ icon }}</span>{{ label }}</RouterLink></nav>
</template>
