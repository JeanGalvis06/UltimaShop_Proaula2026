<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, ApiError } from '../api'
import { user } from '../session'
import type { UsuarioResumen } from '../types'
import { mensajeInvitacion, type InvitacionResponse } from '../invitaciones'
import { useTask } from '../useTask'
import ModalDialog from '../components/ModalDialog.vue'

const usuarios = ref<UsuarioResumen[]>([])
const cargado = ref(false)
const abriendo = ref(false)
const nombre = ref(''), correo = ref(''), rol = ref<'EMPRENDEDOR'>('EMPRENDEDOR')
const errores = ref<Record<string, string>>({})
const errorModal = ref('')
const success = ref('')
const { busy, error, run } = useTask()
// A04: el aviso de una operación fallida vive dentro de la ventana mientras esta
// sigue abierta; no se duplica detrás del fondo modal.
const errorVisible = computed(() => errorModal.value || (abriendo.value ? error.value : ''))

const formularioOpen = computed({
  get: () => abriendo.value,
  set: (abierto: boolean) => { abriendo.value = abierto }
})
const admin = computed(() => user.value?.rol === 'ADMIN')

async function cargar() {
  usuarios.value = await api.request<UsuarioResumen[]>('/api/usuarios')
  cargado.value = true
}
onMounted(() => run(cargar))

function abrirInvitacion() {
  success.value = ''
  error.value = ''
  errorModal.value = ''
  errores.value = {}
  nombre.value = ''
  correo.value = ''
  rol.value = 'EMPRENDEDOR'
  abriendo.value = true
}

function invitar() {
  error.value = ''
  errorModal.value = ''
  errores.value = {}
  const nuevos: Record<string, string> = {}
  if (!nombre.value.trim()) nuevos.nombre = 'Indica el nombre.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.value.trim())) nuevos.correo = 'Indica un correo válido.'
  errores.value = nuevos
  if (Object.keys(nuevos).length) return
  run(async () => {
    try {
      const respuesta = await api.request<InvitacionResponse>('/api/usuarios/invitar', 'POST', {
        nombre: nombre.value.trim(), correo: correo.value.trim(), rol: rol.value
      })
      abriendo.value = false
      success.value = mensajeInvitacion(respuesta)
      await cargar()
    } catch (e) {
      if (e instanceof ApiError && (e.status === 400 || e.status === 409)) {
        errorModal.value = e.message
        if (e.campos.nombre) errores.value.nombre = e.campos.nombre
        if (e.campos.correo) errores.value.correo = e.campos.correo
        return
      }
      throw e
    }
  })
}

function reenviar(usuario: UsuarioResumen) {
  success.value = ''
  error.value = ''
  run(async () => {
    const respuesta = await api.request<{ mensaje: string }>(`/api/usuarios/${usuario.id}/reenviar`, 'POST')
    success.value = respuesta.mensaje
    await cargar()
  })
}

function cambiarEstado(usuario: UsuarioResumen, activo: boolean) {
  success.value = ''
  error.value = ''
  run(async () => {
    if (!window.confirm(activo ? `¿Activar a ${usuario.nombre}?` : `¿Desactivar a ${usuario.nombre}?`)) return
    const respuesta = await api.request<{ mensaje: string }>(`/api/usuarios/${usuario.id}/estado`, 'POST', { activo })
    success.value = respuesta.mensaje
    await cargar()
  })
}
</script>

<template>
  <section class="page-heading">
    <div>
      <span class="eyebrow">SEGURIDAD · ADMIN</span>
      <h1>Usuarios</h1>
      <p class="muted">Invitaciones con enlace de un solo uso. El correo aceptado por Brevo no prueba entrega ni activación.</p>
    </div>
    <button v-if="admin" class="primary" type="button" :disabled="busy" @click="abrirInvitacion">+ Invitar usuario</button>
  </section>
  <p v-if="!admin" class="notice" role="status">Solo un administrador puede ver y gestionar usuarios.</p>
  <p v-if="error && !abriendo" class="error" role="alert">{{ error }}</p>
  <p v-if="success && !abriendo" class="notice" role="status">{{ success }}</p>
  <p v-if="busy && !cargado" class="empty" role="status">Consultando usuarios…</p>

  <div class="catalog-grid">
    <article v-for="usuario in usuarios" :key="usuario.id" class="panel catalog-card">
      <div class="section-title"><span class="code">{{ usuario.username }}</span><span class="pill" :class="{ warning: !usuario.activo }">{{ usuario.rol === 'ADMIN' ? 'Administrador' : 'Emprendedor' }}</span></div>
      <h2>{{ usuario.nombre }}</h2>
      <p class="muted description">{{ usuario.correo || 'Sin correo' }}</p>
      <div class="stock">
        <span :class="{ low: !usuario.activo || !usuario.correoVerificado }">
          {{ usuario.activo && usuario.correoVerificado ? 'Activo' : usuario.correoVerificado ? 'Inactivo' : 'Invitación pendiente' }}
        </span>
      </div>
      <div v-if="admin" class="actions">
        <button v-if="!usuario.correoVerificado" type="button" :disabled="busy" @click="reenviar(usuario)">Reenviar invitación</button>
        <button type="button" :disabled="busy" @click="cambiarEstado(usuario, !usuario.activo)">{{ usuario.activo ? 'Desactivar' : 'Activar' }}</button>
      </div>
    </article>
  </div>

  <ModalDialog v-model:open="formularioOpen"
               titulo="Invitar usuario"
               :ocupado="busy"
               estado="Se crea una cuenta pendiente con token de invitación de un solo uso y vigencia limitada.">
    <template v-if="abriendo">
      <p class="muted small">El enlace se envía al correo indicado. No se guarda el token en texto plano y la cuenta permanece inactiva hasta completar la activación.</p>
      <p v-if="errorVisible" class="error" role="alert">{{ errorVisible }}</p>
      <form novalidate @submit.prevent="invitar">
        <fieldset :disabled="busy">
          <label>Nombre *
            <input id="invitacion-nombre" v-model="nombre" maxlength="120" autocomplete="name"
                   aria-required="true" :aria-invalid="!!errores.nombre"
                   aria-describedby="invitacion-nombre-error">
            <small id="invitacion-nombre-error" v-if="errores.nombre" class="field-error" role="alert">{{ errores.nombre }}</small>
          </label>
          <label>Correo *
            <input id="invitacion-correo" v-model="correo" type="email" maxlength="254" autocomplete="email"
                   aria-required="true" :aria-invalid="!!errores.correo"
                   aria-describedby="invitacion-correo-error">
            <small id="invitacion-correo-error" v-if="errores.correo" class="field-error" role="alert">{{ errores.correo }}</small>
          </label>
          <label>Rol
            <select v-model="rol">
              <option value="EMPRENDEDOR">Emprendedor</option>
              
            </select>
          </label>
          <div class="actions"><button class="primary">{{ busy ? 'Creando…' : 'Crear invitación' }}</button></div>
        </fieldset>
      </form>
    </template>
  </ModalDialog>
</template>
