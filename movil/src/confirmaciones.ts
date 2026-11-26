/** A11: confirmación solo para cambios con efecto irreversible o no trivial. */

export interface ReferenciaCompra {
  id: number
  referencia: string | null
  proveedor: string
  estado: string
}

/** Borrador ↔ Pedido es reversible y no merece una ventana adicional. */
export function requiereConfirmacionEstado(estadoActual: string, estadoNuevo: string): boolean {
  return estadoNuevo === 'CANCELADO' && estadoActual !== 'CANCELADO'
}

export function mensajeCancelarCompra(compra: ReferenciaCompra): string {
  const identificacion = compra.referencia?.trim()
    ? `«${compra.referencia.trim()}» de ${compra.proveedor}`
    : `${compra.proveedor} (sin referencia)`
  return `¿Cancelar la compra #${compra.id} ${identificacion}? ` +
    'La compra quedará cancelada y no podrá recibirse; no se crearán lotes ni se cambiarán existencias.'
}
