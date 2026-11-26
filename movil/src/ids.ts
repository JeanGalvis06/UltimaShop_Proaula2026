/**
 * Claves de idempotencia (A13). crypto.randomUUID requiere contexto seguro;
 * en una IP LAN por HTTP no existe, pero getRandomValues sí. Nunca Math.random.
 */
export interface CryptoLike {
  randomUUID?: () => string
  getRandomValues?: <T extends ArrayBufferView>(array: T) => T
}

export function nuevoUuid(cryptoImpl: CryptoLike | undefined = (globalThis as { crypto?: CryptoLike }).crypto): string {
  if (cryptoImpl?.randomUUID) return cryptoImpl.randomUUID()
  if (!cryptoImpl?.getRandomValues) {
    throw new Error('Este navegador no puede generar identificadores seguros. Usa HTTPS o abre la demostración en localhost.')
  }
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(16))
  const octetos = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  octetos[6] = (octetos[6] & 0x0f) | 0x40 // versión 4
  octetos[8] = (octetos[8] & 0x3f) | 0x80 // variante RFC 4122
  const hexadecimal = Array.from(octetos, b => b.toString(16).padStart(2, '0')).join('')
  return `${hexadecimal.slice(0, 8)}-${hexadecimal.slice(8, 12)}-${hexadecimal.slice(12, 16)}-${hexadecimal.slice(16, 20)}-${hexadecimal.slice(20)}`
}
