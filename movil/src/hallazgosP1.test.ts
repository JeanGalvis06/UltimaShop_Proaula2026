import { describe, expect, it } from 'vitest'
import { preservarEnvio, reindexarFilas } from '../../api/src/main/resources/static/js/formularios.js'
import { mensajeInvitacion } from './invitaciones'
import { cierrePorEscape } from './modalCierre'
import { codigoServicioVisible, servicioPayload, validateServicioForm } from './serviciosForm'

type Atributo = { name: string; value: string }
function elemento(atributos: Record<string, string>, hijos: unknown[] = []) {
  const lista: Atributo[] = Object.entries(atributos).map(([name, value]) => ({ name, value }))
  return {
    attributes: lista,
    getAttribute(nombre: string) { return lista.find(a => a.name === nombre)?.value ?? null },
    setAttribute(nombre: string, valor: string) {
      const encontrado = lista.find(a => a.name === nombre)
      if (encontrado) encontrado.value = valor
      else lista.push({ name: nombre, value: valor })
    },
    querySelectorAll() { return hijos }
  }
}

describe('A01: el escritorio conserva la acción del submit antes de bloquearlo', () => {
  it('copia nombre y valor del botón pulsado a un único campo oculto', () => {
    const creado: any = { attributes: [], setAttribute(n: string, v: string) { this.attributes.push([n, v]) } }
    const agregados: unknown[] = []
    const form = { querySelector: () => null, appendChild: (n: unknown) => agregados.push(n) }
    const doc = { createElement: () => creado }
    const oculto = preservarEnvio(form, { name: 'estado', value: 'PEDIDO' }, doc)
    expect(agregados).toHaveLength(1)
    expect(oculto).toBe(creado)
    expect(creado).toMatchObject({ type: 'hidden', name: 'estado', value: 'PEDIDO' })
  })

  it('actualiza el campo ya preservado en vez de duplicarlo', () => {
    const existente: any = { setAttribute() {} }
    let agregados = 0
    const form = { querySelector: () => existente, appendChild: () => { agregados++ } }
    preservarEnvio(form, { name: 'estado', value: 'BORRADOR' }, { createElement: () => { throw new Error('no crear') } })
    expect(agregados).toBe(0)
    expect(existente).toMatchObject({ name: 'estado', value: 'BORRADOR' })
  })
})

describe('A02: quitar y agregar filas no duplica índices', () => {
  it('renumera name, id, for y aria-describedby de todas las filas visibles', () => {
    const campo0 = elemento({ name: 'lineas[0].cantidad', id: 'lineas0.cantidad' })
    const aviso0 = elemento({ id: 'lineas0.cantidad-error' })
    const campo1 = elemento({ name: 'lineas[2].cantidad', id: 'lineas2.cantidad' })
    const aviso1 = elemento({ id: 'lineas2.cantidad-error' })
    const campo2 = elemento({ name: 'lineas[2].costoUnitario', id: 'lineas2.costoUnitario' })
    const fila0 = elemento({}, [campo0, aviso0])
    const fila1 = elemento({}, [campo1, aviso1])
    const fila2 = elemento({}, [campo2])
    fila0.setAttribute('aria-describedby', 'lineas0.cantidad-error')
    const contenedor = { querySelectorAll: () => [fila0, fila1, fila2] }

    expect(reindexarFilas(contenedor, '.compra-linea', 'lineas')).toBe(3)
    expect(campo0.getAttribute('name')).toBe('lineas[0].cantidad')
    expect(campo1.getAttribute('name')).toBe('lineas[1].cantidad')
    expect(campo2.getAttribute('name')).toBe('lineas[2].costoUnitario')
    expect(campo1.getAttribute('id')).toBe('lineas1.cantidad')
    expect(aviso1.getAttribute('id')).toBe('lineas1.cantidad-error')
    expect(fila0.getAttribute('aria-describedby')).toBe('lineas0.cantidad-error')
  })

  it('también renumera los ítems de venta', () => {
    const campo = elemento({ name: 'items[3].referenciaId', id: 'items3.referenciaId' })
    const fila = elemento({}, [campo])
    reindexarFilas({ querySelectorAll: () => [fila] }, '.venta-item', 'items')
    expect(campo.getAttribute('name')).toBe('items[0].referenciaId')
    expect(campo.getAttribute('id')).toBe('items0.referenciaId')
  })
})

describe('A03: rechazar el descarte conserva la ventana abierta', () => {
  it('no cierra cuando el usuario rechaza confirmar la pérdida de cambios', () => {
    const resultado = cierrePorEscape({ bloqueado: false, ocupado: false, sucio: true, confirmar: () => false })
    expect(resultado).toEqual({ cerrar: false })
  })

  it('cierra cuando no hay cambios o el usuario confirma el descarte', () => {
    expect(cierrePorEscape({ bloqueado: false, ocupado: false, sucio: true, confirmar: () => true })).toEqual({ cerrar: true })
    expect(cierrePorEscape({ bloqueado: false, ocupado: false, sucio: false, confirmar: () => false })).toEqual({ cerrar: true })
  })

  it('bloquea el cierre con aviso mientras la operación está en curso', () => {
    const resultado = cierrePorEscape({ bloqueado: true, ocupado: false, sucio: false, confirmar: () => true })
    expect(resultado.cerrar).toBe(false)
    expect(resultado.aviso).toMatch(/resultado confirmado/)
  })
})

describe('A05: el mensaje respeta enviado=false', () => {
  it('no afirma entrega ni activación cuando el correo falló', () => {
    const mensaje = mensajeInvitacion({ mensaje: 'El correo no pudo enviarse con la configuración actual.', enviado: false })
    expect(mensaje).toMatch(/Cuenta pendiente creada/)
    expect(mensaje).toMatch(/no se pudo enviar el correo/)
    expect(mensaje).toMatch(/Reenviar invitación/)
  })

  it('con enviado=true solo afirma solicitud aceptada', () => {
    const mensaje = mensajeInvitacion({ mensaje: 'Solicitud aceptada.', enviado: true })
    expect(mensaje).toMatch(/solicitud de envío fue aceptada/i)
    expect(mensaje).toMatch(/revisa el buzón/)
  })
})

describe('A06: el servicio no pide un código que el backend ignora', () => {
  it('el payload contiene solo campos aceptados por ServicioRequest', () => {
    const valores = { nombre: 'Diagnóstico', descripcion: 'Revisión', precio: '120000.50' }
    expect(validateServicioForm(valores)).toEqual({})
    expect(servicioPayload(valores)).toEqual({
      nombre: 'Diagnóstico', descripcion: 'Revisión', precio: '120000.50', activo: true
    })
    expect(servicioPayload(valores)).not.toHaveProperty('codigo')
  })

  it('muestra el código derivado del id sin convertirlo en campo editable', () => {
    expect(codigoServicioVisible(7)).toBe('SERV-000007')
    expect(codigoServicioVisible(null)).toMatch(/automáticamente/)
  })

  it('valida name, descripción y precio con el límite de NUMERIC(12,2)', () => {
    expect(validateServicioForm({ nombre: '', descripcion: 'x'.repeat(501), precio: '10000000000' })).toMatchObject({
      nombre: expect.any(String), descripcion: expect.any(String), precio: expect.any(String)
    })
  })
})
