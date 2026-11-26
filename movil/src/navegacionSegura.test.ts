import { describe, expect, it } from 'vitest'
import { debePreguntar, mensajeCambiosSinGuardar } from './navegacionSegura'

describe('A11: salida con cambios sin guardar', () => {
  it('pregunta solo cuando hay cambios y aún no se autorizó la salida', () => {
    expect(debePreguntar(false, false)).toBe(false)
    expect(debePreguntar(true, false)).toBe(true)
    expect(debePreguntar(true, true)).toBe(false)
  })

  it('nombra el formulario y advierte de la pérdida', () => {
    const mensaje = mensajeCambiosSinGuardar('la compra #7')
    expect(mensaje).toMatch(/compra #7/)
    expect(mensaje).toMatch(/se perderán/)
  })
})
