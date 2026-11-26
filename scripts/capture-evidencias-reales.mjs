// Capturas de escritorio y móvil con sesión ADMIN real contra la API local.
// Las credenciales se leen de local-dev/.env.demo y nunca se escriben en la salida.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = 'http://localhost:8090'
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const SALIDA = join(process.cwd(), 'docs', 'evidencias')
const PUERTO_CDP = 9226
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))

function leerCredenciales() {
  const valores = {}
  for (const linea of readFileSync(join(process.cwd(), 'local-dev', '.env.demo'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([^#=]+)=(.*)$/.exec(linea)
    if (m) valores[m[1].trim()] = m[2].trim()
  }
  return valores
}

function guardarCookies(respuesta, destino) {
  for (const crudo of respuesta.headers.getSetCookie?.() || []) {
    const pareja = crudo.split(';')[0]
    const indice = pareja.indexOf('=')
    if (indice > 0) destino.set(pareja.slice(0, indice), pareja.slice(indice + 1))
  }
}

async function iniciarSesion() {
  const credenciales = leerCredenciales()
  const cookies = new Map()
  const respuestaCsrf = await fetch(`${BASE}/api/auth/csrf`)
  guardarCookies(respuestaCsrf, cookies)
  const csrf = await respuestaCsrf.json()
  const cuerpo = new URLSearchParams()
  cuerpo.set('username', credenciales.APP_ADMIN_USERNAME || '')
  cuerpo.set('password', credenciales.APP_ADMIN_PASSWORD || '')
  cuerpo.set(csrf.parameterName, csrf.token)
  const cabeceras = {}
  if (cookies.size) cabeceras.Cookie = Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; ')
  const respuestaLogin = await fetch(`${BASE}/login`, {
    method: 'POST', headers: cabeceras, body: cuerpo, redirect: 'manual'
  })
  guardarCookies(respuestaLogin, cookies)
  if (!cookies.has('JSESSIONID')) throw new Error('El login no devolvió sesión')
  return cookies
}

async function objetivoCdp() {
  for (let intento = 0; intento < 80; intento++) {
    try {
      const respuesta = await fetch(`http://127.0.0.1:${PUERTO_CDP}/json`)
      if (respuesta.ok) {
        const pagina = (await respuesta.json()).find(item => item.type === 'page')
        if (pagina) return pagina.webSocketDebuggerUrl
      }
    } catch { /* Edge aún arranca */ }
    await esperar(250)
  }
  throw new Error('No se pudo conectar con Edge/CDP')
}

await mkdir(SALIDA, { recursive: true })
const cookies = await iniciarSesion()
const cabeceraCookie = Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; ')
const respuestaVariantes = await fetch(`${BASE}/api/variantes`, { headers: { Cookie: cabeceraCookie } })
const variantes = respuestaVariantes.ok ? await respuestaVariantes.json() : []
const respuestaCompras = await fetch(`${BASE}/api/compras`, { headers: { Cookie: cabeceraCookie } })
const compras = respuestaCompras.ok ? await respuestaCompras.json() : []
const respuestaVentas = await fetch(`${BASE}/api/ventas`, { headers: { Cookie: cabeceraCookie } })
const ventas = respuestaVentas.ok ? await respuestaVentas.json() : []
const idVariante = variantes[0]?.id || 1
const idCompra = compras[0]?.id || 1
const idVenta = ventas[0]?.id || 1

const perfil = await mkdtemp(join(tmpdir(), 'ultima-evidencias-'))
const navegador = spawn(EDGE, [
  `--remote-debugging-port=${PUERTO_CDP}`, `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--window-size=1440,1000', 'about:blank'
], { stdio: 'ignore' })

try {
  const socket = new WebSocket(await objetivoCdp())
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let id = 1
  const pendientes = new Map()
  const eventos = {}
  const errores = []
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
  await enviar('Network.enable')
  await enviar('Log.enable')
  eventos['Runtime.exceptionThrown'] = params => errores.push(params.exceptionDetails.text)
  eventos['Log.entryAdded'] = params => {
    if (params.entry.level === 'error') errores.push(params.entry.url + ' · ' + params.entry.text)
  }
  eventos['Network.responseReceived'] = params => {
    if (params.response.status >= 400) errores.push(params.response.status + ' ' + params.response.url)
  }

  for (const [nombre, valor] of cookies) {
    await enviar('Network.setCookie', { name: nombre, value: valor, url: `${BASE}/`, httpOnly: nombre === 'JSESSIONID' })
  }

  const objetivos = [
    { nombre: 'escritorio-dashboard', url: `${BASE}/dashboard`, ancho: 1440, alto: 1000, texto: 'Dashboard' },
    { nombre: 'escritorio-variantes', url: `${BASE}/variantes`, ancho: 1440, alto: 1000, texto: 'Variantes registradas' },
    { nombre: 'escritorio-variante-detalle', url: `${BASE}/variantes/${idVariante}`, ancho: 1440, alto: 1000, texto: 'Lotes (FIFO)' },
    { nombre: 'escritorio-compras', url: `${BASE}/compras`, ancho: 1440, alto: 1000, texto: 'Pedidos y recepciones' },
    { nombre: 'escritorio-compra-nueva', url: `${BASE}/compras/nueva`, ancho: 1440, alto: 1000, texto: 'Ítems de la compra' },
    { nombre: 'escritorio-compra-detalle', url: `${BASE}/compras/${idCompra}`, ancho: 1440, alto: 1000, texto: 'Costos adicionales' },
    { nombre: 'escritorio-venta-nueva', url: `${BASE}/ventas/nueva`, ancho: 1440, alto: 1000, texto: 'Precio cobrado' },
    { nombre: 'escritorio-ventas', url: `${BASE}/ventas`, ancho: 1440, alto: 1000, texto: 'Historial' },
    { nombre: 'escritorio-venta-detalle', url: `${BASE}/ventas/${idVenta}`, ancho: 1440, alto: 1000, texto: 'Costo FIFO' },
    { nombre: 'movil-inicio', url: `${BASE}/movil/#/inicio`, ancho: 390, alto: 844, texto: 'Resumen' },
    { nombre: 'movil-variantes', url: `${BASE}/movil/#/inventario/variantes`, ancho: 390, alto: 844, texto: 'Variantes' },
    { nombre: 'movil-compras', url: `${BASE}/movil/#/compras`, ancho: 390, alto: 844, texto: 'Compras' },
    { nombre: 'movil-ventas', url: `${BASE}/movil/#/ventas`, ancho: 390, alto: 844, texto: 'Venta' },
    { nombre: 'movil-historial', url: `${BASE}/movil/#/historial`, ancho: 390, alto: 844, texto: 'Movimientos' }
  ]

  const resultados = []
  for (const objetivo of objetivos) {
    await enviar('Emulation.setDeviceMetricsOverride', {
      width: objetivo.ancho, height: objetivo.alto, deviceScaleFactor: 1, mobile: objetivo.ancho < 500
    })
    await enviar('Page.navigate', { url: objetivo.url })
    for (let intento = 0; intento < 60; intento++) {
      if (await evaluar('document.readyState') === 'complete') break
      await esperar(200)
    }
    for (let intento = 0; intento < 40; intento++) {
      const texto = await evaluar('document.body?.innerText || ""')
      if (texto.includes(objetivo.texto)) break
      await esperar(200)
    }
    const medicion = await evaluar(`(() => {
      window.scrollTo(0, 0);
      const d = document.documentElement;
      return {
        titulo: document.title,
        encabezado: document.querySelector('h1')?.textContent?.trim() || null,
        alto: Math.min(Math.max(d.scrollHeight, ${objetivo.alto}), 6000),
        ancho: d.clientWidth,
        desborde: d.scrollWidth > d.clientWidth + 1,
        filas: document.querySelectorAll('tbody tr').length
      };
    })()`)
    await enviar('Emulation.setDeviceMetricsOverride', {
      width: objetivo.ancho, height: medicion.alto, deviceScaleFactor: 1, mobile: objetivo.ancho < 500
    })
    await esperar(250)
    const captura = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    const archivo = join(SALIDA, `${objetivo.nombre}.png`)
    await writeFile(archivo, Buffer.from(captura.data, 'base64'))
    resultados.push({ ...objetivo, ...medicion, archivo })
  }

  await writeFile(join(SALIDA, 'verificacion-escritorio-movil.json'),
    JSON.stringify({ generado: new Date().toISOString(), resultados, errores: [...new Set(errores)] }, null, 2))
  console.log(JSON.stringify({
    capturas: resultados.length,
    conDesborde: resultados.filter(r => r.desborde).map(r => r.nombre),
    erroresUnicos: [...new Set(errores)].length,
    archivo: join(SALIDA, 'verificacion-escritorio-movil.json')
  }, null, 2))
  socket.close()
} finally {
  navegador.kill()
}
