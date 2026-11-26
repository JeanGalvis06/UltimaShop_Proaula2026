/** Contrato de /api/usuarios/invitar: el resultado HTTP no prueba entrega de correo. */
export interface InvitacionResponse {
  mensaje?: string
  enviado?: boolean
}

/**
 * A05: distingue cuenta creada de correo aceptado. Nunca afirma entrega ni
 * activación, y no propone crear otra cuenta cuando el envío falló.
 */
export function mensajeInvitacion(respuesta: InvitacionResponse): string {
  const detalle = respuesta?.mensaje?.trim()
  if (respuesta?.enviado === true) {
    return detalle
      ? `${detalle} La solicitud de envío fue aceptada; revisa el buzón para completar la activación.`
      : 'Solicitud de envío aceptada; revisa el buzón para completar la activación.'
  }
  if (respuesta?.enviado === false) {
    return `Cuenta pendiente creada; no se pudo enviar el correo. ${detalle ?? ''} Usa «Reenviar invitación» en la tarjeta cuando el envío esté disponible; no crees otra cuenta.`.replace(/\s+/g, ' ').trim()
  }
  return 'Cuenta pendiente creada. El servidor no informó si el correo pudo enviarse; revisa el buzón antes de afirmar la entrega.'
}
