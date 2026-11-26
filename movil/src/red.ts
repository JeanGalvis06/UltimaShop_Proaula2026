/** Red y mensajes de usuario (A12). Las decisiones son puras y se prueban sin DOM. */

export type ApiErrorKind = 'http' | 'red' | 'timeout'

export interface ErrorParaUsuario {
  message: string
  status: number
  campos: Record<string, string>
  kind: ApiErrorKind
  csrf: boolean
}

const TIMEOUT_MS = 12000

/** Un timeout nunca reenvía: solo aborta la solicitud en curso. */
export async function fetchConTimeout(
  fetcher: (url: string, init?: RequestInit) => Promise<Response>,
  url: string,
  init: RequestInit,
  milisegundos = TIMEOUT_MS
): Promise<Response> {
  const controlador = new AbortController()
  const externa = init.signal
  const alAbortar = () => controlador.abort(externa?.reason)
  if (externa) externa.addEventListener('abort', alAbortar, { once: true })
  let agotado = false
  const temporizador = setTimeout(() => {
    agotado = true
    controlador.abort(new DOMException('Tiempo de espera agotado', 'TimeoutError'))
  }, milisegundos)
  try {
    return await fetcher(url, { ...init, signal: controlador.signal })
  } catch (causa) {
    const tipo: ApiErrorKind = agotado ? 'timeout' : 'red'
    const error = new Error('red') as Error & { tipo?: ApiErrorKind; causa?: unknown }
    error.tipo = tipo
    error.causa = causa
    throw error
  } finally {
    clearTimeout(temporizador)
    externa?.removeEventListener('abort', alAbortar)
  }
}

/** Texto para la persona; los detalles técnicos quedan para el registro seguro. */
export function mensajeUsuario(error: ErrorParaUsuario): string {
  if (error.kind === 'timeout') {
    return 'La solicitud tardó demasiado. No se confirmó el resultado; revisa el historial o consulta el estado antes de repetir.'
  }
  if (error.kind === 'red') {
    return 'No se pudo contactar al servidor. Revisa la conexión. El resultado de una operación enviada puede ser incierto.'
  }
  if (error.status === 401) return 'Tu sesión terminó. Inicia sesión de nuevo.'
  if (error.status === 403) {
    return error.csrf
      ? 'La seguridad de la sesión venció. Renueva la seguridad y vuelve a intentarlo explícitamente; no se reenvió la operación.'
      : 'Tu rol no permite esta operación. No se reenvió ninguna solicitud.'
  }
  if (error.status === 404) return 'La ruta o el recurso solicitado no existe.'
  if (error.status >= 500) {
    return 'El servidor no pudo completar la operación. No se confirmó el resultado; vuelve a intentarlo solo después de revisar.'
  }
  if (Object.keys(error.campos).length) return 'Revisa los campos indicados.'
  return error.message
}
