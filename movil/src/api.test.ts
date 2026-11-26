import { describe, expect, it, vi } from 'vitest'
import { Api, ApiError } from './api'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const csrf = { token: 'before', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }
const profile = { id: 7, username: 'emprendedor', nombre: 'Emprendedor de prueba', rol: 'EMPRENDEDOR' }
function redirectResponse(kind: 'opaque' | '302') {
  if (kind === '302') return new Response(null, { status: 302, headers: { Location: '/' } })
  const response = new Response(null)
  Object.defineProperties(response, { type: { value: 'opaqueredirect' }, status: { value: 0 }, ok: { value: false } })
  return response
}
describe('session cookie and CSRF contracts (mocked HTTP, not backend integration)', () => {
  it.each(['opaque', '302'] as const)('confirms login via me after %s redirect, without fetching landing HTML', async kind => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json(csrf)).mockResolvedValueOnce(redirectResponse(kind)).mockResolvedValueOnce(json(profile)).mockResolvedValueOnce(json({ ...csrf, token: 'new' }))
    const client = new Api('/backend', fetcher)
    await expect(client.login('operador', 'unit-test-only')).resolves.toEqual(profile)
    expect(fetcher.mock.calls[1][1]?.redirect).toBe('manual')
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual(['/backend/api/auth/csrf', '/backend/login', '/backend/api/auth/me', '/backend/api/auth/csrf'])
    expect(client.csrf?.token).toBe('new')
  })
  it.each(['opaque', '302'] as const)('does not authenticate failed login just because it returns %s redirect', async kind => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json(csrf)).mockResolvedValueOnce(redirectResponse(kind)).mockResolvedValueOnce(json({}, 401))
    const client = new Api('', fetcher)
    await expect(client.login('bad', 'unit-test-only')).rejects.toMatchObject({ status: 401 })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
  it.each(['opaque', '302'] as const)('confirms logout via me=401 after %s redirect', async kind => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(redirectResponse(kind)).mockResolvedValueOnce(json({}, 401))
    const client = new Api('', fetcher); client.csrf = csrf
    await expect(client.logout()).resolves.toBeUndefined()
    expect(fetcher.mock.calls[0][1]?.redirect).toBe('manual')
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual(['/logout', '/api/auth/me'])
  })
  it('follows login with authoritative me and refreshes rotated CSRF before mutation', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(csrf))
      .mockResolvedValueOnce(new Response('<html>redirect landing</html>', { headers: { 'content-type': 'text/html' } }))
      .mockResolvedValueOnce(json(profile))
      .mockResolvedValueOnce(json({ ...csrf, token: 'rotated' }))
      .mockResolvedValueOnce(json({ id: 2 }, 201))
    const client = new Api('/backend', fetcher)
    expect(await client.login('operador', 'unit-test-only')).toEqual(profile)
    await client.request('/api/ventas', 'POST', { items: [] })
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual(['/backend/api/auth/csrf', '/backend/login', '/backend/api/auth/me', '/backend/api/auth/csrf', '/backend/api/ventas'])
    const login = fetcher.mock.calls[1][1]!
    expect(login.body).toBeInstanceOf(URLSearchParams)
    expect((login.body as URLSearchParams).get('_csrf')).toBe('before')
    expect(new Headers(fetcher.mock.calls[4][1]!.headers).get('X-CSRF-TOKEN')).toBe('rotated')
    for (const [, init] of fetcher.mock.calls) { expect(init?.credentials).toBe('include'); expect(init?.cache).toBe('no-store') }
  })
  it('does not authenticate based on successful HTML login response', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json(csrf)).mockResolvedValueOnce(new Response('<html>login error</html>')).mockResolvedValueOnce(json({ mensaje: 'No autorizado' }, 401))
    const client = new Api('', fetcher)
    await expect(client.login('bad', 'unit-test-only')).rejects.toMatchObject({ status: 401 })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
  it('rejects HTML 200 from API instead of claiming success', async () => {
    const client = new Api('', vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>Vite fallback</html>', { headers: { 'content-type': 'text/html' } })))
    await expect(client.me()).rejects.toThrow('no devolvió JSON')
  })
  it('rejects malformed JSON and profiles', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('{', { headers: { 'content-type': 'application/json' } })).mockResolvedValueOnce(json({ id: 1, rol: 'ROOT' }))
    const client = new Api('', fetcher)
    await expect(client.me()).rejects.toThrow('JSON inválida')
    await expect(client.me()).rejects.toThrow('Perfil de sesión inválido')
  })
  it('reports actual campos errors without interpreting them as successful saves', async () => {
    const client = new Api('', vi.fn<typeof fetch>().mockResolvedValue(json({ mensaje: 'Validación', campos: { nombre: 'El nombre es obligatorio' } }, 400)))
    client.csrf = csrf
    await expect(client.request('/api/productos', 'POST', {})).rejects.toThrow('El nombre es obligatorio')
  })
  it('keeps validation fields so the form can show errors next to each input', async () => {
    const client = new Api('', vi.fn<typeof fetch>().mockResolvedValue(json({ mensaje: 'Validación', campos: { codigo: 'Ya existe', categoria: 'Muy larga' } }, 400)))
    client.csrf = csrf
    await expect(client.request('/api/productos', 'POST', {})).rejects.toMatchObject({ campos: { codigo: 'Ya existe', categoria: 'Muy larga' } })
  })
  it('403 invalidates token without resubmitting or retrying credentials', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json({}, 403))
    const client = new Api('', fetcher); client.csrf = csrf
    await expect(client.request('/api/ventas', 'POST', {})).rejects.toMatchObject({ status: 403 })
    expect(client.csrf).toBeNull(); expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('clears expired session through callback and reports network uncertainty', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json({}, 401)).mockRejectedValueOnce(new TypeError('offline'))
    const client = new Api('', fetcher); client.onExpired = vi.fn()
    await expect(client.me()).rejects.toMatchObject({ status: 401 })
    expect(client.onExpired).toHaveBeenCalledOnce()
    await expect(client.me()).rejects.toThrow('resultado de una operación enviada puede ser incierto')
  })
  it('confirms logout by checking me, with csrf header', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('<html>logout landing</html>')).mockResolvedValueOnce(json({}, 401))
    const client = new Api('', fetcher); client.csrf = csrf
    await expect(client.logout()).resolves.toBeUndefined()
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get(csrf.headerName)).toBe(csrf.token)
    expect(fetcher.mock.calls[1][0]).toBe('/api/auth/me')
  })
  it('does not claim remote logout on network error or still authenticated session', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(new Response('')).mockResolvedValueOnce(json(profile))
    const client = new Api('', fetcher); client.csrf = csrf
    await expect(client.logout()).rejects.toBeInstanceOf(ApiError)
    await expect(client.logout()).rejects.toThrow('todavía reconoce la sesión')
  })
  it('loads and updates the profile through the JSON contract without exposing the password', async () => {
    const datos = { id: 7, nombre: 'Jean', username: 'jean', correo: 'jean@example.test', telefono: '3160508337', rol: 'EMPRENDEDOR', esAdmin: false, esEmprendedor: true, activo: true }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(datos))
      .mockResolvedValueOnce(json({ mensaje: 'Datos del perfil actualizados correctamente.' }))
    const client = new Api('', fetcher); client.csrf = csrf
    await expect(client.perfil()).resolves.toEqual(datos)
    await expect(client.actualizarPerfil({ nombre: 'Jean', telefono: '3160508337' })).resolves.toMatchObject({ mensaje: 'Datos del perfil actualizados correctamente.' })
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual(['/api/perfil', '/api/perfil/datos'])
    expect(fetcher.mock.calls[1][1]?.body).toBe(JSON.stringify({ nombre: 'Jean', telefono: '3160508337' }))
  })
  it('does not allow an admin to deactivate its own account in the mobile contract', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ mensaje: 'Los administradores no pueden desactivar su propia cuenta.' }, 400))
    const client = new Api('', fetcher); client.csrf = csrf
    await expect(client.desactivarPerfil()).rejects.toThrow('administradores no pueden desactivar')
  })
})
