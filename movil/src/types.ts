export type Money = number | string
export interface User { id: number; username: string; nombre: string; rol: 'ADMIN' | 'EMPRENDEDOR' }
export interface UsuarioResumen { id: number; nombre: string; username: string; correo: string | null; rol: 'ADMIN' | 'EMPRENDEDOR'; activo: boolean; correoVerificado: boolean }
export interface Perfil { id: number; nombre: string; username: string; correo: string | null; telefono: string | null; rol: 'ADMIN' | 'EMPRENDEDOR'; esAdmin: boolean; esEmprendedor: boolean; activo: boolean }
export interface Csrf { token: string; headerName: string; parameterName: string }
export interface Servicio { id: number; codigo: string; nombre: string; descripcion: string | null; precio: Money; activo: boolean; periodicidad?: string }
export interface Producto extends Servicio {
  costo: Money
  stockMinimo: number
  stockActual: number
  createdAt: string
  updatedAt: string
  categoria?: string | null
  marca?: string | null
  modelo?: string | null
  color?: string | null
  version?: string | null
  presentacion?: string | null
}
export interface CatalogForm { codigo: string; nombre: string; descripcion: string; precio: Money; costo: Money; stockMinimo: number; activo: boolean }
export interface Movimiento { id: number; productoId: number; codigoProducto: string; nombreProducto: string; tipo: 'ENTRADA' | 'SALIDA' | 'AJUSTE'; cantidadAnterior: number; cambio: number; cantidadResultante: number; fecha: string; fechaLocal: string; motivo: string; usuarioNombre: string; ventaId: number | null; varianteId?: number | null; compraId?: number | null; costo?: Money; clase?: string | null }
export interface PaginaMovimientos { content: Movimiento[]; page: number; size: number; totalElements: number; totalPages: number }
export interface VentaItem { tipo: 'PRODUCTO' | 'SERVICIO'; referenciaId: number; cantidad: number; varianteId?: number | null; precioUnitario?: Money; unidadIds?: number[] }
export interface VentaDetalle extends VentaItem { id: number; nombre: string; codigo: string; precioUnitario: Money; subtotal: Money; varianteId?: number | null; costoUnitario?: Money; costoSubtotal?: Money }
export interface Venta {
  id: number; claveIdempotencia: string; fechaUtc: string; fecha: string; estado: string;
  total: Money; totalProductos: Money; totalServicios: Money; moneda: string; usuarioNombre: string;
  items: VentaDetalle[]; cliente?: string | null; referencia?: string | null;
  descuento?: Money; costoTotal?: Money; ganancia?: Money; costoRegistrado?: boolean;
  anuladaEn?: string | null; anuladaPor?: string | null; motivoAnulacion?: string | null
}
export interface Dashboard { zonaHoraria: string; ventasHoy: number; ingresosHoy: Money; ingresosProductos: Money; ingresosServicios: Money; productosStockBajo: Producto[]; ultimosMovimientos: Movimiento[]; ventasRecientes: Venta[] }

/** Catálogo con variantes: el stock vive en lotes; el producto conserva su caché para compatibilidad. */
export type Seguimiento = 'cantidad' | 'unidad'
export interface Variante {
  id: number; productoId: number; productoCodigo: string; productoNombre: string; sku: string;
  color: string | null; version: string | null; presentacion: string | null;
  precioSugerido: Money; stockMinimo: number; seguimiento: Seguimiento; activo: boolean;
  stock: number; valorInventario: Money; costoPromedio: Money
}
export interface Lote {
  id: number; cantidad: number; restante: number; costoUnitario: Money; costoTotal: Money;
  costoRestante: Money; origen: string; fecha: string; compraId: number | null
}
export interface Unidad { id: number; codigo: string; serial: string | null; estado: string }
export interface VarianteDetalle { variante: Variante; lotes: Lote[]; unidades: Unidad[]; destinos: string[] }
export interface CompraLinea {
  id: number; varianteId: number; sku: string; productoNombre: string; cantidad: number;
  costoUnitario: Money; seriales: number; subtotal: Money; serialesGuardados?: string[]
}
export interface Compra {
  id: number; claveSolicitud: string; proveedor: string; referencia: string | null; fecha: string;
  estado: string; costoAdicional: Money; total: Money; confirmadaEn: string | null; lineas: CompraLinea[]
}
export interface Resumen {
  valorInventario: Money; unidadesDisponibles: number; productosReponer: number;
  comprasPendientes: number; comprasRecibidas: number
}
export const cop = (value: Money) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(Number(value))
