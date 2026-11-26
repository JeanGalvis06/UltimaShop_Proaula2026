import { describe, expect, it } from 'vitest'
import { mensajeCancelarCompra, requiereConfirmacionEstado } from './confirmaciones'

describe('A11: cancelar compra con confirmación informada', () => {
  it('solo confirma la cancelación, no las transiciones reversibles', () => {
    expect(requiereConfirmacionEstado('PEDIDO', 'BORRADOR')).toBe(false)
    expect(requiereConfirmacionEstado('BORRADOR', 'PEDIDO')).toBe(false)
    expect(requiereConfirmacionEstado('PEDIDO', 'CANCELADO')).toBe(true)
  })

  it('muestra número, identificación y efecto antes de cancelar', () => {
    const mensaje = mensajeCancelarCompra({
      id: 7, referencia: 'OC-42', proveedor: 'Distribuidora ficticia', estado: 'PEDIDO'
    })
    expect(mensaje).toMatch(/#7/)
    expect(mensaje).toMatch(/OC-42/)
    expect(mensaje).toMatch(/no podrá recibirse/)
    expect(mensaje).toMatch(/no se crearán lotes/)
  })

  it('admite compras sin referencia', () => {
    expect(mensajeCancelarCompra({ id: 3, referencia: null, proveedor: 'Proveedor A', estado: 'BORRADOR' }))
      .toMatch(/sin referencia/)
  })
})
