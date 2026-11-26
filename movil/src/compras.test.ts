import { describe, expect, it } from 'vitest'
import {
  blankCompraForm, blankCompraLinea, claveLinea, compraPayload, erroresCompraServidor,
  seguimientoDe, subtotalEstimado, validateCompraForm
} from './compras'
import type { Variante } from './types'

const variante = (id: number, seguimiento: 'cantidad' | 'unidad' = 'cantidad'): Variante => ({
  id, productoId: 1, productoCodigo: 'P-1', productoNombre: 'Producto', sku: `SKU-${id}`,
  color: null, version: null, presentacion: 'Individual', precioSugerido: '1000',
  stockMinimo: 1, seguimiento, activo: true, stock: 0, valorInventario: '0', costoPromedio: '0'
})

const valida = () => {
  const form = blankCompraForm()
  form.proveedor = 'Proveedor ficticio'
  form.referencia = 'OC-1'
  form.fecha = '2026-11-24'
  form.costoAdicional = '5000'
  form.lineas = [{ varianteId: 2, cantidad: '3', costoUnitario: '1200.50', seriales: '' }]
  return form
}

describe('formulario de compras (lógica pura)', () => {
  it('acepta una compra válida y marca cada obligatorio junto a su campo', () => {
    expect(validateCompraForm(valida(), [variante(2)], '2026-11-24')).toEqual({})
    const vacio = blankCompraForm()
    vacio.proveedor = ''
    vacio.lineas = [{ ...blankCompraLinea(), costoUnitario: '' }]
    const errores = validateCompraForm(vacio, [variante(2)], '2026-11-24')
    expect(errores.proveedor).toBeTruthy()
    expect(errores[claveLinea(0, 'costoUnitario')]).toBeTruthy()
  })

  it('rechaza fecha futura, cantidades fuera de rango e importes inválidos', () => {
    expect(validateCompraForm(valida(), [variante(2)], '2026-11-20').fecha).toBeTruthy()
    expect(validateCompraForm({ ...valida(), costoAdicional: '-1' }, [variante(2)]).costoAdicional).toBeTruthy()
    const mucha = valida(); mucha.lineas[0].cantidad = '10001'
    expect(validateCompraForm(mucha, [variante(2)])[claveLinea(0, 'cantidad')]).toBeTruthy()
    const cara = valida(); cara.lineas[0].costoUnitario = '0'
    expect(validateCompraForm(cara, [variante(2)])[claveLinea(0, 'costoUnitario')]).toBeTruthy()
  })

  it('exige un serial por unidad solo cuando la variante lleva seguimiento por unidad', () => {
    const form = valida()
    form.lineas[0].cantidad = '2'
    expect(validateCompraForm(form, [variante(2)], '2026-11-24')).toEqual({})
    expect(validateCompraForm(form, [variante(2, 'unidad')], '2026-11-24')[claveLinea(0, 'seriales')]).toBeTruthy()
    form.lineas[0].seriales = 'SER-A\n-\n'
    expect(validateCompraForm(form, [variante(2, 'unidad')], '2026-11-24')).toEqual({})
  })

  it('A10: rechaza seriales largos o repetidos y conserva el índice de la fila', () => {
    const form = valida()
    form.lineas[0].seriales = 'SER-A\nser-a'
    const errores = validateCompraForm(form, [variante(2, 'unidad')], '2026-11-24')
    expect(errores[claveLinea(0, 'seriales')]).toMatch(/repitas/i)
    form.lineas[0].seriales = 'x'.repeat(121)
    expect(validateCompraForm(form, [variante(2)], '2026-11-24')[claveLinea(0, 'seriales')]).toMatch(/120/)
    expect(erroresCompraServidor({ 'lineas[1].seriales': 'Duplicado' })).toEqual({
      'lineas.1.seriales': 'Duplicado'
    })
  })

  it('envía seriales como arreglo y deja el total definitivo al servidor', () => {
    const form = valida()
    form.lineas[0].seriales = 'SER-A\n-\nSER-B'
    const cuerpo = compraPayload(form) as any
    expect(cuerpo.claveSolicitud).toBe(form.claveSolicitud)
    expect(cuerpo.estado).toBe('BORRADOR')
    expect(cuerpo.costoAdicional).toBe('5000')
    expect(cuerpo.lineas[0]).toMatchObject({ varianteId: 2, cantidad: 3, costoUnitario: '1200.50' })
    expect(cuerpo.lineas[0].seriales).toEqual(['SER-A', '-', 'SER-B'])
    expect(cuerpo.total).toBeUndefined()
  })

  it('conserva la clave de solicitud entre reintentos y traduce errores anidados', () => {
    const form = valida()
    expect(compraPayload(form).claveSolicitud).toBe(compraPayload(form).claveSolicitud)
    expect(erroresCompraServidor({ 'lineas[0].cantidad': 'Muy grande', proveedor: 'Requerido' })).toEqual({
      'lineas.0.cantidad': 'Muy grande', proveedor: 'Requerido'
    })
  })

  it('calcula solo un subtotal orientativo que incluye gastos adicionales', () => {
    expect(subtotalEstimado(valida())).toBe(8601.5)
    expect(seguimientoDe([variante(2, 'unidad')], 2)).toBe('unidad')
    expect(seguimientoDe([], 2)).toBeNull()
  })
})
