import { describe, expect, it } from 'vitest'
import { enlacesPara, rutaPermitida } from './navegacionRoles'

describe('navegación por rol', () => {
  it('muestra solo Usuarios al administrador', () => {
    expect(enlacesPara('ADMIN').map(([ruta]) => ruta)).toEqual(['usuarios'])
  })

  it('mantiene los seis módulos operativos para el emprendedor', () => {
    expect(enlacesPara('EMPRENDEDOR').map(([ruta]) => ruta)).toEqual([
      'inicio', 'ventas', 'inventario', 'servicios', 'compras', 'historial'
    ])
  })

  it('bloquea las rutas operativas al administrador', () => {
    expect(rutaPermitida('/inicio', 'ADMIN')).toBe(false)
    expect(rutaPermitida('/movimientos', 'ADMIN')).toBe(false)
    expect(rutaPermitida('/usuarios', 'ADMIN')).toBe(true)
    expect(rutaPermitida('/perfil', 'ADMIN')).toBe(true)
  })

  it('no restringe al emprendedor', () => {
    expect(rutaPermitida('/historial', 'EMPRENDEDOR')).toBe(true)
  })
})
