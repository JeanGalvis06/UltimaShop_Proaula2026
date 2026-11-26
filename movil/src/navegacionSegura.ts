import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

/** A11: decisiones puras sobre abandonar un formulario con cambios sin guardar. */
export function debePreguntar(sucio: boolean, autorizado: boolean): boolean {
  return sucio && !autorizado
}

export function mensajeCambiosSinGuardar(nombre: string): string {
  return `Hay cambios sin guardar en ${nombre}. Al salir o recargar se perderán. ¿Salir de todos modos?`
}

/**
 * Protege ruta y recarga mientras hay cambios. Tras un guardado correcto se llama
 * a autorizarSalida() para no interrumpir la navegación posterior.
 */
export function useSalidaSegura(estaSucio: () => boolean, nombre: () => string) {
  const autorizado = ref(false)

  function autorizarSalida() { autorizado.value = true }
  function reiniciarSalida() { autorizado.value = false }
  function preguntar(): boolean {
    if (!debePreguntar(estaSucio(), autorizado.value)) return true
    return window.confirm(mensajeCambiosSinGuardar(nombre()))
  }
  function alRecargar(evento: BeforeUnloadEvent) {
    if (!debePreguntar(estaSucio(), autorizado.value)) return
    evento.preventDefault()
    evento.returnValue = ''
  }

  onBeforeRouteLeave(preguntar)
  onMounted(() => window.addEventListener('beforeunload', alRecargar))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', alRecargar))

  return { autorizarSalida, reiniciarSalida, preguntar }
}
