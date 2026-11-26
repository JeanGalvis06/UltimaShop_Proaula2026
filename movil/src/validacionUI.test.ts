import { describe, expect, it } from 'vitest'
import {
  atributosCampo, contador, errorVisible, erroresTrasCorregir, marcarTocado,
  primerInvalido, resumenErrores, estadoInicial
} from './validacionUI'

describe('A07: los errores aparecen después de validar, no en cada pulsación', () => {
  it('oculta el error hasta salir del campo o intentar enviar', () => {
    const estado = estadoInicial()
    const errores = { nombre: 'El nombre es obligatorio.' }
    expect(errorVisible(errores, estado, 'nombre')).toBeUndefined()
    marcarTocado(estado, 'nombre')
    expect(errorVisible(errores, estado, 'nombre')).toBe('El nombre es obligatorio.')
    expect(errorVisible(errores, estadoInicial(), 'nombre')).toBeUndefined()
    estado.enviado = true
    expect(errorVisible(errores, estado, 'nombre')).toBe('El nombre es obligatorio.')
  })

  it('vincula ayuda y error sin añadir aria-invalid prematuramente', () => {
    const errores = { costo: 'El costo es obligatorio.' }
    const estado = estadoInicial()
    expect(atributosCampo('costo', errores, estado, { ayuda: ['costo-ayuda'], obligatorio: true })).toEqual({
      id: 'costo', 'aria-required': true, 'aria-describedby': 'costo-ayuda'
    })
    marcarTocado(estado, 'costo')
    expect(atributosCampo('costo', errores, estado, { ayuda: ['costo-ayuda'], obligatorio: true })).toEqual({
      id: 'costo', 'aria-required': true, 'aria-invalid': true,
      'aria-describedby': 'costo-error costo-ayuda'
    })
  })

  it('corrige los campos tocados al escribir y conserva errores del servidor pendientes', () => {
    const estado = estadoInicial()
    marcarTocado(estado, 'nombre')
    // «costo» está intacto: no se revela su error todavía.
    expect(erroresTrasCorregir({ nombre: 'vacio' }, { nombre: undefined, costo: 'falta' }, estado))
      .toEqual({})
    marcarTocado(estado, 'costo')
    expect(erroresTrasCorregir({ nombre: 'vacio' }, { nombre: undefined, costo: 'falta' }, estado))
      .toEqual({ costo: 'falta' })
    estado.enviado = true
    // «nombre» ya fue corregido; «precio» sigue sin tocarse y conserva su aviso.
    expect(erroresTrasCorregir(
      { nombre: 'Ya existe', precio: 'Muy caro' }, { nombre: undefined, precio: undefined }, estado
    )).toEqual({ precio: 'Muy caro' })
  })

  it('resume los errores en texto y señala el primer campo a enfocar', () => {
    const estado = estadoInicial()
    estado.enviado = true
    const errores = { nombre: 'El nombre es obligatorio.', precio: 'Indica el precio.' }
    expect(resumenErrores(errores, estado, { nombre: 'Nombre', precio: 'Precio' }, ['nombre', 'precio']))
      .toEqual(['Nombre: El nombre es obligatorio.', 'Precio: Indica el precio.'])
    expect(primerInvalido(['codigo', 'nombre', 'precio'], errores)).toBe('nombre')
    expect(contador('abc', 500)).toBe('3/500 caracteres')
  })
})
