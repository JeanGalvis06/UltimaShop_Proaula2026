/**
 * A06: el código de servicio lo deriva el servidor desde el id (SERV-%06d).
 * La interfaz solo envía los campos que ServicioRequest acepta.
 */
export interface ServicioFormValues {
  nombre: string
  descripcion: string
  precio: string
}

export type ServicioFieldErrors = Partial<Record<keyof ServicioFormValues, string>>

const precioValido = /^\d+(?:\.\d{1,2})?$/
/** Mismo límite que la columna servicios.precio NUMERIC(12,2). */
const MAX_PRECIO = 9999999999.99

export function blankServicioForm(): ServicioFormValues {
  return { nombre: '', descripcion: '', precio: '' }
}

export function validateServicioForm(valores: ServicioFormValues): ServicioFieldErrors {
  const errores: ServicioFieldErrors = {}
  const nombre = valores.nombre.trim()
  if (!nombre) errores.nombre = 'Indica el nombre del servicio.'
  else if (nombre.length > 120) errores.nombre = 'El nombre no puede superar 120 caracteres.'
  const descripcion = valores.descripcion.trim()
  if (descripcion.length > 500) errores.descripcion = 'La descripción no puede superar 500 caracteres.'
  const precio = valores.precio.trim()
  if (!precio) errores.precio = 'Indica el precio en COP.'
  else if (!precioValido.test(precio)) errores.precio = 'Usa un número positivo con máximo dos decimales.'
  else if (Number(precio) > MAX_PRECIO) errores.precio = 'El precio no puede superar 9999999999.99.'
  return errores
}

export function servicioPayload(valores: ServicioFormValues, activo = true) {
  return {
    nombre: valores.nombre.trim(),
    descripcion: valores.descripcion.trim(),
    precio: valores.precio.trim(),
    activo
  }
}

/** Etiqueta informativa; el valor definitivo lo devuelve el backend tras guardar. */
export function codigoServicioVisible(id: number | null): string {
  return id ? `SERV-${String(id).padStart(6, '0')}` : 'Se asignará automáticamente (SERV-######)'
}
