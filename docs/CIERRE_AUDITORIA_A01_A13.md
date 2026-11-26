# Cierre técnico de hallazgos A01–A13

Fecha: 2026-11-26. Este archivo resume **lo que quedó corregido y comprobado**
en el árbol local. No registra commit, push, publicación ni despliegue. No
contiene credenciales, tokens ni enlaces de activación.

> Nota de cierre V17–V19: este informe es histórico. Las menciones a `OPERADOR`,
> cuentas #5 y V1–V16 describen el estado auditado en A01–A13; el estado vigente
> está en `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`.

## 1. Resultado por hallazgo

| ID | Estado | Cambio y comprobación |
|---|---|---|
| A01 | Corregido | `formularios.js` guarda `name`/`value` del botón pulsado antes de deshabilitarlo; `app.js` lo importa como módulo. Regresión: `hallazgosP1.test.ts` («copia nombre y valor…», «actualiza el campo ya preservado…»). |
| A02 | Corregido | `reindexarFilas` renumera `name`, `id`, `for` y `aria-*` en compras y ventas, y actualiza `data-items-count`. Regresión: `hallazgosP1.test.ts` (dos pruebas de reindexación). |
| A03 | Corregido | `ModalDialog.vue` usa `cierrePorEscape`: `cancel` nunca cierra, cuenta `ocupado`/`sucio` y sincroniza `close` con el estado. Regresión: `hallazgosP1.test.ts` (tres pruebas de cierre). |
| A04 | Corregido | `Usuarios.vue` muestra el error de invitación dentro del modal, distingue 400/409 y coloca `campos.nombre`/`campos.correo` junto al control con `aria-invalid` y `aria-describedby`. Cubierto por `api.test.ts` y las regresiones de invitación. |
| A05 | Corregido en la interfaz; entrega de correo pendiente | `invitaciones.ts` usa `mensaje`/`enviado`: con `enviado=false` habla de cuenta pendiente y reenvío explícito; con `enviado=true` solo afirma solicitud aceptada. Regresión: `hallazgosP1.test.ts`. Brevo sigue sin clave válida (HTTP 401); no se activó la cuenta #5. |
| A06 | Corregido | `serviciosForm.ts` separa `servicioPayload` (sin `codigo`) de `codigoServicioVisible` (derivado del id). `Catalog.vue` envía solo campos aceptados por `ServicioRequest`. Regresión: `hallazgosP1.test.ts`. |
| A07 | Corregido | `validacionUI.ts` gestiona `touched`/`submitted`, `aria-*`, resumen y foco al primer inválido. `ProductForm.vue` y `style.css` adaptados. Regresiones: `validacionUI.test.ts`, `productForm.test.ts`, `varianteForm.test.ts`. |
| A08 | Corregido | `Catalog.vue` muestra «+ Crear producto» solo cuando `user.rol === 'ADMIN'`; las acciones de catálogo/existencias también exigen ADMIN. Regresión Java de permisos: `OperadorPermisosIntegracionTest.operadorNoVeBotonesDeAdministracionEnEscritorio`. |
| A09 | Corregido | `Importes.java` aplica límites `NUMERIC(12,2)`/`NUMERIC(14,2)` y escala máxima 2 sin redondeo silencioso; `ServicioService` y `VentaService` lo usan; `@DecimalMax` en `ServicioRequest`. Errores por campo `precio`. Pruebas: `ImportesTest` (3) y `ComercioIntegracionTest.apiServiciosRechazaImportesFueraDeLimiteYAsociaElCampo` con PostgreSQL/Testcontainers. Comprobación HTTP real: `1.005` y `10000000000` devuelven 400 con `campos.precio`. Sin migraciones nuevas. |
| A10 | Corregido | Los seriales se conservan al editar (`CompraController`), se validan nulos/longitud 120/duplicados y el error señala `lineas[i].seriales` sin romper `int seriales` ni el JSONB. Pruebas: `compras.test.ts` («A10: rechaza seriales largos o repetidos…»), `TiendaIntegracionTest.variantePorUnidadExigeSerialesYCreaUnidades` y `errorDeSerialesSenalaLaFilaRealConDosLineas`. |
| A11 | Corregido | `navegacionSegura.ts` (`useSalidaSegura`) protege recarga/ruta en `ProductForm.vue`, `Compras.vue` y `Variantes.vue`. La cancelación de compra explica número, identificación y efecto; Borrador↔Pedido no pide confirmación. Regresiones: `navegacionSegura.test.ts`, `confirmaciones.test.ts`. |
| A12 | Corregido | `red.ts` añade `fetchConTimeout`, `ApiError.kind` y `mensajeUsuario`; `api.ts`/`useTask.ts` distinguen red, timeout, 401, 403 por CSRF, 403 por rol, 404 y 500 sin trazas; «Reintentar consulta» solo en operaciones `reintentable`, nunca en mutaciones. Rutas 404 en Vue y plantillas `error/404.html`/`error/500.html`. Regresiones: `red.test.ts`, `api.test.ts`, `ids.test.ts` y recorrido HTTP con plantilla 404 dedicada. |
| A13 | Corregido | `ids.ts` usa `crypto.randomUUID` y, si no existe, `getRandomValues` con versión/variante RFC 4122; sin `Math.random`. Aplicado en `cart.ts` y `compras.ts`. Regresión: `ids.test.ts`. |

