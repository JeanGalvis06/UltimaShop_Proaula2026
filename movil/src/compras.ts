import { nuevoUuid } from './ids'
import type { Seguimiento, Variante } from './types'

export type EstadoInicialCompra = 'BORRADOR' | 'PEDIDO' | 'CANCELADO'

export interface CompraLineaForm {
  varianteId: number
  cantidad: string
  costoUnitario: string
  seriales: string
}

export interface CompraFormValues {
  claveSolicitud: string
  proveedor: string
  referencia: string
  fecha: string
  estado: EstadoInicialCompra
  costoAdicional: string
  lineas: CompraLineaForm[]
}

/** Claves planas para poder mostrar cada error junto a su control, incluidas las líneas. */
export type CompraFieldErrors = Record<string, string>

const dinero = /^\d+(?:\.\d{1,2})?$/
const entero = /^\d+$/
const MAX_IMPORTE = 9999999999.99
const MAX_ENTERO = 2147483647
const MAX_CANTIDAD = 10000

export function hoy(): string {
  const ahora = new Date()
  const mes = String(ahora.getMonth() + 1).padStart(2, '0')
  const dia = String(ahora.getDate()).padStart(2, '0')
  return `${ahora.getFullYear()}-${mes}-${dia}`
}

export function blankCompraForm(): CompraFormValues {
  return {
    claveSolicitud: nuevoUuid(),
    proveedor: '', referencia: '', fecha: hoy(), estado: 'BORRADOR',
    costoAdicional: '0', lineas: [blankCompraLinea()]
  }
}

export function blankCompraLinea(): CompraLineaForm {
  return { varianteId: 0, cantidad: '1', costoUnitario: '', seriales: '' }
}

function errorTexto(valor: string, etiqueta: string, maximo: number, obligatorio: boolean): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return obligatorio ? `${etiqueta} es obligatorio.` : undefined
  if (limpio.length > maximo) return `${etiqueta} no puede superar ${maximo} caracteres.`
  return undefined
}

function errorDinero(valor: string, etiqueta: string, minimo = 0): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return `${etiqueta} es obligatorio.`
  if (!dinero.test(limpio)) return `${etiqueta} debe ser un número positivo con máximo dos decimales.`
  if (Number(limpio) < minimo) return `${etiqueta} debe ser al menos ${minimo}.`
  if (Number(limpio) > MAX_IMPORTE) return `${etiqueta} no puede superar 9999999999.99.`
  return undefined
}

function errorEntero(valor: string, etiqueta: string, min: number, max: number): string | undefined {
  const limpio = valor.trim()
  if (!limpio) return `${etiqueta} es obligatoria.`
  if (!entero.test(limpio)) return `${etiqueta} debe ser un número entero.`
  const numero = Number(limpio)
  if (numero < min || numero > max) return `${etiqueta} debe estar entre ${min} y ${max}.`
  if (!Number.isSafeInteger(numero)) return `${etiqueta} es demasiado grande.`
  return undefined
}

export const claveLinea = (indice: number, campo: keyof CompraLineaForm) => `lineas.${indice}.${campo}`

/** Validación local con los mismos límites de la API; no calcula totales definitivos. */
export function validateCompraForm(
  values: CompraFormValues,
  variantes: Variante[],
  fechaActual = hoy()
): CompraFieldErrors {
  const errores: CompraFieldErrors = {}
  const asignar = (campo: string, mensaje?: string) => { if (mensaje) errores[campo] = mensaje }
  asignar('proveedor', errorTexto(values.proveedor, 'El proveedor', 120, true))
  asignar('referencia', errorTexto(values.referencia, 'La referencia', 120, false))
  asignar('fecha', !values.fecha.trim()
    ? 'La fecha es obligatoria.'
    : values.fecha > fechaActual ? 'La fecha de la compra no puede ser futura.' : undefined)
  asignar('costoAdicional', errorDinero(values.costoAdicional, 'Los costos adicionales'))
  if (!values.lineas.length) {
    errores.lineas = 'Agregue al menos una línea a la compra.'
  }
  values.lineas.forEach((linea, indice) => {
    asignar(claveLinea(indice, 'varianteId'),
      !Number.isSafeInteger(linea.varianteId) || linea.varianteId <= 0
        ? 'Seleccione una variante.' : undefined)
    asignar(claveLinea(indice, 'cantidad'), errorEntero(linea.cantidad, 'La cantidad', 1, MAX_CANTIDAD))
    asignar(claveLinea(indice, 'costoUnitario'), errorDinero(linea.costoUnitario, 'El costo unitario', 0.01))
    const valores = seriales(linea)
    const largo = valores.some(s => s.length > 120)
    const vistos = new Set<string>()
    const repetido = valores.some(s => {
      if (s === '-') return false
      const clave = s.toLocaleLowerCase()
      if (vistos.has(clave)) return true
      vistos.add(clave)
      return false
    })
    const variante = variantes.find(v => v.id === linea.varianteId)
    let avisoSerial: string | undefined
    if (largo) avisoSerial = 'Cada serial debe tener máximo 120 caracteres.'
    else if (repetido) avisoSerial = 'No repitas seriales dentro de la misma línea.'
    else if (variante?.seguimiento === 'unidad' && valores.length !== Number(linea.cantidad)) {
      avisoSerial = 'Escriba un serial o guion por cada unidad.'
    }
    asignar(claveLinea(indice, 'seriales'), avisoSerial)
  })
  return errores
}

function seriales(linea: CompraLineaForm): string[] {
  return linea.seriales.split('\n').map(s => s.trim()).filter(Boolean)
}

/** El total y el prorrateo los calcula el servidor; aquí solo se construye el contrato JSON. */
export function compraPayload(values: CompraFormValues): Record<string, unknown> {
  return {
    claveSolicitud: values.claveSolicitud,
    proveedor: values.proveedor.trim(),
    referencia: values.referencia.trim(),
    fecha: values.fecha,
    estado: values.estado,
    costoAdicional: values.costoAdicional.trim(),
    lineas: values.lineas.map(linea => ({
      varianteId: linea.varianteId,
      cantidad: Number(linea.cantidad),
      costoUnitario: linea.costoUnitario.trim(),
      seriales: seriales(linea)
    }))
  }
}

/** Acepta tanto claves planas del formulario como rutas anidadas devueltas por Bean Validation. */
export function erroresCompraServidor(campos: Record<string, string>): CompraFieldErrors {
  const errores: CompraFieldErrors = {}
  Object.entries(campos).forEach(([campo, mensaje]) => {
    const normalizado = campo.replace(/\[(\d+)\]/g, '.$1')
    errores[normalizado] = String(mensaje)
  })
  return errores
}

/** Subtotal orientativo para la revisión; el servidor guarda el definitivo con prorrateo. */
export function subtotalEstimado(values: CompraFormValues): number {
  const lineas = values.lineas.reduce((suma, linea) => {
    const cantidad = Number(linea.cantidad)
    const costo = Number(linea.costoUnitario)
    return Number.isFinite(cantidad) && Number.isFinite(costo) ? suma + cantidad * costo : suma
  }, 0)
  const adicional = Number(values.costoAdicional)
  return Math.round((lineas + (Number.isFinite(adicional) ? adicional : 0)) * 100) / 100
}

export function seguimientoDe(variantes: Variante[], id: number): Seguimiento | null {
  return variantes.find(v => v.id === id)?.seguimiento ?? null
}
