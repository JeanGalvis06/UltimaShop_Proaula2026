// Recorre las cinco secciones en Edge headless con API simulada por CDP.
// Sirve para revisar layout a 390x844 y escritorio. NO es una prueba de sesión real
// ni de datos de PostgreSQL: las respuestas /api/* se inventan aquí.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const URL_BASE = (process.argv[2] || 'http://localhost:5174/movil/').replace(/#.*$/, '')
const SALIDA = process.argv[3] || join(tmpdir(), 'opencode', 'secciones-movil')
const PUERTO_CDP = 9224
const SECCIONES = (process.argv[4] || 'inicio,inventario,ventas,servicios,historial').split(',').map(s => s.trim()).filter(Boolean)

await mkdir(SALIDA, { recursive: true })
const perfil = await mkdtemp(join(tmpdir(), 'ultima-edge-secciones-'))
const navegador = spawn(EDGE, [
  `--remote-debugging-port=${PUERTO_CDP}`, `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--window-size=1440,900', URL_BASE
], { stdio: 'ignore' })
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))

const producto = (id, codigo, nombre, stockActual, stockMinimo) => ({
  id, codigo, nombre, descripcion: 'Kit individual con micrófono y batería',
  categoria: 'Intercomunicadores', marca: 'Ejeas', modelo: 'V6 Pro', color: 'Negro',
  version: 'Bluetooth 5.1', presentacion: 'Caja individual',
  costo: '300000', precio: '500000', stockMinimo, stockActual, activo: true,
  createdAt: '2026-11-24T10:00:00Z', updatedAt: '2026-11-24T10:00:00Z'
})
const productos = [
  producto(1, 'INT-V6-NEG-1', 'Intercomunicador V6 Pro', 8, 2),
  producto(2, 'INT-V6-AZ-2', 'Intercomunicador V6 Azul', 1, 2)
]
const servicios = [
  { id: 9, codigo: 'SERV-001', nombre: 'Instalación de casco', descripcion: 'Colocación y prueba', precio: '35000', activo: true }
]
const movimiento = {
  id: 1, productoId: 1, codigoProducto: 'INT-V6-NEG-1', nombreProducto: 'Intercomunicador V6 Pro',
  tipo: 'ENTRADA', cantidadAnterior: 3, cambio: 5, cantidadResultante: 8,
  fecha: '2026-11-24T10:00:00Z', fechaLocal: '24/11/2026 10:00', motivo: 'Compra a proveedor',
  usuarioNombre: 'QA Visual', ventaId: null
}
function respuestaMock(ruta) {
  if (ruta === '/api/auth/me') return { id: 1, username: 'qa_visual', nombre: 'QA Visual', rol: 'ADMIN' }
  if (ruta === '/api/auth/csrf') return { token: 'mock', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }
  if (ruta === '/api/dashboard') return {
    zonaHoraria: 'America/Bogota', ventasHoy: 2, ingresosHoy: '8500',
    ingresosProductos: '5000', ingresosServicios: '3500',
    productosStockBajo: [productos[1]], ultimosMovimientos: [movimiento],
    ventasRecientes: [{ id: 5, fecha: '24/11/2026', usuarioNombre: 'QA Visual', total: '8500' }]
  }
  if (ruta.startsWith('/api/productos')) return productos
  if (ruta.startsWith('/api/servicios')) return servicios
  if (ruta.startsWith('/api/ventas')) return []
  if (ruta.startsWith('/api/movimientos')) return { content: [movimiento], page: 0, size: 10, totalElements: 1, totalPages: 1 }
  return {}
}

async function objetivoCdp() {
  for (let intento = 0; intento < 80; intento++) {
    try {
      const respuesta = await fetch(`http://127.0.0.1:${PUERTO_CDP}/json`)
      if (respuesta.ok) {
        const pagina = (await respuesta.json()).find(item => item.type === 'page')
        if (pagina) return pagina.webSocketDebuggerUrl
      }
    } catch { /* arranca */ }
    await esperar(250)
  }
  throw new Error('No se pudo conectar con Edge/CDP')
}

try {
  const socket = new WebSocket(await objetivoCdp())
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let id = 1
  const pendientes = new Map()
  const eventos = {}
  socket.onmessage = evento => {
    const mensaje = JSON.parse(evento.data)
    if (mensaje.method && eventos[mensaje.method]) eventos[mensaje.method](mensaje.params)
    if (!mensaje.id || !pendientes.has(mensaje.id)) return
    const { resolve, reject } = pendientes.get(mensaje.id)
    pendientes.delete(mensaje.id)
    if (mensaje.error) reject(new Error(mensaje.error.message))
    else resolve(mensaje.result)
  }
  const enviar = (method, params = {}) => new Promise((resolve, reject) => {
    const actual = id++
    pendientes.set(actual, { resolve, reject })
    socket.send(JSON.stringify({ id: actual, method, params }))
  })
  const evaluar = async expresion => {
    const r = await enviar('Runtime.evaluate', { expression: expresion, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text)
    return r.result.value
  }

  await enviar('Page.enable')
  await enviar('Runtime.enable')
  await enviar('Fetch.enable', { patterns: [{ urlPattern: '*/api/*', requestStage: 'Request' }] })
  eventos['Fetch.requestPaused'] = async ({ requestId, request }) => {
    let ruta = ''
    try { ruta = new URL(request.url).pathname } catch { ruta = '' }
    await enviar('Fetch.fulfillRequest', {
      requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(respuestaMock(ruta))).toString('base64')
    })
  }

  const resultados = []
  for (const vista of [
    { nombre: '390x844', width: 390, height: 844, mobile: true },
    { nombre: '1440x900', width: 1440, height: 900, mobile: false }
  ]) {
    await enviar('Emulation.setDeviceMetricsOverride', {
      width: vista.width, height: vista.height, deviceScaleFactor: 1, mobile: vista.mobile
    })
    for (const seccion of SECCIONES) {
      await enviar('Page.navigate', { url: `${URL_BASE}#/${seccion}` })
      for (let intento = 0; intento < 40; intento++) {
        if (await evaluar('document.readyState') === 'complete') break
        await esperar(200)
      }
      await esperar(900)
      const medicion = await evaluar(`(() => {
        const d = document.documentElement
        const nav = [...document.querySelectorAll('.bottom-nav a')]
        const desbordes = [...document.querySelectorAll('body *')].filter(el => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.right > d.clientWidth + 1
        }).slice(0, 10).map(el => ({ clase: String(el.className || '').slice(0, 60),
          texto: (el.textContent || '').trim().slice(0, 45), derecha: Math.round(el.getBoundingClientRect().right) }))
        return {
          scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, desbordes,
          nav: nav.map(a => ({ texto: a.textContent.trim(), ancho: Math.round(a.getBoundingClientRect().width),
            visible: a.getBoundingClientRect().width > 0 && a.getBoundingClientRect().right <= d.clientWidth + 1 })),
          titulo: document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : null
        }
      })()`)
      const captura = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      const archivo = join(SALIDA, `${seccion.replace(/[^a-z0-9-]/gi, '-')}-${vista.nombre}.png`)
      await writeFile(archivo, Buffer.from(captura.data, 'base64'))
      resultados.push({ vista: vista.nombre, seccion, archivo, titulo: medicion.titulo,
        scrollWidth: medicion.scrollWidth, clientWidth: medicion.clientWidth,
        desbordes: medicion.desbordes, nav: medicion.nav })
    }
  }
  console.log(JSON.stringify({ url: URL_BASE, tipo: 'API simulada por CDP, sin sesión real', resultados }, null, 2))
  socket.close()
} finally {
  navegador.kill()
}
