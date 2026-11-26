import { fetchConTimeout, mensajeUsuario, type ApiErrorKind } from './red'
import type { Csrf, Perfil, User } from './types'

export class ApiError extends Error {
  constructor(message: string, public status = 0, public campos: Record<string, string> = {},
              public kind: ApiErrorKind = 'http', public csrf = false, public causa?: unknown) {
    super(message)
  }
}
const isRedirect = (response: Response) => response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)
const prefix = (import.meta.env.VITE_API_PREFIX ?? (import.meta.env.DEV ? '/backend' : '')).replace(/\/$/, '')
export class Api {
  csrf: Csrf | null = null
  onExpired: () => void = () => {}
  constructor(private base = prefix, private fetcher: typeof fetch = (...args) => fetch(...args)) {}

  async raw(path: string, init: RequestInit = {}) {
    try {
      return await fetchConTimeout(this.fetcher, this.base + path,
        { ...init, credentials: 'include', cache: 'no-store' })
    } catch (causa) {
      const tipo = (causa as { tipo?: ApiErrorKind })?.tipo ?? 'red'
      throw new ApiError(mensajeUsuario({ message: '', status: 0, campos: {}, kind: tipo, csrf: false }),
        0, {}, tipo, false, causa)
    }
  }
  async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const headers = new Headers({ Accept: 'application/json' })
    if (method !== 'GET') {
      if (!this.csrf) await this.refreshCsrf()
      headers.set(this.csrf!.headerName, this.csrf!.token)
      headers.set('Content-Type', 'application/json')
    }
    const response = await this.raw(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    if (response.status === 401) {
      this.csrf = null
      this.onExpired()
      throw new ApiError(mensajeUsuario({ message: '', status: 401, campos: {}, kind: 'http', csrf: false }), 401)
    }
    if (response.status === 403) {
      this.csrf = null
      let contenido: any = null
      if (response.headers.get('content-type')?.includes('json')) {
        try { contenido = await response.json() } catch { /* sin cuerpo útil */ }
      }
      const texto = [contenido?.mensaje, contenido?.message, contenido?.error].filter(Boolean).join(' ')
      const csrf = /csrf|token de seguridad|seguridad vencida/i.test(texto)
      throw new ApiError(mensajeUsuario({ message: '', status: 403, campos: {}, kind: 'http', csrf }),
        403, {}, 'http', csrf)
    }
    const isJson = response.headers.get('content-type')?.includes('json')
    let data: any
    if (isJson) { try { data = await response.json() } catch { throw new ApiError('Respuesta JSON inválida del servidor.', response.status) } }
    if (!response.ok) {
      const fields = data?.campos ?? data?.errores ?? data?.errors
      const campos: Record<string, string> = typeof fields === 'object' && fields
        ? Object.fromEntries(Object.entries(fields).map(([campo, mensaje]) => [campo, String(mensaje)]))
        : {}
      const detail = Object.values(campos).join(' · ')
      throw new ApiError([data?.mensaje ?? data?.message ?? data?.detail ?? `Error del servidor (${response.status})`, detail].filter(Boolean).join(' · '), response.status, campos)
    }
    if (!isJson) throw new ApiError('El servidor no devolvió JSON. Verifica la sesión y la integración del backend; no se confirmó la operación.', response.status)
    return data as T
  }
  async refreshCsrf() {
    const value = await this.request<Csrf>('/api/auth/csrf')
    if (!value.token || !value.headerName || !value.parameterName) throw new ApiError('Contrato CSRF inválido; integración pendiente.')
    this.csrf = value
  }
  async me() {
    const user = await this.request<User>('/api/auth/me')
    if (!user.id || !user.nombre || !user.username || !['ADMIN', 'EMPRENDEDOR'].includes(user.rol)) throw new ApiError('Perfil de sesión inválido; integración pendiente.')
    return user
  }
  async login(username: string, password: string) {
    await this.refreshCsrf()
    const form = new URLSearchParams({ username, password, [this.csrf!.parameterName]: this.csrf!.token })
    const response = await this.raw('/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
    if (!response.ok && !isRedirect(response)) throw new ApiError(`No se pudo iniciar sesión (${response.status}).`, response.status)
    // Manual redirects avoid following Spring's landing URL into a Vite 404.
    // Neither redirect responses (including opaque ones) nor HTML 200 prove authentication.
    const user = await this.me()
    await this.refreshCsrf()
    return user
  }
  async perfil() {
    return this.request<Perfil>('/api/perfil')
  }
  async actualizarPerfil(datos: { nombre: string; telefono: string | null }) {
    return this.request<{ mensaje: string }>('/api/perfil/datos', 'POST', datos)
  }
  async desactivarPerfil() {
    return this.request<{ mensaje: string }>('/api/perfil/estado', 'POST', {})
  }
  async logout() {
    if (!this.csrf) await this.refreshCsrf()
    const response = await this.raw('/logout', { method: 'POST', redirect: 'manual', headers: { [this.csrf!.headerName]: this.csrf!.token } })
    if (!response.ok && !isRedirect(response)) throw new ApiError('No se confirmó el cierre de sesión en el servidor.', response.status)
    // Only me=401 confirms invalidation; the redirect landing page is never fetched.
    try { await this.me() } catch (error) {
      if (error instanceof ApiError && error.status === 401) { this.csrf = null; return }
      throw error
    }
    throw new ApiError('El servidor todavía reconoce la sesión. El cierre remoto no se confirmó.')
  }
}
export const api = new Api()
export const query = (values: Record<string, string | number | boolean | undefined>) => {
  const params = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)) })
  return '?' + params.toString()
}
