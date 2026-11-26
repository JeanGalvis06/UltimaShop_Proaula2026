/** Estado de validación compartido por los formularios móviles (A07). */

export interface EstadoValidacion {
  tocados: Record<string, boolean>
  enviado: boolean
}

export type ErroresCampo = Record<string, string | undefined>

export function estadoInicial(): EstadoValidacion {
  return { tocados: {}, enviado: false }
}

export function marcarTocado(estado: EstadoValidacion, campo: string) {
  estado.tocados[campo] = true
}

/** Un error solo se muestra después de salir del campo o de intentar enviar. */
export function errorVisible(errores: ErroresCampo, estado: EstadoValidacion, campo: string): string | undefined {
  return estado.enviado || estado.tocados[campo] ? errores[campo] : undefined
}

export interface OpcionesCampo {
  ayuda?: string[]
  obligatorio?: boolean
}

/** Atributos ARIA coherentes: id único, required y descripción de ayuda/error. */
export function atributosCampo(
  campo: string,
  errores: ErroresCampo,
  estado: EstadoValidacion,
  opciones: OpcionesCampo = {}
): Record<string, string | boolean> {
  const visible = !!errorVisible(errores, estado, campo)
  const descritos = [...(visible ? [`${campo}-error`] : []), ...(opciones.ayuda ?? [])]
  return {
    id: campo,
    ...(opciones.obligatorio ? { 'aria-required': true } : {}),
    ...(visible ? { 'aria-invalid': true } : {}),
    ...(descritos.length ? { 'aria-describedby': descritos.join(' ') } : {})
  }
}

/** Recalcula al corregir sin borrar mensajes del servidor en campos aún no tocados. */
export function erroresTrasCorregir(
  anteriores: ErroresCampo,
  nuevos: ErroresCampo,
  estado: EstadoValidacion
): ErroresCampo {
  if (!estado.enviado) {
    const resultado: ErroresCampo = { ...anteriores }
    Object.keys(estado.tocados).forEach(campo => {
      if (nuevos[campo]) resultado[campo] = nuevos[campo]
      else delete resultado[campo]
    })
    return resultado
  }
  const resultado: ErroresCampo = { ...nuevos }
  Object.entries(anteriores).forEach(([campo, mensaje]) => {
    if (mensaje && !resultado[campo] && !estado.tocados[campo]) resultado[campo] = mensaje
  })
  return resultado
}

/** Resumen en texto para el envío inválido; no sustituye el aviso junto a cada campo. */
export function resumenErrores(
  errores: ErroresCampo,
  estado: EstadoValidacion,
  etiquetas: Record<string, string>,
  orden: string[]
): string[] {
  return orden
    .filter(campo => !!errorVisible(errores, estado, campo))
    .map(campo => `${etiquetas[campo] ?? campo}: ${errores[campo]}`)
}

export function primerInvalido(orden: string[], errores: ErroresCampo): string | undefined {
  return orden.find(campo => !!errores[campo])
}

export function contador(valor: string, maximo: number): string {
  return `${valor.length}/${maximo} caracteres`
}
