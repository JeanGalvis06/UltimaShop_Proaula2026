import { describe, expect, it } from 'vitest'
import { nuevoUuid, type CryptoLike } from './ids'

describe('A13: UUID seguro en HTTP por IP', () => {
  it('usa randomUUID cuando el navegador lo ofrece', () => {
    const crypto = { randomUUID: () => 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' } as CryptoLike
    expect(nuevoUuid(crypto)).toBe('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')
  })

  it('usa getRandomValues con versión 4 y variante RFC 4122, sin Math.random', () => {
    const crypto: CryptoLike = {
      getRandomValues: <T extends ArrayBufferView>(array: T) => {
        const octetos = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
        octetos.forEach((_, i) => { octetos[i] = (i * 17) & 0xff })
        return array
      }
    }
    const uuid = nuevoUuid(crypto)
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(nuevoUuid(crypto)).toBe(uuid)
  })

  it('explica el bloqueo en lugar de generar un identificador predecible', () => {
    expect(() => nuevoUuid({})).toThrow(/HTTPS|localhost/)
  })
})