## 2. Dashboard integrado

- Fuente operativa: `ULTIMASHOP_DASHBOARD_FUENTE=tablas`, servida por
  `ResumenDashboardTablasService`, `DashboardController` y `DashboardPresentacion`.
- Escritorio: `templates/dashboard/index.html` + `static/css/dashboard-auditado.css`;
  el CSS anterior `app.css` no se reemplazó.
- Móvil: `Dashboard.vue` consume la misma API `/api/dashboard`.
- `ingresosHoy` es neto tras descuentos, sin sumar dos veces el descuento, y se
  conservan la composición bruta, acumulados, alertas, ticket, capital,
  actividad y gráficas. Regresión: `ResumenDashboardDescuentoTest`
  (esperado `5500.00`, bruto `6000.00`).
- `api/dashboard`, `/dashboard` y `/movil/` respondieron 200 en el recorrido real;
  el HTML del escritorio referencia `dashboard-auditado.css`.

## 3. Ejecuciones finales

- `npm test`: **11 archivos, 79 pruebas, 0 fallos**.
- `npm run build` (`vue-tsc --noEmit && vite build`): correcto.
- `.\mvnw.cmd -B -ntp test` con JDK 21 de sesión: **75 pruebas Java**,
  0 fallos, 0 errores.
- `scripts/compilar-integrado.ps1 -SinInstalar`: **BUILD SUCCESS**; 75 pruebas
  Java y 79 pruebas Vitest; JAR generado en
  `api/target/ultima-shop-api-0.0.1-SNAPSHOT.jar`.
- Assets servidos y compilados coinciden:
  `index-D8jWqpPo.js` e `index-B_wWL_BY.css`.
- Recorrido HTTP con ADMIN (`demo_parcial`): CSRF recibido, login `302`,
  perfil `ADMIN`, páginas `/`, `/dashboard`, `/inventario`, `/ventas`,
  `/compras`, `/variantes`, `/usuarios`, `/movil/` y `/actuator/health` en `200`.
  `/actuator/health` devolvió `{"status":"UP"}`.
- Ruta inexistente con `Accept: text/html`: `404`, plantilla dedicada, sin
  `stacktrace`.
- Las pruebas de transacciones/concurrencia usan PostgreSQL real mediante
  Testcontainers; no se afirmó equivalencia con H2.

## 4. Pendientes que no se presentan como comprobados

- **Correo y cuenta OPERADOR #5:** Brevo devolvió HTTP 401; no hay entrega
  confirmada ni activación/login de esa cuenta. Las pruebas de OPERADOR usan
  un usuario ficticio. Falta clave válida y confirmación explícita de «lista»
  para reenviar.
- **Revisión humana:** capturas, foco/teclado con teclado físico y teclado
  virtual en celular real; ver `docs/evidencias/REVISION_VISUAL_JEAN.md`.
- **HTTP por IP real:** no comprobado fuera de `localhost`.
- **Worker/RabbitMQ y Render/Gitea:** no verificados en este cierre; `worker/`
  e `infra/` no se modificaron.
- **Migraciones:** numeración pendiente de coordinar con Lewis; no se ejecutó
  `flyway repair`, no se borraron datos ni volúmenes.
