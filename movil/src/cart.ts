import type { Api } from './api'
import { nuevoUuid } from './ids'
import type { Money, Venta, VentaItem } from './types'

const dinero = /^\d+(?:\.\d{1,2})?$/

interface ExtrasEnviados { cliente: string; referencia: string; descuento: string }

/** A draft stays immutable after its first send until success, or explicit new-cart abandonment. */
export class SaleDraft {
  claveIdempotencia = nuevoUuid()
  items: VentaItem[] = []
  cliente = ''
  referencia = ''
  descuento = ''
  sent = false
  pending = false
  confirmed = false
  private submittedItems: VentaItem[] | null = null
  private submittedExtras: ExtrasEnviados | null = null

  async submit(api: Pick<Api, 'request'>): Promise<Venta> {
    if (this.pending || this.confirmed) throw new Error('La venta está en curso o ya fue confirmada.')
    if (!this.items.length || this.items.some(i => !Number.isSafeInteger(i.cantidad) || i.cantidad <= 0)) {
      throw new Error('Agrega artículos con cantidades enteras positivas.')
    }
    for (const item of this.items) {
      if (item.precioUnitario != null && item.precioUnitario !== '' && !dinero.test(String(item.precioUnitario).trim())) {
        throw new Error('El precio cobrado debe ser un número positivo con máximo dos decimales.')
      }
    }
    const descuento = this.descuento.trim()
    if (descuento && !dinero.test(descuento)) {
      throw new Error('El descuento debe ser un número positivo con máximo dos decimales.')
    }
    this.submittedItems ??= this.items.map(i => ({ ...i, unidadIds: i.unidadIds ? [...i.unidadIds] : undefined }))
    this.submittedExtras ??= { cliente: this.cliente, referencia: this.referencia, descuento }
    this.sent = true
    this.pending = true
    try {
      const extras = this.submittedExtras
      const cuerpo: Record<string, unknown> = {
        claveIdempotencia: this.claveIdempotencia,
        items: this.submittedItems.map(item => {
          const enviado: Record<string, unknown> = {
            tipo: item.tipo, referenciaId: item.referenciaId, cantidad: item.cantidad
          }
          if (item.varianteId != null) enviado.varianteId = item.varianteId
          if (item.precioUnitario != null && item.precioUnitario !== '') enviado.precioUnitario = String(item.precioUnitario).trim()
          if (item.unidadIds?.length) enviado.unidadIds = [...item.unidadIds]
          return enviado
        })
      }
      if (extras.cliente.trim()) cuerpo.cliente = extras.cliente.trim()
      if (extras.referencia.trim()) cuerpo.referencia = extras.referencia.trim()
      if (extras.descuento) cuerpo.descuento = extras.descuento
      const result = await api.request<Venta>('/api/ventas', 'POST', cuerpo)
      if (!result.id || result.claveIdempotencia !== this.claveIdempotencia || !Array.isArray(result.items)) {
        throw new Error('Respuesta de venta no válida; conserva el carrito y reintenta con la misma clave.')
      }
      this.confirmed = true
      return result
    } finally { this.pending = false }
  }
}

/** Estimación local para revisión; el servidor calcula totales, COGS y ganancia definitivos. */
export function estimarVenta(items: VentaItem[], precios: Record<string, Money | undefined>, descuento: string): number {
  const bruto = items.reduce((total, item) => {
    const precio = precios[claveItem(item)] ?? item.precioUnitario ?? 0
    const numero = Number(precio)
    return total + (Number.isFinite(numero) ? numero * item.cantidad : 0)
  }, 0)
  const desc = Number(descuento)
  return Math.round((bruto - (Number.isFinite(desc) ? desc : 0)) * 100) / 100
}

export const claveItem = (item: VentaItem) => `${item.tipo}:${item.referenciaId}:${item.varianteId ?? 'auto'}`
