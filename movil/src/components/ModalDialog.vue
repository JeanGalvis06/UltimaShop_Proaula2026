<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { cierrePorEscape } from '../modalCierre'

const props = withDefaults(defineProps<{
  open: boolean
  titulo: string
  estado?: string
  ocupado?: boolean
  bloqueado?: boolean
}>(), {
  estado: '',
  ocupado: false,
  bloqueado: false
})

const emit = defineEmits<{ (evento: 'update:open', valor: boolean): void }>()

const dialogo = ref<HTMLDialogElement | null>(null)
const idTitulo = useId()
const idEstado = useId()
let sucio = false
let focoAnterior: HTMLElement | null = null

const noCerrar = computed(() => props.bloqueado || props.ocupado)

function marcarCambio() {
  sucio = true
}

function solicitarCierre() {
  const resultado = cierrePorEscape({
    bloqueado: props.bloqueado,
    ocupado: props.ocupado,
    sucio,
    confirmar: mensaje => window.confirm(mensaje)
  })
  if (resultado.cerrar) {
    emit('update:open', false)
    return
  }
  if (!resultado.aviso) return
  // Diferir la alerta evita que el navegador cierre el diálogo nativo al perder
  // el foco; la operación sigue bloqueada y la clave debe permanecer visible.
  window.setTimeout(() => {
    window.alert(resultado.aviso!)
    if (dialogo.value && !dialogo.value.open) {
      dialogo.value.showModal()
      primerCampo(dialogo.value)?.focus()
    }
  }, 0)
}

function alHacerClic(evento: MouseEvent) {
  if (evento.target === dialogo.value) solicitarCierre()
}

// A03: el evento nativo cancel cierra el <dialog> aunque el usuario rechace el
// confirm. Se previene siempre y solo el estado decide si se cierra.
function alCancelar(evento: Event) {
  evento.preventDefault()
  solicitarCierre()
}

function alCerrar() {
  if (props.open) emit('update:open', false)
}

function primerCampo(elemento: HTMLElement): HTMLElement | null {
  return elemento.querySelector<HTMLElement>(
    'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
  ) ?? elemento.querySelector<HTMLElement>('button:not([disabled])')
}

function atraparTab(evento: KeyboardEvent) {
  if (evento.key !== 'Tab' || !dialogo.value) return
  const enfocables = Array.from(dialogo.value.querySelectorAll<HTMLElement>(
    'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href]'
  )).filter(elemento => elemento.offsetParent !== null || elemento === document.activeElement)
  if (!enfocables.length) return
  const primero = enfocables[0]
  const ultimo = enfocables[enfocables.length - 1]
  if (evento.shiftKey && document.activeElement === primero) {
    evento.preventDefault()
    ultimo.focus()
  } else if (!evento.shiftKey && document.activeElement === ultimo) {
    evento.preventDefault()
    primero.focus()
  }
}

watch(() => props.open, async abierto => {
  const elemento = dialogo.value
  if (!elemento) return
  if (abierto) {
    focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    sucio = false
    document.body.classList.add('modal-abierto')
    await nextTick()
    if (!elemento.open) {
      try { elemento.showModal() } catch { /* ya abierto por montaje */ }
    }
    primerCampo(elemento)?.focus()
  } else {
    if (elemento.open) elemento.close()
    document.body.classList.remove('modal-abierto')
    sucio = false
    if (focoAnterior && typeof focoAnterior.focus === 'function') focoAnterior.focus()
  }
})

onMounted(async () => {
  await nextTick()
  if (props.open && dialogo.value && !dialogo.value.open) {
    dialogo.value.showModal()
    primerCampo(dialogo.value)?.focus()
  }
})

onBeforeUnmount(() => {
  document.body.classList.remove('modal-abierto')
  if (dialogo.value?.open) dialogo.value.close()
})
</script>

<template>
  <dialog ref="dialogo"
          class="modal-flotante"
          :aria-labelledby="idTitulo"
          :aria-describedby="idEstado"
          @input="marcarCambio"
          @change="marcarCambio"
          @cancel="alCancelar"
          @close="alCerrar"
          @click="alHacerClic"
          @keydown="atraparTab">
    <header class="modal-cabecera">
      <div>
        <span class="eyebrow">VENTANA DE OPERACIÓN</span>
        <h2 :id="idTitulo">{{ titulo }}</h2>
      </div>
      <button type="button" class="modal-cerrar" aria-label="Cerrar ventana" @click="solicitarCierre">×</button>
    </header>
    <div class="modal-cuerpo">
      <slot />
    </div>
    <footer class="modal-pie">
      <small :id="idEstado" class="modal-estado" role="status">
        {{ estado || (ocupado ? 'Guardando… No cierres esta ventana; el resultado puede ser incierto.' : 'Escape cierra sin guardar si no hay cambios pendientes.') }}
      </small>
      <div class="modal-acciones">
        <slot name="acciones">
          <button type="button" :disabled="noCerrar" @click="solicitarCierre">Cancelar</button>
        </slot>
      </div>
    </footer>
  </dialog>
</template>
