import type { Seguimiento, Variante } from './types'

/** Texto en el formulario para conservar lo escrito cuando falla la validación. */
export interface VarianteFormValues {
  sku: string
  color: string
  version: string
  presentacion: string
  precioSugerido: string
  stockMinimo: string
  seguimiento: Seguimiento
}

export type VarianteFieldErrors = Partial<Record<keyof VarianteFormValues, string>>

export interface VariantePayload {
  sku: string
  color: string
  version: string
  presentacion: string
  precioSugerido: string
  stockMinimo: number
  seguimiento: Seguimiento
}

const dinero = /^\d+(?:\.\d{1,2})?$/
const entero = /^\d+$/
const MAX_IMPORTE = 9999999999.99
const MAX_ENTERO = 2147483647

export function blankVarianteForm(): VarianteFormValues {
  return {
    sku: '', color: '', version: '', presentacion: 'Individual',
    precioSugerido: '', stockMinimo: '0', seguimiento: 'cantidad'
  }
}

export function varianteFormFrom(variante: Variante): VarianteFormValues {
  return {
    sku: variante.sku,
    color: variante.color ?? '',
    version: variante.version ?? '',
    presentacion: variante.presentacion ?? 'Individual',
    precioSugerido: String(variante.precioSugerido),
    stockMinimo: String(variante.stockMinimo),
    seguimiento: variante.seguimiento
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

function errorEntero(valor: string, etiqueta: string): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return `${etiqueta} es obligatorio.`
  if (!entero.test(limpio)) return `${etiqueta} debe ser un número entero.`
  if (Number(limpio) > MAX_ENTERO) return `${etiqueta} no puede superar 2147483647.`
  if (!Number.isSafeInteger(Number(limpio))) return `${etiqueta} es demasiado grande.`
  return undefined
}

/** Un error por campo, con los mismos límites que valida la API. */
export function validateVarianteForm(values: VarianteFormValues): VarianteFieldErrors {
  const errores: VarianteFieldErrors = {}
  const asignar = (campo: keyof VarianteFormValues, mensaje?: string) => { if (mensaje) errores[campo] = mensaje }
  asignar('sku', errorTexto(values.sku, 'El SKU', 60, true))
  asignar('color', errorTexto(values.color, 'El color', 120, false))
  asignar('version', errorTexto(values.version, 'La versión', 120, false))
  asignar('presentacion', errorTexto(values.presentacion, 'La presentación', 120, false))
  asignar('precioSugerido', errorDinero(values.precioSugerido, 'El precio sugerido'))
  asignar('stockMinimo', errorEntero(values.stockMinimo, 'El mínimo'))
  if (values.seguimiento !== 'cantidad' && values.seguimiento !== 'unidad') {
    errores.seguimiento = 'El seguimiento debe ser cantidad o unidad.'
  }
  return errores
}

/** El precio sugerido se envía tal cual: el servidor calcula y valida los importes finales. */
export function variantePayload(values: VarianteFormValues): VariantePayload {
  return {
    sku: values.sku.trim(),
    color: values.color.trim(),
    version: values.version.trim(),
    presentacion: values.presentacion.trim() || 'Individual',
    precioSugerido: values.precioSugerido.trim(),
    stockMinimo: Number(values.stockMinimo),
    seguimiento: values.seguimiento
  }
}

/** Coloca los errores de la API junto al campo que corresponda, sin perder los valores escritos. */
export function erroresVarianteServidor(campos: Record<string, string>): VarianteFieldErrors {
  const resultado: VarianteFieldErrors = {}
  Object.entries(campos).forEach(([campo, mensaje]) => {
    if (campo in blankVarianteForm()) resultado[campo as keyof VarianteFormValues] = String(mensaje)
  })
  return resultado
}
