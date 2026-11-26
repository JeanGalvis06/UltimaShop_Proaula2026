import { describe, expect, it, vi } from 'vitest'
import { fetchConTimeout, mensajeUsuario, type ErrorParaUsuario } from './red'

const base: ErrorParaUsuario = { message: 'detalle interno', status: 0, campos: {}, kind: 'http', csrf: false }

describe('A12: mensajes al usuario y timeout', () => {
  it('distingue red, timeout, sesión, permiso, CSRF, 404 y 500 sin stacktraces', () => {
    const texto = (cambios: Partial<ErrorParaUsuario>) => mensajeUsuario({ ...base, ...cambios })
    expect(texto({ kind: 'red' })).toMatch(/conexión.*incierto/s)
    expect(texto({ kind: 'timeout' })).toMatch(/tardó demasiado.*revisa el historial/s)
    expect(texto({ status: 401 })).toMatch(/sesión terminó/)
    expect(texto({ status: 403, csrf: false })).toMatch(/rol no permite/)
    expect(texto({ status: 403, csrf: true })).toMatch(/Renueva la seguridad/)
    expect(texto({ status: 404 })).toMatch(/no existe/)
    expect(texto({ status: 500 })).toMatch(/No se confirmó el resultado/)
    expect(texto({ status: 500 })).not.toMatch(/Exception|\bat \b|detalle interno/)
  })

  it('aborta la solicitud en curso y no la reenvía al agotarse el tiempo', async () => {
    vi.useFakeTimers()
    try {
      const fetcher = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_res, rechazar) => {
        init?.signal?.addEventListener('abort', () => rechazar(new Error('abortado')))
      }))
      const promesa = fetchConTimeout(fetcher, '/api/ventas', { method: 'POST' }, 1000)
      // Adjuntar el manejador antes de disparar el temporizador evita que Node
      // considere el rechazo como no gestionado.
      const comprobacion = expect(promesa).rejects.toMatchObject({ tipo: 'timeout' })
      await vi.advanceTimersByTimeAsync(1000)
      await comprobacion
      expect(fetcher).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })
})
