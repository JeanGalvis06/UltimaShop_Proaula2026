/** Decisión pura sobre el cierre de una ventana modal (A03). */
export interface OpcionesCierre {
  bloqueado: boolean
  ocupado: boolean
  sucio: boolean
  confirmar: (mensaje: string) => boolean
}

export interface ResultadoCierre {
  cerrar: boolean
  aviso?: string
}

export function cierrePorEscape(opciones: OpcionesCierre): ResultadoCierre {
  if (opciones.bloqueado) {
    return { cerrar: false, aviso: 'La operación enviada todavía no tiene resultado confirmado. Revisa el historial o espera la respuesta antes de cerrar; descartar la clave podría facilitar un duplicado.' }
  }
  if (opciones.ocupado) {
    return { cerrar: false, aviso: 'La operación todavía está en curso. Espera la respuesta antes de cerrar.' }
  }
  if (opciones.sucio && !opciones.confirmar('Hay cambios sin guardar. ¿Descartarlos y cerrar la ventana?')) {
    return { cerrar: false }
  }
  return { cerrar: true }
}
