// Invita al OPERADOR de demostración con la sesión ADMIN real de local-dev/.env.demo.
// No imprime credenciales, tokens ni enlaces; solo el resultado sanitizado.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = 'http://localhost:8090'
const DESTINATARIO = 'jean.galvismiranda@unicolombo.edu.co'
const ROL = 'OPERADOR'
const NOMBRE = 'Operador demostración Proaula'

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
const invitacion = await fetch(`${BASE}/api/usuarios/invitar`, {
  method: 'POST',
  headers: {
    Cookie: cookie(), 'Content-Type': 'application/json', [csrf.headerName]: csrf.token
  },
  body: JSON.stringify({ nombre: NOMBRE, correo: DESTINATARIO, rol: ROL })
})
const texto = await invitacion.text()
if (!invitacion.ok) {
  console.log(JSON.stringify({ estado: invitacion.status, respuesta: texto }, null, 2))
  process.exit(1)
}
const cuerpo = JSON.parse(texto)
const listado = await fetch(`${BASE}/api/usuarios`, { headers: { Cookie: cookie() } })
const usuarios = listado.ok ? await listado.json() : []
const creado = usuarios.find(u => u.id === cuerpo.id)
console.log(JSON.stringify({
  estadoHttp: invitacion.status,
  id: cuerpo.id,
  correo: creado?.correo ?? DESTINATARIO,
  rol: creado?.rol ?? ROL,
  activo: creado?.activo ?? null,
  correoVerificado: creado?.correoVerificado ?? null,
  enviado: cuerpo.enviado,
  mensaje: cuerpo.mensaje
}, null, 2))
