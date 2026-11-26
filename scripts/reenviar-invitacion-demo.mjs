// Reenvía la invitación del OPERADOR de demostración ya creado (id 5).
// No crea cuentas, no imprime credenciales, tokens ni enlaces de activación.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = 'http://localhost:8090'
const ID_USUARIO = 5

function leerDemo() {
  const valores = {}
  for (const linea of readFileSync(join(process.cwd(), 'local-dev', '.env.demo'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([^#=]+)=(.*)$/.exec(linea)
    if (m) valores[m[1].trim()] = m[2].trim()
  }
  return valores
}

function guardarCookies(respuesta, cookies) {
  for (const crudo of respuesta.headers.getSetCookie?.() || []) {
    const pareja = crudo.split(';')[0]
    const indice = pareja.indexOf('=')
    if (indice > 0) cookies.set(pareja.slice(0, indice), pareja.slice(indice + 1))
  }
}

const credenciales = leerDemo()
const cookies = new Map()
const csrfInicial = await fetch(`${BASE}/api/auth/csrf`)
guardarCookies(csrfInicial, cookies)
const csrf1 = await csrfInicial.json()
const cookie = () => Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; ')
const cuerpoLogin = new URLSearchParams()
cuerpoLogin.set('username', credenciales.APP_ADMIN_USERNAME || '')
cuerpoLogin.set('password', credenciales.APP_ADMIN_PASSWORD || '')
cuerpoLogin.set(csrf1.parameterName, csrf1.token)
const login = await fetch(`${BASE}/login`, {
  method: 'POST', headers: { Cookie: cookie() }, body: cuerpoLogin, redirect: 'manual'
})
guardarCookies(login, cookies)
if (!cookies.has('JSESSIONID')) throw new Error('No se obtuvo sesión ADMIN')

const csrfRespuesta = await fetch(`${BASE}/api/auth/csrf`, { headers: { Cookie: cookie() } })
guardarCookies(csrfRespuesta, cookies)
const csrf = await csrfRespuesta.json()
const reenvio = await fetch(`${BASE}/api/usuarios/${ID_USUARIO}/reenviar`, {
  method: 'POST',
  headers: {
    Cookie: cookie(), [csrf.headerName]: csrf.token
  }
})
const texto = await reenvio.text()
let cuerpo = null
try { cuerpo = JSON.parse(texto) } catch { cuerpo = { respuesta: texto } }
console.log(JSON.stringify({
  estadoHttp: reenvio.status,
  id: ID_USUARIO,
  enviado: cuerpo?.enviado ?? null,
  mensaje: cuerpo?.mensaje ?? null
}, null, 2))
if (!reenvio.ok) process.exit(1)
