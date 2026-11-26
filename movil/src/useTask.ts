import { ref } from 'vue'
import { ApiError } from './api'
import { mensajeUsuario } from './red'

type Tarea = () => Promise<void>
interface Opciones {
  /** Solo operaciones de consulta pueden ofrecer Reintentar sin riesgo de duplicar. */
  reintentable?: boolean
}

export function useTask() {
  const busy = ref(false), error = ref('')
  const puedeReintentar = ref(false)
  let corriendo: Promise<void> | null = null
  let ultima: { tarea: Tarea; reintentable: boolean } | null = null

  function ejecutar(tarea: Tarea, reintentable: boolean): Promise<void> {
    if (corriendo) return corriendo
    ultima = { tarea, reintentable }
    puedeReintentar.value = false
    busy.value = true
    error.value = ''
    corriendo = Promise.resolve().then(tarea)
      .catch(e => {
        error.value = e instanceof ApiError
          ? mensajeUsuario({
              message: e.message, status: e.status, campos: e.campos,
              kind: e.kind, csrf: e.csrf
            })
          : (e instanceof Error ? e.message : 'Ocurrió un error inesperado.')
        // 401 exige iniciar sesión de nuevo; reintentar no tendría sentido.
        puedeReintentar.value = reintentable && !(e instanceof ApiError && e.status === 401)
        // Solo un rechazo CSRF debe mostrar «renovar seguridad»; un 403 por rol no.
        if (e instanceof ApiError && e.csrf) window.dispatchEvent(new Event('csrf-expired'))
      })
      .finally(() => { busy.value = false; corriendo = null })
    return corriendo
  }

  function run(tarea: Tarea, opciones: Opciones = {}) {
    return ejecutar(tarea, opciones.reintentable === true)
  }

  function reintentar() {
    if (!ultima || !ultima.reintentable || !puedeReintentar.value || busy.value) return Promise.resolve()
    return ejecutar(ultima.tarea, true)
  }

  return { busy, error, run, reintentar, puedeReintentar }
}
