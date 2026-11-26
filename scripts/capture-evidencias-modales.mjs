// Evidencias reales de ventanas flotantes en ambas interfaces.
// Solo abre y cierra ventanas; no envía formularios ni cambia existencias.
// Las credenciales se leen de local-dev/.env.demo y nunca se escriben en la salida.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = 'http://localhost:8090'
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const SALIDA = join(process.cwd(), 'docs', 'evidencias')
const PUERTO_CDP = 9227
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
  const csrfResponse = await fetch(`${BASE}/api/auth/csrf`)
  guardarCookies(csrfResponse, cookies)
  const csrf = await csrfResponse.json()
  const cuerpo = new URLSearchParams()
  cuerpo.set('username', credenciales.APP_ADMIN_USERNAME || '')
  cuerpo.set('password', credenciales.APP_ADMIN_PASSWORD || '')
  cuerpo.set(csrf.parameterName, csrf.token)
  const cabeceras = {}
  if (cookies.size) cabeceras.Cookie = Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; ')
  const respuesta = await fetch(`${BASE}/login`, { method: 'POST', headers: cabeceras, body: cuerpo, redirect: 'manual' })
  guardarCookies(respuesta, cookies)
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
const csrfRespuesta = await fetch(`${BASE}/api/auth/csrf`, { headers: { Cookie: cabeceraCookie } })
guardarCookies(csrfRespuesta, cookies)
const csrf = await csrfRespuesta.json()

