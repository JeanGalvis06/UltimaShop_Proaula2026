// Verificación de viewport con Edge headless controlado por CDP (Node 24: WebSocket global).
// Uso: node scripts/verificar-viewport-movil.mjs [url] [directorio-salida]
// No instala herramientas ni modifica el perfil normal de Edge: usa un perfil temporal.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const URL_BASE = process.argv[2] || 'http://127.0.0.1:5174/movil/'
const SALIDA = process.argv[3] || join(tmpdir(), 'opencode', 'viewport-movil')
const PUERTO_CDP = 9223

await mkdir(SALIDA, { recursive: true })
const perfil = await mkdtemp(join(tmpdir(), 'ultima-edge-cdp-'))
const navegador = spawn(EDGE, [
  `--remote-debugging-port=${PUERTO_CDP}`,
  `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--window-size=1440,900', URL_BASE
], { stdio: 'ignore' })

const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))
async function objetivoCdp() {
  for (let intento = 0; intento < 80; intento++) {
    try {
      const respuesta = await fetch(`http://127.0.0.1:${PUERTO_CDP}/json`)
      if (respuesta.ok) {
        const objetivos = await respuesta.json()
        const pagina = objetivos.find(item => item.type === 'page')
        if (pagina) return pagina.webSocketDebuggerUrl
      }
    } catch { /* todavía arranca */ }
    await esperar(250)
  }
  throw new Error('No se pudo conectar con Edge/CDP')
}

try {
  const socket = new WebSocket(await objetivoCdp())
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let id = 1
  const pendientes = new Map()
  socket.onmessage = evento => {
    const mensaje = JSON.parse(evento.data)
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
    const resultado = await enviar('Runtime.evaluate', { expression: expresion, returnByValue: true, awaitPromise: true })
    if (resultado.exceptionDetails) throw new Error(resultado.exceptionDetails.text)
    return resultado.result.value
  }

  await enviar('Page.enable')
  await enviar('Runtime.enable')
  const resultados = []
  for (const vista of [
    { nombre: '390x844', width: 390, height: 844, mobile: true },
    { nombre: '1440x900', width: 1440, height: 900, mobile: false }
  ]) {
    await enviar('Emulation.setDeviceMetricsOverride', {
      width: vista.width, height: vista.height, deviceScaleFactor: 1, mobile: vista.mobile
    })
    await enviar('Page.navigate', { url: URL_BASE })
    for (let intento = 0; intento < 40; intento++) {
      if (await evaluar('document.readyState') === 'complete') break
      await esperar(250)
    }
    await esperar(1200)
    const medicion = await evaluar(`(() => {
      const d = document.documentElement
      const desbordes = [...document.querySelectorAll('body *')].filter(el => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.right > d.clientWidth + 1
      }).slice(0, 12).map(el => ({
        etiqueta: el.tagName, clase: String(el.className || '').slice(0, 60),
        texto: (el.textContent || '').trim().slice(0, 50),
        derecha: Math.round(el.getBoundingClientRect().right)
      }))
      return { scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, desbordes,
        texto: document.body.innerText.replace(/\\s+/g, ' ').trim().slice(0, 240) }
    })()`)
    const captura = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    const archivo = join(SALIDA, `movil-${vista.nombre}.png`)
    await writeFile(archivo, Buffer.from(captura.data, 'base64'))
    resultados.push({ vista: vista.nombre, archivo, ...medicion })
  }
  console.log(JSON.stringify({ url: URL_BASE, resultados }, null, 2))
  socket.close()
} finally {
  navegador.kill()
}
