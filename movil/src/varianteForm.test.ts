import { describe, expect, it } from 'vitest'
import {
  blankVarianteForm, erroresVarianteServidor, validateVarianteForm,
  varianteFormFrom, variantePayload
} from './varianteForm'
import type { Variante } from './types'

const valida = () => ({
  ...blankVarianteForm(),
  sku: 'INT-V6-NEG-1', color: 'Negro', version: 'Bluetooth 5.1',
  presentacion: 'Caja individual', precioSugerido: '500000', stockMinimo: '2'
})

const varianteAnterior = (): Variante => ({
  id: 4, productoId: 3, productoCodigo: 'INT-V6', productoNombre: 'Intercomunicador',
  sku: 'INT-V6-NEG-1', color: 'Negro', version: null, presentacion: null,
  precioSugerido: '500000', stockMinimo: 2, seguimiento: 'cantidad', activo: true,
  stock: 7, valorInventario: '84000000', costoPromedio: '120000'
})

describe('formulario de variante (lógica pura)', () => {
  it('marca los obligatorios junto a su campo', () => {
    const errores = validateVarianteForm(blankVarianteForm())
    expect(errores.sku).toBeTruthy()
    expect(errores.precioSugerido).toBeTruthy()
    expect(errores.stockMinimo).toBeUndefined() // el valor inicial 0 ya es válido
    expect(errores.color).toBeUndefined()
  })

  it('acepta una variante completa y rechaza importes y cantidades inválidos', () => {
    expect(validateVarianteForm(valida())).toEqual({})
    expect(validateVarianteForm({ ...valida(), precioSugerido: '-1' }).precioSugerido).toBeTruthy()
    expect(validateVarianteForm({ ...valida(), precioSugerido: '12.345' }).precioSugerido).toBeTruthy()
    expect(validateVarianteForm({ ...valida(), stockMinimo: '1.5' }).stockMinimo).toBeTruthy()
    expect(validateVarianteForm({ ...valida(), sku: 'x'.repeat(61) }).sku).toBeTruthy()
  })

  it('usa los mismos límites numéricos que NUMERIC(12,2) e INTEGER', () => {
    expect(validateVarianteForm({ ...valida(), precioSugerido: '10000000000' }).precioSugerido).toBeTruthy()
    expect(validateVarianteForm({ ...valida(), stockMinimo: '2147483648' }).stockMinimo).toBeTruthy()
    expect(validateVarianteForm({ ...valida(), precioSugerido: '9999999999.99', stockMinimo: '2147483647' })).toEqual({})
  })

  it('normaliza presentación vacía a Individual y conserva el seguimiento elegido', () => {
    expect(variantePayload({ ...valida(), presentacion: '   ' })).toMatchObject({
      presentacion: 'Individual', seguimiento: 'cantidad', stockMinimo: 2
    })
    expect(variantePayload({ ...valida(), seguimiento: 'unidad' }).seguimiento).toBe('unidad')
  })

  it('carga una variante anterior sin perder sus campos', () => {
    const valores = varianteFormFrom(varianteAnterior())
    expect(valores).toMatchObject({
      sku: 'INT-V6-NEG-1', color: 'Negro', version: '', presentacion: 'Individual',
      precioSugerido: '500000', stockMinimo: '2', seguimiento: 'cantidad'
    })
    expect(validateVarianteForm(valores)).toEqual({})
  })

  it('ubica los errores devueltos por la API junto al campo correspondiente', () => {
    expect(erroresVarianteServidor({ sku: 'Ya existe', stockMinimo: 'Muy grande' })).toEqual({
      sku: 'Ya existe', stockMinimo: 'Muy grande'
    })
    expect(erroresVarianteServidor({ total: 'No es un campo de la variante' })).toEqual({})
  })
})
