<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { clearSession, notice, user } from '../session'
import type { Perfil } from '../types'
import { useTask } from '../useTask'

const { busy, error, run } = useTask()
const router = useRouter()
const perfil = ref<Perfil | null>(null)
const nombre = ref(''), telefono = ref('')

onMounted(() => run(async () => {
  const datos = await api.perfil()
  perfil.value = datos
  nombre.value = datos.nombre
  telefono.value = datos.telefono ?? ''
}, { reintentable: true }))

async function guardar() {
  await run(async () => {
    const respuesta = await api.actualizarPerfil({ nombre: nombre.value.trim(), telefono: telefono.value.trim() || null })
    if (user.value) user.value.nombre = nombre.value.trim()
    await recargar()
    notice.value = respuesta.mensaje
  })
}

async function recargar() {
  perfil.value = await api.perfil()
  nombre.value = perfil.value.nombre
  telefono.value = perfil.value.telefono ?? ''
}

async function desactivar() {
  if (!window.confirm('¿Desactivar tu cuenta? Se cerrará la sesión y un administrador deberá reactivarla.')) return
  await run(async () => {
    const respuesta = await api.desactivarPerfil()
    clearSession(respuesta.mensaje)
    await router.replace('/inicio')
  })
}
</script>

<template>
  <section class="panel">
    <div class="panel-top"><div><span class="eyebrow">CUENTA</span><h1>Mi perfil</h1></div></div>
    <div class="panel-body">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="!perfil && !error" class="empty" role="status">Cargando perfil…</p>
      <template v-if="perfil">
        <form @submit.prevent="guardar">
          <label>Nombre<input v-model="nombre" maxlength="120" required :disabled="busy"></label>
          <label>Número de celular<input v-model="telefono" type="tel" maxlength="30" placeholder="Ej. 3160508337" :disabled="busy"></label>
          <label>Usuario<input :value="perfil.username" disabled></label>
          <label>Correo registrado<input :value="perfil.correo ?? 'No registrado'" disabled></label>
          <p class="muted small">El correo de registro no se puede modificar.</p>
          <button class="primary" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar perfil' }}</button>
        </form>
        <section v-if="perfil.esEmprendedor" class="panel soporte">
          <div class="panel-top"><h2>Soporte y contacto</h2></div>
          <div class="panel-body">
            <p>Contacto: Jean Galvis, tel: 3160508337, Correo: jean.galvismiranda@unicolombo.edu.co</p>
            <button class="secondary" type="button" :disabled="busy" @click="desactivar">Desactivar mi cuenta</button>
            <p class="muted small">Al desactivar se cierra la sesión. Un administrador debe reactivar la cuenta.</p>
          </div>
        </section>
      </template>
    </div>
  </section>
</template>