// Reutiliza una compra pendiente; solo crea una ficticia si no existe ninguna.
const listado = await fetch(`${BASE}/api/compras`, { headers: { Cookie: cabeceraCookie } })
const compras = listado.ok ? await listado.json() : []
if (!listado.ok) console.warn(`Listado de compras no disponible (${listado.status}); se creará una compra ficticia.`)
let compraEvidencia = compras.find(c => !['RECIBIDO', 'CANCELADO'].includes(c.estado)) ?? null
if (!compraEvidencia) {
  const variantesResponse = await fetch(`${BASE}/api/variantes`, { headers: { Cookie: cabeceraCookie } })
  const variantes = variantesResponse.ok ? await variantesResponse.json() : []
  const varianteId = variantes[0]?.id ?? 1
  const clave = crypto.randomUUID()
  const creacion = await fetch(`${BASE}/api/compras`, {
    method: 'POST',
    headers: { Cookie: cabeceraCookie, 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify({
      claveSolicitud: clave, proveedor: 'Proveedor evidencia modal', referencia: 'EVID-MODAL',
      fecha: new Date().toISOString().slice(0, 10), estado: 'BORRADOR', costoAdicional: '0',
      lineas: [{ varianteId, cantidad: '1', costoUnitario: '89.00', seriales: [] }]
    })
  })
  compraEvidencia = creacion.ok ? await creacion.json() : null
  if (!creacion.ok) console.warn(`No se pudo crear la compra de evidencia (${creacion.status}): ${(await creacion.text()).slice(0, 200)}`)
}

const perfil = await mkdtemp(join(tmpdir(), 'ultima-modales-'))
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
  const solicitudes = []
  const errores = []
  const dialogos = []
  let aceptarDialogo = false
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
    if (r.exceptionDetails) {
      const detalle = r.exceptionDetails.exception?.description || r.exceptionDetails.text || JSON.stringify(r.exceptionDetails)
      throw new Error(detalle)
    }
    return r.result.value
  }
  const tecla = async (key, code, vk) => {
    await enviar('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk })
    await enviar('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk })
  }
  const esperarTexto = async (texto, intentos = 80) => {
    for (let i = 0; i < intentos; i++) {
      if ((await evaluar('document.body?.innerText || ""'))?.includes(texto)) return true
      await esperar(200)
    }
    return false
  }
  const esperarExpresion = async (expresion, intentos = 60) => {
    for (let i = 0; i < intentos; i++) {
      if (await evaluar(expresion)) return true
      await esperar(200)
    }
    return false
  }
  const clickTexto = texto => `(() => {
    const b = [...document.querySelectorAll('button,a,.button-link')].find(e => e.textContent.includes(${JSON.stringify(texto)}));
    if (!b) throw new Error('Sin control: ' + ${JSON.stringify(texto)});
    b.click(); return b.textContent.trim();
  })()`

  await enviar('Page.enable')
  await enviar('Runtime.enable')
  await enviar('Network.enable')
  await enviar('Log.enable')
  eventos['Runtime.exceptionThrown'] = params => errores.push('JS: ' + (params.exceptionDetails.text || ''))
  eventos['Log.entryAdded'] = params => {
    if (params.entry.level === 'error') errores.push(params.entry.url + ' · ' + params.entry.text)
  }
  eventos['Network.requestWillBeSent'] = params => {
    if (params.request.url.includes('/inventario/productos/nuevo')) {
      solicitudes.push({ url: params.request.url, frameId: params.frameId, type: params.type })
    }
  }
  eventos['Network.loadingFailed'] = params => {
    solicitudes.push({ fallo: params.errorText, tipo: params.type })
  }
  eventos['Network.responseReceived'] = params => {
    if (params.requestId && params.response.url.includes('/inventario/productos/nuevo')) {
      solicitudes.push({ respuesta: params.response.status, url: params.response.url, mime: params.response.mimeType })
    }
    if (params.response.status >= 400 && !params.response.url.includes('/api/auth/me')) {
      errores.push(params.response.status + ' ' + params.response.url)
    }
  }
  eventos['Page.javascriptDialogOpening'] = async params => {
    dialogos.push({ tipo: params.type, mensaje: params.message, aceptado: aceptarDialogo })
    await enviar('Page.handleJavaScriptDialog', { accept: aceptarDialogo })
  }
  let postVentaInterceptado = 0
  eventos['Fetch.requestPaused'] = async params => {
    if (params.request.method === 'POST' && params.request.url.includes('/api/ventas')) {
      postVentaInterceptado++
      await enviar('Fetch.failRequest', { requestId: params.requestId, errorReason: 'Failed' })
    } else {
      await enviar('Fetch.continueRequest', { requestId: params.requestId })
    }
  }
  for (const [nombre, valor] of cookies) {
    await enviar('Network.setCookie', { name: nombre, value: valor, url: `${BASE}/`, httpOnly: nombre === 'JSESSIONID' })
  }

  const resultados = []
  async function abrirYMedir(config) {
    await enviar('Emulation.setDeviceMetricsOverride', {
      width: config.ancho, height: config.alto, deviceScaleFactor: 1, mobile: config.ancho < 500
    })
    await enviar('Page.navigate', { url: config.url })
    for (let i = 0; i < 80; i++) {
      if (await evaluar('document.readyState') === 'complete') break
      await esperar(200)
    }
    if (config.preparar) {
      await evaluar(config.preparar)
      await esperar(500)
    }
    if (!(await esperarTexto(config.texto))) {
      const diagnostico = await evaluar(`({url:location.href, texto:(document.body?.innerText||'').slice(0,400)})`)
      throw new Error(`No apareció «${config.texto}» en ${config.nombre}: ${JSON.stringify(diagnostico)}`)
    }
    if (!(await esperarExpresion(`[...document.querySelectorAll('button,a')].some(e => e.textContent.includes(${JSON.stringify(config.texto)}) && !e.disabled)`))) {
      throw new Error('El control seguía deshabilitado: ' + config.texto)
    }
    try { await evaluar(config.click) } catch (error) { throw new Error(`${config.nombre}: ${error.message}`) }
    const abierto = await esperarExpresion(config.abierto)
    if (config.abierto !== 'false' && !abierto) throw new Error('No se abrió la ventana: ' + config.nombre)
    if (config.nombre.startsWith('modal-escritorio-') && config.nombre !== 'modal-escritorio-recepcion') {
      if (!(await esperarExpresion(`!!document.getElementById('dialogo-general-frame')?.contentDocument?.querySelector('form')`))) {
        const diagnostico = await evaluar(`(() => {
          const f = document.getElementById('dialogo-general-frame');
          let texto = ''; try { texto = (f?.contentDocument?.body?.innerText || '').slice(0, 200) } catch (e) { texto = e.name }
          return { src: f?.getAttribute('src'), texto };
        })()`)
        const marcos = await enviar('Page.getFrameTree')
        throw new Error('El formulario del iframe no terminó de cargar: ' + config.nombre + ' · ' +
          JSON.stringify(diagnostico) + ' · marcos=' + JSON.stringify(marcos.frameTree).slice(0, 500) +
          ' · errores=' + JSON.stringify([...new Set(errores)].slice(-8)) +
          ' · solicitudes=' + JSON.stringify(solicitudes.slice(-5)))
      }
    }
    const medicion = await evaluar(config.medicion)
    await esperar(250)
    const captura = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    const archivo = join(SALIDA, config.nombre + '.png')
    await writeFile(archivo, Buffer.from(captura.data, 'base64'))
    resultados.push({ ...config, prefijo: undefined, click: undefined, abiertoExp: undefined,
      medicionExp: undefined, preparar: undefined, esperadoAbierto: config.abierto !== 'false',
      abierto, ...medicion, archivo })
    if (config.despues) await config.despues()
    await cerrarDialogo()
  }

  async function cerrarDialogo() {
    await tecla('Escape', 'Escape', 27)
    await esperar(300)
    if (await evaluar(`document.querySelectorAll('dialog[open]').length > 0`)) {
      await evaluar(`(() => {
        const d = document.querySelector('dialog[open]');
        const b = d?.querySelector('[data-modal-close], .modal-cerrar') ||
          [...(d?.querySelectorAll('button') || [])].find(x => x.textContent.trim() === 'Cancelar');
        b?.click(); return !!b;
      })()`)
      await esperar(300)
    }
    return !(await evaluar(`document.querySelectorAll('dialog[open]').length > 0`))
  }

  const medirMovil = `(() => {
    const d = document.querySelector('dialog[open]');
    const cuerpo = document.querySelector('.modal-cuerpo');
    if (cuerpo) cuerpo.scrollTop = cuerpo.scrollHeight;
    return {
      titulo: d?.querySelector('h2')?.textContent?.trim() || null,
      foco: document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('placeholder') || document.activeElement?.textContent?.trim().slice(0,40) || ''),
      scrollBottom: cuerpo ? cuerpo.scrollTop + cuerpo.clientHeight >= cuerpo.scrollHeight - 2 : null,
      desborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      pieVisible: !!d?.querySelector('.modal-pie'),
      dialogsAbiertos: document.querySelectorAll('dialog[open]').length
    };
  })()`
  const abiertoMovil = `!!document.querySelector('dialog.modal-flotante[open]')`
  const medirEscritorio = `(() => {
    const d = document.querySelector('#dialogo-general');
    const f = document.getElementById('dialogo-general-frame');
    const doc = f?.contentDocument;
    const cuerpo = d?.querySelector('.dialog-general-cuerpo');
    if (cuerpo) cuerpo.scrollTop = cuerpo.scrollHeight;
    if (doc?.defaultView) doc.defaultView.scrollTo(0, doc.body.scrollHeight);
    return {
      titulo: d?.querySelector('#dialogo-general-titulo')?.textContent?.trim() || null,
      abierto: !!d?.open,
      iframeFormulario: !!doc?.querySelector('form'),
      foco: document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('aria-label') || ''),
      scrollBottom: cuerpo ? cuerpo.scrollTop + cuerpo.clientHeight >= cuerpo.scrollHeight - 2 : null,
      pieVisible: !!d?.querySelector('footer'),
      dialogsAbiertos: document.querySelectorAll('dialog[open]').length,
      iframeUrl: doc?.URL ?? null,
      urlPrincipal: location.href
    };
  })()`
  const abiertoEscritorio = `!!document.querySelector('#dialogo-general[open]')`

  const moviles = [
    { nombre: 'modal-movil-producto', url: `${BASE}/movil/#/inventario`, ancho: 390, alto: 844,
      texto: 'Crear producto', click: clickTexto('Crear producto'), abierto: abiertoMovil, medicion: medirMovil },
    { nombre: 'modal-movil-variante', url: `${BASE}/movil/#/inventario/variantes`, ancho: 390, alto: 844,
      texto: 'Nueva variante', click: clickTexto('Nueva variante'), abierto: abiertoMovil, medicion: medirMovil },
    { nombre: 'modal-movil-compra', url: `${BASE}/movil/#/compras`, ancho: 390, alto: 844,
      texto: 'Nueva compra', click: clickTexto('Nueva compra'), abierto: abiertoMovil, medicion: medirMovil },
    { nombre: 'modal-movil-venta', url: `${BASE}/movil/#/ventas`, ancho: 390, alto: 844,
      texto: 'Nueva venta', click: clickTexto('Nueva venta'), abierto: abiertoMovil, medicion: medirMovil },
    { nombre: 'modal-movil-servicio', url: `${BASE}/movil/#/servicios`, ancho: 390, alto: 844,
      texto: '+ Servicio', click: clickTexto('Servicio'), abierto: abiertoMovil, medicion: medirMovil },
    { nombre: 'detalle-movil-producto', url: `${BASE}/movil/#/inventario`, ancho: 390, alto: 844,
      texto: 'Ver detalle', click: clickTexto('Ver detalle'), abierto: 'false', medicion: '({ titulo: "detalle", foco: "", scrollBottom: null, desborde: false, pieVisible: false })',
      despues: async () => {
        if (!(await esperarTexto('Cerrar detalle'))) throw new Error('No se abrió el detalle del producto')
        if (!(await esperarExpresion(`[...document.querySelectorAll('button')].some(b => b.textContent.includes('Ingresar mercancía') && !b.disabled)`))) {
          throw new Error('Ingresar mercancía seguía deshabilitado')
        }
        await evaluar(clickTexto('Ingresar mercancía'))
        if (!(await esperarExpresion(abiertoMovil))) throw new Error('No se abrió movimiento')
        const m = await evaluar(medirMovil)
        const captura = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
        const archivo = join(SALIDA, 'modal-movil-movimiento-abierta.png')
        await writeFile(archivo, Buffer.from(captura.data, 'base64'))
        resultados.push({ nombre: 'modal-movil-movimiento-abierta', ancho: 390, alto: 844, abierto: true, ...m, archivo })
        await tecla('Escape', 'Escape', 27)
      }
    },
    { nombre: 'modal-movil-usuario', url: `${BASE}/movil/#/usuarios`, ancho: 390, alto: 844,
      texto: 'Invitar usuario', click: clickTexto('Invitar usuario'), abierto: abiertoMovil, medicion: medirMovil },
    { nombre: 'detalle-movil-compra', url: `${BASE}/movil/#/compras`, ancho: 390, alto: 844,
      texto: 'Ver detalle', click: `(() => {
        const articulo = [...document.querySelectorAll('article')].find(e => e.textContent.includes('Compra #${compraEvidencia?.id ?? -1}'));
        const b = articulo?.querySelector('button');
        if (!b) throw new Error('Sin detalle de la compra ${compraEvidencia?.id ?? '?'}');
        b.click(); return articulo.textContent.slice(0,60);
      })()`, abierto: 'false',
      medicion: '({ titulo: "detalle compra", foco: "", scrollBottom: null, desborde: false, pieVisible: false })',
      despues: async () => {
        if (!(await esperarTexto('Cerrar detalle'))) throw new Error('No se abrió el detalle de la compra')
        if (!(await esperarTexto('Recibir mercancía'))) throw new Error('La compra evidencia no permite recepción')
        if (!(await esperarExpresion(`[...document.querySelectorAll('button')].some(b => b.textContent.includes('Recibir mercancía') && !b.disabled)`))) {
          throw new Error('Recibir mercancía seguía deshabilitado')
        }
        await evaluar(clickTexto('Recibir mercancía'))
        if (!(await esperarExpresion(abiertoMovil))) throw new Error('No se abrió confirmación de recepción')
        const m = await evaluar(medirMovil)
        const captura = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
        const archivo = join(SALIDA, 'modal-movil-recepcion-abierta.png')
        await writeFile(archivo, Buffer.from(captura.data, 'base64'))
        resultados.push({ nombre: 'modal-movil-recepcion-abierta', ancho: 390, alto: 844, abierto: true, ...m, archivo })
        await tecla('Escape', 'Escape', 27)
      }
    }
  ]
  for (const config of moviles) await abrirYMedir(config)

  // Teclado y descarte en el modal de producto móvil.
  await enviar('Page.navigate', { url: `${BASE}/movil/#/inventario` })
  await esperarTexto('Crear producto')
  if (!(await esperarExpresion(`[...document.querySelectorAll('button')].some(b => b.textContent.includes('Crear producto') && !b.disabled)`))) {
    throw new Error('Crear producto seguía deshabilitado')
  }
  await evaluar(clickTexto('Crear producto'))
  if (!(await esperarExpresion(abiertoMovil))) throw new Error('No se abrió producto para probar teclado')
  const focoInicial = await evaluar(`document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('placeholder') || '')`)
  await tecla('Tab', 'Tab', 9)
  const focoTrasTab = await evaluar(`document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('placeholder') || '')`)
  const antesDialogos = dialogos.length
  await evaluar(`(() => { const i = document.querySelector('dialog[open] input'); i.value = 'CAMBIO SIN GUARDAR'; i.dispatchEvent(new Event('input',{bubbles:true})); })()`)
  await tecla('Escape', 'Escape', 27)
  await esperar(400)
  const confirmacion = dialogos.slice(antesDialogos)
  const sigueAbierto = await evaluar(abiertoMovil)
  const capturaDesc = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(join(SALIDA, 'modal-movil-descartar-cambios.png'), Buffer.from(capturaDesc.data, 'base64'))
  resultados.push({ nombre: 'modal-movil-descartar-cambios', ancho: 390, alto: 844,
    focoInicial, focoTrasTab, confirmacion, sigueAbierto,
    archivo: join(SALIDA, 'modal-movil-descartar-cambios.png') })
  await evaluar(clickTexto('Cancelar'))
  await esperar(300)

  const escritorio = [
    { nombre: 'modal-escritorio-producto', url: `${BASE}/inventario`, ancho: 1440, alto: 1000,
      texto: 'Nuevo producto', click: `document.querySelector('[data-modal-url=\"/inventario/productos/nuevo\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-variante', url: `${BASE}/variantes`, ancho: 1440, alto: 1000,
      texto: 'Nueva variante', click: `document.querySelector('[data-modal-url=\"/variantes/nueva\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-compra', url: `${BASE}/compras`, ancho: 1440, alto: 1000,
      texto: 'Nueva compra', click: `document.querySelector('[data-modal-url=\"/compras/nueva\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-venta', url: `${BASE}/ventas`, ancho: 1440, alto: 1000,
      texto: 'Nueva venta', click: `document.querySelector('[data-modal-url=\"/ventas/nueva\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-servicio', url: `${BASE}/servicios`, ancho: 1440, alto: 1000,
      texto: 'Nuevo servicio', click: `document.querySelector('[data-modal-url=\"/servicios/nuevo\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-dashboard-venta', url: `${BASE}/dashboard`, ancho: 1440, alto: 1000,
      texto: 'Nueva venta', click: `document.querySelector('[data-modal-url=\"/ventas/nueva\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-usuario', url: `${BASE}/usuarios`, ancho: 1440, alto: 1000,
      texto: 'Invitar usuario', click: `document.querySelector('[data-modal-url=\"/usuarios/nuevo\"]').click()`,
      abierto: abiertoEscritorio, medicion: medirEscritorio },
    { nombre: 'modal-escritorio-recepcion', url: `${BASE}/compras/${compraEvidencia?.id ?? 1}`, ancho: 1440, alto: 1000,
      texto: 'Recibir mercancía', click: `document.querySelector('[data-dialog-open=\"dialogo-recepcion\"]').click()`,
      abierto: `!!document.querySelector('#dialogo-recepcion[open]')`,
      medicion: `(() => { const d=document.querySelector('#dialogo-recepcion'); return { titulo:d?.querySelector('h2')?.textContent?.trim()||null, abierto:!!d?.open, iframeFormulario:null, foco:document.activeElement?.tagName||'', scrollBottom:null, pieVisible:!!d?.querySelector('footer') }; })()` }
  ]
  for (const config of escritorio) await abrirYMedir(config)

  // Resultado incierto: se intercepta el POST antes del servidor; no se crea ninguna venta.
  await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await enviar('Page.navigate', { url: `${BASE}/movil/#/ventas` })
  if (!(await esperarTexto('+ Nueva venta'))) throw new Error('No se cargó Ventas para la prueba de resultado incierto')
  if (!(await esperarExpresion(`[...document.querySelectorAll('button')].some(b => b.textContent.includes('+ Nueva venta') && !b.disabled)`))) {
    throw new Error('+ Nueva venta seguía deshabilitado al iniciar la prueba')
  }
  await evaluar(clickTexto('+ Nueva venta'))
  if (!(await esperarExpresion(abiertoMovil))) throw new Error('No se abrió el carrito para la prueba de resultado incierto')
  const opcion = await evaluar(`(() => {
    const s = document.querySelector('dialog[open] select');
    const o = [...(s?.options || [])].find(x => x.value);
    if (!o) return null;
    s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true }));
    return o.textContent.trim().slice(0, 60);
  })()`)
  if (!opcion) throw new Error('No había artículos disponibles para la prueba de resultado incierto')
  await evaluar(clickTexto('Agregar al carrito'))
  if (!(await esperarTexto('Revisar cantidades y total'))) throw new Error('No se agregó el artículo al carrito')
  await evaluar(clickTexto('Revisar cantidades y total'))
  if (!(await esperarTexto('Confirmar venta'))) throw new Error('No se abrió la revisión de la venta')
  const clave = await evaluar(`document.querySelector('dialog[open] .modal-cuerpo')?.innerText.match(/Clave de esta venta: ([0-9a-f-]+)/)?.[1] || null`)
  if (!clave) throw new Error('No se mostró la clave de idempotencia')

  // Comprobación previa de la intercepción con una petición GET inofensiva.
  await enviar('Fetch.enable', { patterns: [{ urlPattern: '*/api/ventas', requestStage: 'Request' }] })
  const sonda = await evaluar(`fetch('/api/ventas').then(r => r.status).catch(() => 0)`)
  if (sonda !== 200) throw new Error('La intercepción de red no funcionó; se cancela la prueba para no enviar una venta real')

  const dialogosPrevios = dialogos.length
  aceptarDialogo = true
  await evaluar(clickTexto('Confirmar venta'))
  if (!(await esperarTexto('No se pudo contactar al servidor'))) throw new Error('No se mostró el error de resultado incierto')
  aceptarDialogo = false
  if (postVentaInterceptado !== 1) throw new Error(`La intercepción registró ${postVentaInterceptado} envíos; se esperaba 1`)
  await tecla('Escape', 'Escape', 27)
  await esperar(300)
  const incierto = {
    nombre: 'modal-movil-venta-resultado-incierto', ancho: 390, alto: 844,
    opcion, abierto: await evaluar(abiertoMovil),
    nuevaVentaDeshabilitada: await evaluar(`[...document.querySelectorAll('button')].some(b => b.textContent.includes('+ Nueva venta') && b.disabled)`),
    conservaClave: await evaluar(`document.querySelector('dialog[open] .modal-cuerpo')?.innerText.includes(${JSON.stringify(clave)})`),
    camposDeshabilitados: await evaluar(`[...document.querySelectorAll('dialog[open] input')].filter(i => i.type !== 'search').every(i => i.disabled)`),
    avisoCierre: dialogos.slice(dialogosPrevios).some(d => d.tipo === 'alert' && d.mensaje.includes('resultado confirmado')),
    estado: await evaluar(`document.querySelector('dialog[open] .modal-estado')?.textContent?.trim()`),
    dialogsAbiertos: await evaluar(`document.querySelectorAll('dialog[open]').length`),
    postInterceptado: postVentaInterceptado
  }
  const capturaIncierto = await enviar('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  incierto.archivo = join(SALIDA, incierto.nombre + '.png')
  await writeFile(incierto.archivo, Buffer.from(capturaIncierto.data, 'base64'))
  resultados.push(incierto)
  await enviar('Fetch.disable')
  await cerrarDialogo()

  const todosLosErrores = [...new Set(errores)]
  const erroresEsperados = todosLosErrores.filter(e => e.includes('/api/ventas') && e.includes('net::ERR_FAILED'))
  const resumen = {
    generado: new Date().toISOString(),
    compraEvidencia: compraEvidencia?.id ?? null,
    resultados,
    confirmaciones: dialogos,
    errores: todosLosErrores.filter(e => !erroresEsperados.includes(e)),
    erroresEsperados: erroresEsperados.map(e => e + ' (fallo inducido por la prueba; no llegó al servidor)')
  }
  await writeFile(join(SALIDA, 'verificacion-modales.json'), JSON.stringify(resumen, null, 2))
  console.log(JSON.stringify({
    capturas: resultados.length,
    ventanasAbiertas: resultados.filter(r => r.esperadoAbierto && r.abierto).length,
    sinAbrir: resultados.filter(r => r.esperadoAbierto && !r.abierto).map(r => r.nombre),
    confirmaciones: dialogos.length,
    erroresUnicos: resumen.errores.length,
    erroresEsperados: resumen.erroresEsperados.length,
    archivo: join(SALIDA, 'verificacion-modales.json')
  }, null, 2))
  socket.close()
} finally {
  navegador.kill()
}
