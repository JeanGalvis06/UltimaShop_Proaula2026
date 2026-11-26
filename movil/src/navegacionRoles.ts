/** Módulos visibles según el rol. ADMIN solo gestiona usuarios. */
export type EnlaceNavegacion = readonly [ruta: string, icono: string, etiqueta: string]

const enlacesOperativos: readonly EnlaceNavegacion[] = [
  ['inicio', '⌂', 'Dashboard'],
  ['ventas', '+', 'Ventas'],
  ['inventario', '▤', 'Inventario'],
  ['servicios', '◇', 'Servicios'],
  ['compras', '▣', 'Pedidos'],
  ['historial', '⇄', 'Movimientos']
]

const enlacesAdministrador: readonly EnlaceNavegacion[] = [
  ['usuarios', '☰', 'Usuarios']
]

export function enlacesPara(rol: string | undefined): readonly EnlaceNavegacion[] {
  return rol === 'ADMIN' ? enlacesAdministrador : enlacesOperativos
}

export function rutaPermitida(ruta: string, rol: string | undefined): boolean {
  if (rol !== 'ADMIN') return true
  return ruta === '/usuarios' || ruta === '/perfil'
}
