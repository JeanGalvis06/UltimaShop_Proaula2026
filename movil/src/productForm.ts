import type { Producto } from './types'

/** Valores en texto para que el navegador conserve lo escrito y los errores vayan junto al campo. */
export interface ProductFormValues {
  codigo: string
  nombre: string
  descripcion: string
  categoria: string
  marca: string
  modelo: string
  color: string
  version: string
  presentacion: string
  costo: string
  precio: string
  stockMinimo: string
  stockInicial: string
  motivoStockInicial: string
}

export type ProductFieldErrors = Partial<Record<keyof ProductFormValues, string>>

export interface ProductPayload {
  codigo: string
  nombre: string
  descripcion: string
  categoria: string
  marca: string
  modelo: string
  color: string
  version: string
  presentacion: string
  costo: string
  precio: string
  stockMinimo: number
  stockInicial?: number
  motivoStockInicial?: string
}

const texto = (valor: unknown) => valor == null ? '' : String(valor)
const dinero = /^\d+(?:\.\d{1,2})?$/
const entero = /^\d+$/
/** NUMERIC(12,2) e INTEGER de PostgreSQL, compartidos por Vue, API y web. */
const MAX_IMPORTE = 9999999999.99
const MAX_ENTERO = 2147483647

export function blankProductForm(): ProductFormValues {
  return {
    codigo: '', nombre: '', descripcion: '', categoria: '', marca: '', modelo: '',
    color: '', version: '', presentacion: 'Individual', costo: '', precio: '',
    stockMinimo: '0', stockInicial: '', motivoStockInicial: ''
  }
}

export function productFormFrom(producto: Producto): ProductFormValues {
  return {
    codigo: producto.codigo,
    nombre: producto.nombre,
    descripcion: producto.descripcion ?? '',
    categoria: producto.categoria ?? '',
    marca: producto.marca ?? '',
    modelo: producto.modelo ?? '',
    color: producto.color ?? '',
    version: producto.version ?? '',
    presentacion: producto.presentacion ?? 'Individual',
    costo: texto(producto.costo),
    precio: texto(producto.precio),
    stockMinimo: String(producto.stockMinimo),
    stockInicial: '',
    motivoStockInicial: ''
  }
}

function errorTexto(valor: string, etiqueta: string, maximo: number, obligatorio: boolean): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return obligatorio ? `${etiqueta} es obligatorio.` : undefined
  if (limpio.length > maximo) return `${etiqueta} no puede superar ${maximo} caracteres.`
  return undefined
}

function errorDinero(valor: string, etiqueta: string): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return `${etiqueta} es obligatorio.`
  if (!dinero.test(limpio)) return `${etiqueta} debe ser un número positivo con máximo dos decimales.`
  if (Number(limpio) > MAX_IMPORTE) return `${etiqueta} no puede superar 9999999999.99.`
  return undefined
}

function errorEntero(valor: string, etiqueta: string, minimo = 0): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return `${etiqueta} es obligatorio.`
  if (!entero.test(limpio)) return `${etiqueta} debe ser un número entero.`
  if (Number(limpio) < minimo) return `${etiqueta} no puede ser menor que ${minimo}.`
  if (Number(limpio) > MAX_ENTERO) return `${etiqueta} no puede superar 2147483647.`
  if (!Number.isSafeInteger(Number(limpio))) return `${etiqueta} es demasiado grande.`
  return undefined
}

/** Solo diferencia de precios: no incluye gastos operativos, impuestos ni descuentos. */
export function gananciaEstimada(costo: string, precio: string): number | null {
  const c = costo.trim()
  const p = precio.trim()
  if (!dinero.test(c) || !dinero.test(p)) return null
  return Math.round((Number(p) - Number(c)) * 100) / 100
}

/** Devuelve un error por campo; sirve tanto al alta como a la edición. */
export function validateProductForm(values: ProductFormValues, editando: boolean): ProductFieldErrors {
  const errores: ProductFieldErrors = {}
  const asignar = (campo: keyof ProductFormValues, mensaje?: string) => { if (mensaje) errores[campo] = mensaje }

  asignar('codigo', errorTexto(values.codigo, 'La referencia', 40, true))
  asignar('nombre', errorTexto(values.nombre, 'El nombre', 120, true))
  asignar('descripcion', errorTexto(values.descripcion, 'La descripción', 500, false))
  asignar('categoria', errorTexto(values.categoria, 'La categoría', 120, false))
  asignar('marca', errorTexto(values.marca, 'La marca', 120, false))
  asignar('modelo', errorTexto(values.modelo, 'El modelo', 120, false))
  asignar('color', errorTexto(values.color, 'El color', 120, false))
  asignar('version', errorTexto(values.version, 'La versión', 120, false))
  asignar('presentacion', errorTexto(values.presentacion, 'La presentación', 120, false))
  asignar('costo', errorDinero(values.costo, 'El costo'))
  asignar('precio', errorDinero(values.precio, 'El precio'))
  asignar('stockMinimo', errorEntero(values.stockMinimo, 'El stock mínimo'))

  if (!editando && values.stockInicial.trim()) {
    asignar('stockInicial', errorEntero(values.stockInicial, 'La cantidad inicial'))
    if (!errores.stockInicial && Number(values.stockInicial) > 0) {
      asignar('motivoStockInicial', errorTexto(values.motivoStockInicial, 'El motivo', 300, true))
    }
  }
  return errores
}

/** El precio nunca se calcula aquí: se envía tal cual y el servidor lo valida y devuelve. */
export function productPayload(values: ProductFormValues, editando: boolean): ProductPayload {
  const comun = {
    codigo: values.codigo.trim(),
    nombre: values.nombre.trim(),
    descripcion: values.descripcion.trim(),
    categoria: values.categoria.trim(),
    marca: values.marca.trim(),
    modelo: values.modelo.trim(),
    color: values.color.trim(),
    version: values.version.trim(),
    presentacion: values.presentacion.trim() || 'Individual',
    costo: values.costo.trim(),
    precio: values.precio.trim(),
    stockMinimo: Number(values.stockMinimo)
  }
  if (editando || !values.stockInicial.trim()) return comun
  return {
    ...comun,
    stockInicial: Number(values.stockInicial),
    motivoStockInicial: values.motivoStockInicial.trim()
  }
}

/** Traduce los nombres de campo de la respuesta de validación del servidor. */
export function erroresDelServidor(campos: Record<string, string>): ProductFieldErrors {
  const resultado: ProductFieldErrors = {}
  Object.entries(campos).forEach(([campo, mensaje]) => {
    if (campo in blankProductForm()) resultado[campo as keyof ProductFormValues] = String(mensaje)
  })
  return resultado
}
