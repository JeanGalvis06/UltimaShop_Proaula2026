import { describe, expect, it } from 'vitest'
import { blankProductForm, erroresDelServidor, gananciaEstimada, productFormFrom, productPayload, validateProductForm } from './productForm'
import type { Producto } from './types'

const valido = () => ({
  ...blankProductForm(),
  codigo: 'INT-V6-NEG-1',
  nombre: 'Intercomunicador V6 Pro',
  descripcion: 'Kit para casco',
  categoria: 'Intercomunicadores',
  marca: 'Ejeas',
  modelo: 'V6 Pro',
  color: 'Negro',
  version: 'Bluetooth 5.1',
  presentacion: 'Caja individual',
  costo: '300000',
  precio: '500000',
  stockMinimo: '2'
})

const productoAnterior = (): Producto => ({
  id: 3, codigo: 'CAFE-01', nombre: 'Café molido', descripcion: null, precio: '20000',
  costo: '12000', stockMinimo: 1, stockActual: 7, activo: true,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z'
})

describe('formulario dedicado de producto (lógica pura, sin navigator)', () => {
  it('marca cada obligatorio junto a su campo', () => {
    const errores = validateProductForm(blankProductForm(), false)
    expect(errores.codigo).toBeTruthy()
    expect(errores.nombre).toBeTruthy()
    expect(errores.costo).toBeTruthy()
    expect(errores.precio).toBeTruthy()
    expect(validateProductForm({ ...blankProductForm(), stockMinimo: '' }, false).stockMinimo).toBeTruthy()
    expect(errores.stockMinimo).toBeUndefined() // el valor inicial 0 ya es válido
    expect(errores.categoria).toBeUndefined()
  })

  it('acepta un formulario completo y rechaza importes y cantidades inválidos', () => {
    expect(validateProductForm(valido(), false)).toEqual({})
    expect(validateProductForm({ ...valido(), costo: '-1' }, false).costo).toBeTruthy()
    expect(validateProductForm({ ...valido(), precio: '12.345' }, false).precio).toBeTruthy()
    expect(validateProductForm({ ...valido(), stockMinimo: '1.5' }, false).stockMinimo).toBeTruthy()
    expect(validateProductForm({ ...valido(), categoria: 'x'.repeat(121) }, false).categoria).toBeTruthy()
  })

  it('exige motivo solo cuando hay existencias iniciales positivas', () => {
    expect(validateProductForm({ ...valido(), stockInicial: '0' }, false)).toEqual({})
    expect(validateProductForm({ ...valido(), stockInicial: '5', motivoStockInicial: '   ' }, false).motivoStockInicial).toBeTruthy()
    expect(validateProductForm({ ...valido(), stockInicial: '5', motivoStockInicial: 'Contado inicial' }, false)).toEqual({})
    expect(validateProductForm({ ...valido(), stockInicial: '-2' }, false).stockInicial).toBeTruthy()
    expect(validateProductForm({ ...valido(), stockInicial: '2.5' }, false).stockInicial).toBeTruthy()
  })

  it('envía detalles y existencias iniciales solo al crear', () => {
    const valores = { ...valido(), stockInicial: '5', motivoStockInicial: 'Contado inicial' }
    const alta = productPayload(valores, false) as unknown as Record<string, unknown>
    expect(alta).toMatchObject({
      codigo: 'INT-V6-NEG-1', categoria: 'Intercomunicadores', marca: 'Ejeas',
      presentacion: 'Caja individual', precio: '500000', stockInicial: 5,
      motivoStockInicial: 'Contado inicial'
    })
    const edicion = productPayload(valores, true) as unknown as Record<string, unknown>
    expect(edicion).not.toHaveProperty('stockInicial')
    expect(edicion).not.toHaveProperty('motivoStockInicial')
  })

  it('omite existencias cuando el campo se deja vacío', () => {
    const alta = productPayload(valido(), false) as unknown as Record<string, unknown>
    expect(alta).not.toHaveProperty('stockInicial')
    expect(alta.presentacion).toBe('Caja individual')
  })

  it('carga productos anteriores sin perder campos nuevos', () => {
    const valores = productFormFrom(productoAnterior())
    expect(valores).toMatchObject({ codigo: 'CAFE-01', descripcion: '', presentacion: 'Individual', costo: '12000', stockMinimo: '1' })
    expect(validateProductForm(valores, true)).toEqual({})
  })

  it('ubica los errores devueltos por la API junto al campo correspondiente', () => {
    expect(erroresDelServidor({ codigo: 'Ya existe', categoria: 'Muy larga' })).toEqual({ codigo: 'Ya existe', categoria: 'Muy larga' })
    expect(erroresDelServidor({ total: 'No es un campo del formulario' })).toEqual({})
  })

  it('usa los mismos límites numéricos que NUMERIC(12,2) e INTEGER', () => {
    expect(validateProductForm({ ...valido(), precio: '10000000000' }, false).precio).toBeTruthy()
    expect(validateProductForm({ ...valido(), stockMinimo: '2147483648' }, false).stockMinimo).toBeTruthy()
    expect(validateProductForm({ ...valido(), stockInicial: '2147483648' }, false).stockInicial).toBeTruthy()
    expect(validateProductForm({ ...valido(), precio: '9999999999.99', stockMinimo: '2147483647' }, false)).toEqual({})
  })

  it('normaliza una presentación vacía a Individual al enviar', () => {
    expect(productPayload({ ...valido(), presentacion: '   ' }, false).presentacion).toBe('Individual')
    expect(productPayload({ ...valido(), presentacion: '   ' }, true).presentacion).toBe('Individual')
  })

  it('calcula la ganancia estimada como precio menos costo', () => {
    expect(gananciaEstimada('300000', '500000')).toBe(200000)
    expect(gananciaEstimada('500000', '300000')).toBe(-200000)
    expect(gananciaEstimada('', '500000')).toBeNull()
  })
})
