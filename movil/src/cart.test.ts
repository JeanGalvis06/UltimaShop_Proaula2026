import { describe, expect, it, vi } from 'vitest'
import { SaleDraft, claveItem, estimarVenta } from './cart'
import type { Venta } from './types'

const validDraft = () => { const d = new SaleDraft(); d.items = [{ tipo: 'PRODUCTO', referenciaId: 4, cantidad: 2 }, { tipo: 'SERVICIO', referenciaId: 9, cantidad: 1 }]; return d }
const response = (d: SaleDraft) => ({ id: 12, claveIdempotencia: d.claveIdempotencia, items: [], total: '45000' }) as unknown as Venta
describe('sale idempotency (mocked transport)', () => {
  it('retains identical UUID and items after ambiguous network failure; sends no client prices', async () => {
    const draft = validDraft(), key = draft.claveIdempotencia
    const request = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(response(draft))
    await expect(draft.submit({ request })).rejects.toThrow('network')
    expect(draft.sent).toBe(true); expect(draft.pending).toBe(false)
    draft.items[0].cantidad = 99 // defensive payload snapshot, even if UI validation is bypassed
    await draft.submit({ request })
    expect(request.mock.calls[0]).toEqual(request.mock.calls[1])
    expect(request.mock.calls[1][2]).toEqual({ claveIdempotencia: key, items: [{ tipo: 'PRODUCTO', referenciaId: 4, cantidad: 2 }, { tipo: 'SERVICIO', referenciaId: 9, cantidad: 1 }] })
    expect(draft.confirmed).toBe(true)
    await expect(draft.submit({ request })).rejects.toThrow('ya fue confirmada')
    expect(request).toHaveBeenCalledTimes(2)
  })
  it('blocks concurrent submits while slow server responds', async () => {
    const draft = validDraft()
    let release!: (v: Venta) => void
    const request = vi.fn(() => new Promise<Venta>(resolve => { release = resolve }))
    const waiting = draft.submit({ request: request as any })
    await expect(draft.submit({ request: request as any })).rejects.toThrow('en curso')
    expect(request).toHaveBeenCalledOnce(); release(response(draft)); await waiting
  })
  it.each([0, -1, 1.5, NaN, Infinity])('rejects invalid quantity %s without sending', async quantity => {
    const draft = validDraft(); draft.items[0].cantidad = quantity
    const request = vi.fn()
    await expect(draft.submit({ request })).rejects.toThrow('enteras positivas')
    expect(request).not.toHaveBeenCalled()
  })
  it('does not show success for invalid sale confirmation and preserves UUID', async () => {
    const draft = validDraft(); const key = draft.claveIdempotencia
    const request = vi.fn().mockResolvedValue({ id: 1, claveIdempotencia: 'other', items: [] })
    await expect(draft.submit({ request })).rejects.toThrow('no válida')
    expect(draft.confirmed).toBe(false); expect(draft.claveIdempotencia).toBe(key)
  })
  it('empty cart is never sent and explicit new carts get different UUIDs', async () => {
    const draft = new SaleDraft(), request = vi.fn()
    await expect(draft.submit({ request })).rejects.toThrow('Agrega artículos')
    expect(request).not.toHaveBeenCalled()
    expect(new SaleDraft().claveIdempotencia).not.toBe(draft.claveIdempotencia)
  })
  it('sends variant, real charged price, client and discount, and keeps them on retries', async () => {
    const draft = validDraft()
    draft.items[0] = { tipo: 'PRODUCTO', referenciaId: 4, cantidad: 2, varianteId: 11, precioUnitario: '45000' }
    draft.cliente = 'Cliente ficticio'; draft.referencia = 'OC-1'; draft.descuento = '5000'
    const request = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(response(draft))
    await expect(draft.submit({ request })).rejects.toThrow('network')
    draft.items[0].precioUnitario = '1'; draft.cliente = 'Otro'; draft.descuento = '0'
    await draft.submit({ request })
    expect(request.mock.calls[0][2]).toEqual(request.mock.calls[1][2])
    const cuerpo = request.mock.calls[1][2]
    expect(cuerpo).toMatchObject({ cliente: 'Cliente ficticio', referencia: 'OC-1', descuento: '5000' })
    expect(cuerpo.items[0]).toMatchObject({ tipo: 'PRODUCTO', referenciaId: 4, cantidad: 2, varianteId: 11, precioUnitario: '45000' })
    expect(cuerpo.items[1]).toMatchObject({ tipo: 'SERVICIO', referenciaId: 9, cantidad: 1 })
  })
  it.each(['-1', '1.234', 'abc'])('rejects invalid discount %s without sending', async descuento => {
    const draft = validDraft(); draft.descuento = descuento
    const request = vi.fn()
    await expect(draft.submit({ request })).rejects.toThrow('El descuento')
    expect(request).not.toHaveBeenCalled()
  })
  it('estimates a review total from charged prices and discount without claiming it is final', () => {
    const draft = validDraft(); draft.items[0].precioUnitario = '45000'
    const precios = { [claveItem(draft.items[1])]: '30000' }
    expect(estimarVenta(draft.items, precios, '5000')).toBe(115000)
  })
})
