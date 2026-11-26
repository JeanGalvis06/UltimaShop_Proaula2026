# Estado final para documentación y diagramas (fuente factual)

Este archivo describe **únicamente lo comprobado en el código y en las ejecuciones
locales registradas**. Es insumo para la documentación académica y los diagramas
que preparan Jean y otro asistente; **no sustituye ni sobrescribe esos archivos**.
No incluye secretos, contraseñas, tokens ni enlaces de activación. Fecha de cierre:
2026-11-25; actualizado con el cierre de A01–A13 y la ampliación de perfil,
ventas y pedidos el 2026-11-26.

## 1. Objetivo, alcance y módulos

Gestor web de **inventario, ventas y servicios** para un emprendimiento; no es una
tienda en línea. Un negocio y datos ficticios. Implementado como **una sola API
Spring Boot** y **una sola PostgreSQL**, con dos interfaces que comparten los
mismos servicios de negocio:

| Módulo | Implementación principal | Capacidad comprobada |
|---|---|---|
| Dashboard | `com.ultimashop.dashboard.web.DashboardController`, `DashboardApiController`, `ResumenDashboardTablasService` | Ventas del día, ingresos de servicios, stock bajo, actividad reciente, valor de inventario, unidades, reposición, compras pendientes/recibidas, ventas/ganancia/margen |
| Inventario | `com.ultimashop.inventario.service.InventarioService` | Productos con costo, precio, existencias y mínimo; entradas y ajustes con motivo; stock no negativo |
| Servicios y suscripciones | `ServicioService`, `SuscripcionService`, `Periodicidad` | Nombre, descripción, precio fijo, activo y periodicidad; por defecto se registran como suscripciones, no como ítems de venta |
| Ventas | `com.ultimashop.ventas.service.VentaService` | Productos, total calculado en servidor, descuento, cliente, referencia, costo FIFO y ganancia, historial, corrección de cabecera, anulación con reversa de stock y comprobante vía worker |
| Movimientos | `com.ultimashop.movimientos.service.MovimientoConsultaService` | Entradas, salidas y ajustes con fecha, cantidad, motivo, usuario y relación con venta/compra; solo consulta en ambas interfaces |
| Tienda: variantes, lotes y pedidos | `com.ultimashop.tienda.service.TiendaService` | Variantes por producto, lotes FIFO, unidades con serial, pedidos borrador/pedido, recepción idempotente, borrado lógico de borradores y estado terminal `PERDIDO` |
| Seguridad | `com.ultimashop.seguridad.*` | Login, roles ADMIN/EMPRENDEDOR, invitación por token, recuperación, perfil con teléfono y soporte, desactivación propia, límite de intentos, CSRF |

Según `AGENTS.md`, fuera de alcance inicial: pagos, facturación electrónica
legal, agendas, múltiples negocios y anulaciones. La ampliación solicitada el
2026-11-26 incorporó la **anulación de ventas** con historial inmutable de ítems
y totales; devuelve existencias con movimiento `venta_reversa` y no crea un nuevo
evento outbox. Los productos referenciados se desactivan, no se borran.

No se agregaron módulos nuevos: «Pedidos» es la etiqueta visible del módulo
interno de compras.

## 2. Actores, roles y permisos

Fuente: `api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java`.

| Actor | Rol | Permisos principales | Restricciones |
|---|---|---|---|
| Admin | `ROLE_ADMIN` | Solo gestión de usuarios, activación/reactivación de cuentas y edición de su perfil; `/` y `/modulos` redirigen a `/usuarios` | No ve ni puede abrir Dashboard, Ventas, Inventario, Servicios, Pedidos ni Movimientos: esas rutas y sus API devuelven `403`; no puede desactivarse a sí mismo ni al último ADMIN activo |
| Emprendedor invitado | `ROLE_EMPRENDEDOR` | Catálogo, variantes, pedidos y recepciones, entradas y ajustes, servicios, suscripciones, ventas, perfil, desactivación propia y bloque de soporte | `403` en `/usuarios/**` y `/api/usuarios/**`; el correo no es editable |
| Usuario invitado | `ROLE_EMPRENDEDOR`, `activo=false`, `correoVerificado=false` | Solo completar `/invitacion` | `Usuario.isEnabled()` exige ambos flags; no puede iniciar sesión hasta activar |
| Anónimo | — | `/login`, `/registro`, `/invitacion`, `/recuperar`, `/api/auth/csrf`, `/movil/**`, `/css/**`, `/js/**`, `/actuator/health`, `/error` | Resto redirige a `/login` o devuelve `401` si es `/api/**` |

V17 eliminó `OPERADOR`: las cuentas con ese rol se convirtieron a
`ROLE_EMPRENDEDOR`. `Usuario.getAuthorities()` devuelve `ROLE_ADMIN` o
`ROLE_EMPRENDEDOR`. La autorización es por URL, no con `@PreAuthorize`. CSRF permanece habilitado;
el encabezado `X-Frame-Options: SAMEORIGIN` permite los `iframe` del mismo origen.
Las respuestas `/api/**` usan `RestAuthenticationEntryPoint` (401) y
`RestAccessDeniedHandler` (403).

Las reglas operativas (catálogo, pedidos, servicios, ventas, movimientos y
dashboard) son exclusivas de `ROLE_EMPRENDEDOR`, tanto en pantallas como en `/api/**`.
El historial de movimientos filtra siempre por `usuario_id` del usuario en sesión;
los registros anteriores sin usuario no se muestran.

## 3. Casos de uso y reglas de negocio

| Caso de uso | Regla implementada |
|---|---|
| Crear producto | Código obligatorio, normalizado y único; nombre ≤120; costo/precio ≥0 con máximo 2 decimales; `stockMinimo` ≥0; `presentacion` por defecto «Individual». Crea variante inicial; si hay `stockInicial`, crea lote `APERTURA` y movimiento `ENTRADA` en la misma transacción |
| Editar/desactivar producto | La edición no cambia existencias; desactivar producto desactiva sus variantes; los productos inactivos no admiten entradas, ajustes ni ventas |
| Variantes | SKU único sin distinción de mayúsculas; `seguimiento` es `cantidad` o `unidad`; la edición no cambia producto, seguimiento ni actividad |
| Lotes y FIFO | `lotes.restante` es la fuente de existencias; consumo ordenado por `fecha, created_at, id`; costo parcial recalculado con `HALF_UP`; `productos.stock_actual` se sincroniza por trigger |
| Compra | Clave UUID y hash de payload; misma clave + mismo contenido devuelve la compra existente; misma clave + contenido distinto da 409. Estado inicial `BORRADOR`, `PEDIDO` o `CANCELADO` (nunca `RECIBIDO`). Guardar o marcar pedido **no** cambia stock |
| Recepción | Solo `BORRADOR`/`PEDIDO`; prorratea `costo_adicional`, crea lotes, unidades/seriales y movimiento `ENTRADA`; reintentos y recepciones concurrentes no duplican; `CANCELADO` no se puede recibir |
| Venta | UUID de idempotencia; al menos un ítem de producto con cantidad entera positiva; precio de producto sugerido por servidor o sobreescritura validada; descuento ≤ subtotal; total calculado en servidor con `BigDecimal`; los servicios se rechazan salvo la opción `ultimashop.ventas.servicios-legacy-permitidos=true` y se registran como suscripciones |
| Salida por venta | Bloqueo de producto, verificación de stock, consumo FIFO, movimiento `SALIDA`, costo y ganancia registrados, evento outbox en la misma transacción |
|Movimientos | `ENTRADA`, `AJUSTE` y `SALIDA`; filtros por producto, tipo y rango de fechas en zona `America/Bogota`; paginación 1..100; solo los movimientos del usuario en sesión, también en el detalle de producto y en el dashboard |
| Dashboard operativo | Se calcula desde tablas reales; el modo `worker` existe pero no es el activo en local |

## 4. Arquitectura y comunicación

- **Escritorio:** plantillas Thymeleaf en `api/src/main/resources/templates/`; JS/CSS
  locales en `api/src/main/resources/static/`. Los formularios se envían a los
  controladores web y llaman a los mismos servicios de negocio que la API REST.
- **Móvil:** SPA Vue + TypeScript en `movil/`, servida por Spring Boot desde
  `/movil/`. En desarrollo usa Vite en el puerto **5174** con proxy `/backend` a
  `127.0.0.1:8090`; en producción usa el mismo origen y no tiene prefix. El build
  se copia a `api/src/main/resources/static/movil/`; no hay frontend publicado
  por separado. Fuentes: `movil/vite.config.ts`, `movil/src/api.ts`,
  `docs/GUIA_INTEGRACION_MOVIL.md`, `scripts/compilar-movil.ps1`.
- **API:** una sola aplicación `com.ultimashop.UltimaShopApiApplication`, puerto
  8090 en el arranque integrado, Actuator solo expone `health`.
- **Base:** una sola PostgreSQL `ultimashop_dev` en local (contenedor
  `ultimashop-local-dev-postgres`). `spring.flyway.enabled=true`,
  `spring.jpa.hibernate.ddl-auto=validate`. No hay H2 para probar transacciones:
  las pruebas usan PostgreSQL real/Testcontainers.
- **Outbox y worker:** la API escribe `VentaRegistrada` v1 en `outbox_eventos`.
  El worker de Lewis publica a RabbitMQ y proyecta comprobantes y resumen. La API
  lee esas proyecciones; el dashboard local usa tablas operativas
  (`ULTIMASHOP_DASHBOARD_FUENTE=tablas`). No hay segunda base ni segunda API.

## 5. Entidades, relaciones y restricciones para el diagrama de datos

### Entidades JPA (8)

| Entidad / tabla | Clave y relaciones | Restricciones relevantes |
|---|---|---|
| `com.ultimashop.inventario.domain.Producto` → `productos` | `id BIGSERIAL PK` | `uk_productos_codigo(codigo)`; `costo`, `precio`, `stock_minimo`, `stock_actual` ≥0; `activo`; `created_at`, `updated_at` |
| `com.ultimashop.inventario.domain.MovimientoInventario` → `movimientos_inventario` | `id PK`; `producto_id FK productos`; `venta_id FK ventas`; `usuario_id FK app_users` | `tipo ENTRADA/AJUSTE/SALIDA`; `cantidad_anterior+cambio=cantidad_resultante`; `cantidad_resultante>=0`; SALIDA exige `cambio<0` |
| `com.ultimashop.servicios.domain.Servicio` → `servicios` | `id PK` | `nombre`, `descripcion`, `precio>=0`, `activo`, `periodicidad DIARIA/SEMANAL/MENSUAL/ANUAL`; `getCodigo()` deriva `SERV-%06d` |
| `com.ultimashop.ventas.domain.Venta` → `ventas` | `id PK`; `usuario_id FK app_users` | `clave_idempotencia UNIQUE`, `solicitud_hash`, `estado CONFIRMADA/ANULADA` (V18), `moneda='COP'`; `total>=0` y `total=total_productos+total_servicios-descuento` (V14); V18 añade `anulada_en`, `anulada_por`, `motivo_anulacion` |
| `com.ultimashop.ventas.domain.VentaDetalle` → `venta_detalles` | `id PK`; `venta_id FK ventas`; V13 `variante_id`, `lote_id` FK | `tipo PRODUCTO/SERVICIO`, `cantidad>0`, `subtotal=precio_unitario*cantidad`, `uk_detalle_por_referencia(venta_id,tipo,referencia_id)` |
| `com.ultimashop.ventas.domain.OutboxEvento` → `outbox_eventos` | `id PK`; `event_id UUID UNIQUE` | `event_type`, `schema_version`, `exchange_name`, `routing_key`, `payload jsonb`, `estado PENDIENTE/PUBLICADO/FALLIDO`, `intentos`, `creado_en`, `publicado_en`, `ultimo_error`, `proximo_intento_en` |
| `com.ultimashop.seguridad.domain.Usuario` → `app_users` | `id PK` | `username UNIQUE`, `email_normalizado` único parcial, `password_hash`, `rol ROLE_ADMIN/ROLE_EMPRENDEDOR` (V17), `telefono` (V17), `nombre`, `activo`, `correo_verificado`, `sesiones_invalidas_desde` |
| `com.ultimashop.seguridad.domain.TokenAccesoUsuario` → `tokens_acceso_usuario` | `id PK`; `usuario_id FK app_users` | `token_hash UNIQUE`, `proposito INVITACION/RECUPERACION`, `expira_en`, `consumido_en`, `invalidado_en` |

`Venta.cliente`, `referencia`, `descuento`, `costo_total`, `ganancia`,
`costo_registrado` y los campos de costo de `VentaDetalle` son columnas V13/V13
gestionadas con `JdbcTemplate`, no campos JPA. No hay entidad JPA para las tablas
de tienda: `TiendaService` las consulta con JDBC.

### Tablas de tienda y proyecciones (sin entidad JPA)

| Tabla | Clave/relaciones | Restricciones y uso |
|---|---|---|
| `variantes` | `id PK`, `producto_id FK productos ON DELETE CASCADE` | `sku` único con `lower(sku)`; `seguimiento cantidad/unidad`; `precio_sugerido`, `stock_minimo` ≥0 |
| `lotes` | `id PK`, `variante_id FK`, `compra_linea_id FK` | `cantidad>0`, `restante<=cantidad`, `costo_restante<=costo_total`, `origen APERTURA/COMPRA/AJUSTE`; índice FIFO por `variante_id, fecha, created_at, id` |
| `unidades_inventario` | `id PK`, `variante_id FK`, `lote_id FK` | `serial` único por variante cuando no es nulo; `estado DISPONIBLE/RETIRADA` |
| `movimiento_lotes` | `PK(movimiento_id,lote_id)` | `cantidad<>0`, detalla qué lotes se consumieron |
| `compras` | `id PK`, `clave_solicitud UUID UNIQUE` | `estado BORRADOR/PEDIDO/RECIBIDO/CANCELADO`, `payload_hash`, proveedor, fecha, `costo_adicional>=0`; triggers impiden editar recibidos |
| `compra_lineas` | `id PK`, `compra_id FK CASCADE`, `variante_id FK RESTRICT` | `cantidad 1..10000`, `costo_unitario>0`, `seriales jsonb`, `uk_compra_linea(compra_id,variante_id)` |
| `suscripciones` | `id PK`, `servicio_id FK`, `clave_solicitud UUID UNIQUE` | Cliente, importe, inicio, vencimiento, estado calculado y `payload_hash`; conserva historial al cancelar |
| `renovaciones_suscripcion` | `id PK`, `suscripcion_id FK`, `clave_solicitud UUID UNIQUE` | Renovación manual con vencimiento esperado; no implica cobro automático |
| `eventos_procesados` | `PK(consumidor,event_id)` | Deduplicación del worker por `comprobantes` y `dashboard` |
| `comprobantes` | `id PK`, `venta_id UNIQUE FK`, `event_id UNIQUE` | `numero UNIQUE`, `detalle jsonb` |
| `ventas_proyectadas` | `venta_id PK FK`, `event_id UNIQUE`, `dia DATE` | Proyección del dashboard asíncrono |
| `resumen_ventas_diario` | `dia DATE PK` | `total=total_productos+total_servicios` |

Trigger `trg_lotes_stock_producto` recalcula `productos.stock_actual` desde
`SUM(lotes.restante)`. V12 añade `proteger_compra_recibida()`,
`impedir_cambio_lineas_recibidas()` y `validar_recepcion_compra()`.

## 6. Clases y servicios principales con sus rutas

### REST (misma API)

| Grupo | Controlador | Rutas |
|---|---|---|
| Autenticación móvil | `com.ultimashop.seguridad.web.AutenticacionMovilController` | `GET /api/auth/csrf`, `GET /api/auth/me` |
| Productos | `com.ultimashop.inventario.web.ProductoApiController` | `GET /api/productos`, `GET /api/productos/{id}`, `GET /api/productos/{id}/movimientos`, `POST /api/productos`, `PUT /api/productos/{id}`, `PATCH /api/productos/{id}/activo`, `POST /api/productos/{id}/entradas`, `POST /api/productos/{id}/ajustes` |
| Servicios | `com.ultimashop.servicios.web.ServicioApiController` | `GET /api/servicios`, `GET /api/servicios/{id}`, `POST`, `PUT`, `PATCH /api/servicios/{id}/activo` |
| Suscripciones | `com.ultimashop.servicios.web.SuscripcionApiController` | `GET /api/suscripciones`, `POST /api/suscripciones`, `GET /api/suscripciones/{id}`, `POST /{id}/renovar`, `POST /{id}/cancelar` |
| Movimientos | `com.ultimashop.movimientos.web.MovimientoApiController` | `GET /api/movimientos` |
| Ventas | `com.ultimashop.ventas.web.VentaApiController`, `ComprobanteController` | `POST /api/ventas`, `GET /api/ventas`, `GET /api/ventas/{id}`, `GET /api/ventas/{id}/comprobante` |
| Dashboard | `com.ultimashop.dashboard.web.DashboardApiController`, `IntegracionController` | `GET /api/dashboard`, `GET /api/integracion/estado` |
| Tienda | `com.ultimashop.tienda.web.TiendaApiController` | `GET /api/variantes`, `GET /api/variantes/{id}`, `POST /api/productos/{id}/variantes`, `PUT /api/variantes/{id}`, `GET/POST /api/compras`, `GET /api/compras/{id}`, `PUT /api/compras/{id}`, `POST /api/compras/{id}/estado`, `POST /api/compras/{id}/recepcion`, `GET /api/resumen` |
| Usuarios | `com.ultimashop.seguridad.web.UsuarioApiController` | `GET /api/usuarios`, `POST /api/usuarios/invitar`, `POST /api/usuarios/{id}/reenviar`, `POST /api/usuarios/{id}/estado` |
| Salud | Spring Actuator | `GET /actuator/health` |

### Web/Thymeleaf y SPA

| Controlador | Rutas |
|---|---|
| `DashboardController` | `GET /`, `GET /dashboard` |
| `HomeController` | `GET /modulos` |
| `InventarioController` | `GET /inventario`, altas/ediciones, entradas, ajustes, `GET /inventario/productos/{id}/movimientos` |
| `ServicioController` | `GET /servicios/catalogo`, `/servicios/nuevo`, `/servicios/{id}/editar` y POSTs |
| `SuscripcionController` | `GET /servicios`, `/servicios/suscripciones/nueva`, `/servicios/suscripciones/{id}` y POSTs de renovar/cancelar |
| `VentaController`, `ComprobanteController` | `GET /ventas`, `/ventas/nueva`, `POST /ventas/nueva`, `GET /ventas/{id}`, `/ventas/{id}/comprobante` |
| `MovimientoController` | `GET /movimientos` |
| `VarianteController`, `CompraController` | `GET /variantes`, `/variantes/nueva`, `/variantes/{id}`, `/compras`, `/compras/nueva`, `/compras/{id}` y sus POSTs |
| `UsuarioAdminController`, `InvitacionController`, `RecuperacionPasswordController`, `PerfilController`, `LoginController` | administración de usuarios, `/invitacion`, `/recuperar`, `/perfil`, `/login` |
| `MovilSpaController` | `GET /movil`, `GET /movil/` → `forward:/movil/index.html`; assets estáticos `/movil/**` |

Rutas hash de la SPA en `movil/src/main.ts`: `/#/inicio`, `/#/inventario`,
`/#/inventario/producto/nuevo`, `/#/inventario/producto/:id/editar`,
`/#/inventario/variantes`, `/#/inventario/variantes/:id`, `/#/compras`,
`/#/ventas`, `/#/servicios`, `/#/historial`, `/#/usuarios`.

## 7. Flujos principales

### Invitación y activación

`POST /api/usuarios/invitar` o `POST /usuarios/nuevo` →
`UsuarioGestionService.invitar` → `Usuario.invitado(...)` con `activo=false` y
`correoVerificado=false` → `TokenAccesoService.emitir` guarda solo hash SHA-256 →
`BrevoCorreoClient` intenta el envío cuando `MAIL_ENABLED=true` →
`GET|POST /invitacion` → `TokenAccesoService.consumir` con bloqueo pesimista →
`Usuario.activarInvitacion(passwordHash, nombre)` → `POST /login`.
`POST /api/usuarios/{id}/reenviar` emite un token nuevo e invalida el anterior.
Días: `INVITACION_TOKEN_HORAS=24`, `RECUPERACION_TOKEN_MINUTOS=30`.

### Producto → variante → lote

`POST /api/productos` → `InventarioService.crear` →
`TiendaService.crearVarianteInicial` (SKU = código) → si `stockInicial>0`,
`abrirLote(origen='APERTURA')` y movimiento `ENTRADA`. La edición no toca stock;
la desactivación cascadea a variantes.

### Servicio → suscripción

`POST /api/suscripciones` → `SuscripcionService` valida servicio activo y
periodicidad → bloquea por `pg_advisory_xact_lock(hashtext("renta:"+clave))` →
guarda `payload_hash` y crea la suscripción con renovación inicial. `POST /{id}/renovar` usa una clave UUID nueva y conserva el historial;
`POST /{id}/cancelar` mantiene el registro. No hay cobro automático.

### Compra → recepción

`POST /api/compras` crea `BORRADOR`/`PEDIDO` sin stock; `POST /api/compras/{id}/editar`
solo para `BORRADOR`; `POST /api/compras/{id}/estado` cambia entre borrador,
pedido y cancelado; `POST /api/compras/{id}/recepcion` bloquea la compra y los
productos, crea lotes `COMPRA`, unidades/seriales, movimiento `ENTRADA` y marca
`RECIBIDO`. Repetir la recepción devuelve la misma compra.

### Venta → FIFO → outbox

`POST /api/ventas` con `claveIdempotencia` UUID →
`pg_advisory_xact_lock(hashtext(clave))` → búsqueda por clave/hash → bloqueo de
productos por id ascendente → validación de activo y stock por variante →
`TiendaService.consumirFifo` con `FOR UPDATE` sobre variante y lotes →
movimientos `SALIDA`, costos y ganancia → `guardarOutbox` → `201`. Misma clave y
mismo payload devuelve la venta existente; misma clave y payload distinto da 409.
Si falla cualquier paso, se revierte toda la transacción.

### Movimientos

Entradas y ajustes se registran desde inventario; salidas se generan desde ventas.
`MovimientoConsultaService` expone filtros y paginación; los movimientos enlazan
con `ventas` y `compras`. El trigger mantiene `productos.stock_actual`.

## 8. Estados y transiciones

### Compras (`compras.estado`)

| Desde | Hacia | Condición |
|---|---|---|
| — | `BORRADOR`/`PEDIDO`/`CANCELADO` | `crearCompra` con estado inicial válido |
| `BORRADOR` | `PEDIDO`, `CANCELADO`, `RECIBIDO` | edición solo en borrador; recepción crea stock |
| `PEDIDO` | `BORRADOR`, `CANCELADO`, `RECIBIDO` | recepción crea stock |
| `CANCELADO` | `BORRADOR` | no puede recibirse ni pasar a pedido |
| `RECIBIDO` | — | inmutable; reintentos de recepción son no-op |

### Cuentas

| Estado | Banderas | Transición |
|---|---|---|
| Invitada | `activo=false`, `correoVerificado=false` | token vigente → `/invitacion` |
| Activa | `activo=true`, `correoVerificado=true` | contraseña establecida; puede hacer login |
| Desactivada | `activo=false`, `correoVerificado=true` | ADMIN puede reactivar; no se desactiva al último ADMIN |
| Token inválido/consumido | `consumido_en`/`invalidado_en` o expirado | requiere reenvío |

Las ventas confirmadas pueden anularse (V18). La anulación conserva los ítems,
los totales y el evento `VentaRegistrada v1`; devuelve las existencias con un
movimiento `venta_reversa` y solo permite corregir `cliente` y `referencia`
antes de anular. Después de anulada, la cabecera queda fija.

Los pedidos (tablas `compras`/`compra_lineas`) pueden estar `BORRADOR`, `PEDIDO`,
`RECIBIDO`, `CANCELADO`, `PERDIDO` o `ELIMINADO` (V19). `PERDIDO` es terminal, no
genera movimientos ni puede recibirse; `ELIMINADO` es borrado lógico de un
`BORRADOR` y se oculta en consultas.

## 9. Transacciones, idempotencia y concurrencia

- `@Transactional` en escrituras de inventario, servicios, tienda, ventas y
  seguridad; consultas con `@Transactional(readOnly=true)`.
- `ProductoRepository.findByIdForUpdate` y `UsuarioRepository.findByIdForUpdate`
  usan `PESSIMISTIC_WRITE`.
- `VentaService` usa `pg_advisory_xact_lock(hashtext(:clave)::bigint)` antes de
  evaluar idempotencia; `clave_idempotencia` es única.
- `TiendaService.consumirFifo` bloquea `variantes` y `lotes` con `FOR UPDATE`;
  la recepción bloquea `compras` y `productos`.
- Unicidad relevante: `ventas.clave_idempotencia`, `outbox_eventos.event_id`,
  `compras.clave_solicitud`, `compra_lineas(compra_id,variante_id)`,
  `variantes(lower(sku))`, `unidades_inventario(variante_id,lower(serial))`,
  `venta_detalles(venta_id,tipo,referencia_id)`, `app_users.username`,
  `email_normalizado` parcial y `tokens_acceso_usuario.token_hash`.
- La interfaz móvil conserva la clave ante respuesta incierta, deshabilita el
  botón mientras responde y bloquea el cierre; evita crear una segunda venta.

## 10. Contrato real de `VentaRegistrada` v1

Fuente: `com.ultimashop.ventas.service.VentaService.guardarOutbox` y
`com.ultimashop.ventas.domain.OutboxEvento`.

```json
{
  "eventId": "<UUID en texto>",
  "eventType": "VentaRegistrada",
  "schemaVersion": 1,
  "occurredAt": "<Instant.toString() en UTC>",
  "ventaId": "<numérico>",
  "total": "<cadena decimal>",
  "totalProductos": "<cadena decimal>",
  "totalServicios": "<cadena decimal>",
  "moneda": "COP"
}
```

- Exchange `ultima.events` (topic), routing key `venta.registrada`.
- Colas durables del worker: `ultima.comprobantes` y `ultima.dashboard`.
- No incluye descuento, cliente, referencia, costos ni ganancia. V13/V14 no
  cambiaron este contrato.
- El worker valida `eventType`, `schemaVersion=1`, `ventaId>0` y compara el JSON
  recibido contra `outbox_eventos.payload` antes de deduplicar por
  `(consumidor, event_id)` con nombres `comprobantes` y `dashboard`.

## 11. Migraciones aplicadas y coordinación

Todas en `api/src/main/resources/db/migration/`, ejecutadas por Flyway; las
pruebas con PostgreSQL/Testcontainers del 2026-11-26 validaron **19 migraciones
hasta V19**. La base local compartida debe actualizarse al reiniciar la API.

| Versión | Efecto principal |
|---|---|
| V1 | Baseline (`SELECT 1`) |
| V2 | `productos`, `movimientos_inventario` |
| V3 | `app_users` |
| V4 | `servicios` |
| V5 | `ventas`, `venta_detalles`, `outbox_eventos` |
| V6 | Salidas de inventario y auditoría de movimiento |
| V7 | Correo, verificación y roles de usuario |
| V8 | `tokens_acceso_usuario` |
| V9 | Reintento de outbox, deduplicación y proyecciones |
| V10 | Detalles opcionales de producto |
| V11 | Variantes, lotes, unidades, movimiento_lotes, trigger de stock |
| V12 | Compras y recepción con guardas SQL |
| V13 | Cliente, descuento, costo y ganancia de ventas |
| V14 | `chk_venta_totales` con `total>=0` |
| V15 | Rol `ROLE_EMPRENDEDOR`, ADMIN único activo y permisos ampliados |
| V16 | `suscripciones` y `renovaciones_suscripcion` con `periodicidad` |
| V17 | `telefono`, perfil editable, soporte y roles `ADMIN`/`EMPRENDEDOR`; conversión de `OPERADOR` |
| V18 | Estado `ANULADA`, auditoría y motivo de anulación en ventas |
| V19 | Estados `PERDIDO` y `ELIMINADO` en pedidos |

No se usó `flyway repair`. Pendiente: **coordinar con Lewis la numeración de
migraciones antes de fusionar**; el worker de pruebas lee estas mismas migraciones
desde `filesystem:../api/src/main/resources/db/migration`.

## 12. Worker e infraestructura (solo lectura)

No se modificaron. Implementación leída en
`worker/src/main/java/com/ultimashop/worker/`:

- `RabbitConfig`: exchange `ultima.events`, colas `ultima.comprobantes` y
  `ultima.dashboard`, DLX `ultima.errores` y colas `*.errores`.
- `PublicadorOutbox`: `@Scheduled`, lotes de 10 con `FOR UPDATE SKIP LOCKED`,
  confirmaciones de publicación, reintentos cada 15 s; no escribe `FALLIDO`.
- `Consumidores` y `ProyeccionesService`: deduplicación por consumidor/evento,
  comprobante `US-%08d` y resumen diario en `America/Bogota`.
- Variables: `DB_URL/USER/PASSWORD`, `RABBIT_HOST/PORT/USER/PASSWORD`,
  `PUBLICADOR_ENABLED`, `CONSUMIDORES_ENABLED`, `PUBLICADOR_DELAY_MS`, `SERVER_PORT`.

En `infra/` se leyeron `Dockerfile.api`, `Dockerfile.worker`, los overlay de
Compose, `render.api.example.yaml` y los guiones de Gitea/Render. Pertenecen a
Bryan. **No se verificó despliegue real en Render/Gitea ni comunicación real con
RabbitMQ en este cierre.**

## 13. Pruebas, evidencias y límites reales

### Ejecutado en el cierre final del 2026-11-26

- `.\mvnw.cmd -B -ntp test` con Java 21 temporal: **BUILD SUCCESS**;
  **95 pruebas, 0 fallos, 0 errores, 0 omitidas**. Flyway validó y aplicó V1–V19
  en PostgreSQL 16/Testcontainers; no se usó H2 como sustituto.
- Batería dirigida `TiendaIntegracionTest,ComercioIntegracionTest`: **19 pruebas,
  0 fallos, 0 errores**. Cubre borrado lógico de borradores, `PERDIDO` terminal
  sin inventario, corrección de cabecera, anulación con reversa de stock,
  outbox inalterado y exclusión de anuladas del dashboard.
- `scripts/compilar-movil.ps1 -SinInstalar`: Vitest **81 pruebas, 0 fallos** y
  `npm run build` correcto. Assets actuales: `index-798awtM0.js` e
  `index-B_CzzQZf.css`, copiados a `api/src/main/resources/static/movil/`.
- Pruebas dirigidas de fase 1 (perfil/roles): **26 pruebas, 0 fallos**.

### Evidencia de ventanas (20 capturas)

`docs/evidencias/verificacion-modales.json`: 20 capturas, 14 ventanas esperadas
abiertas y 14 abiertas, 0 sin abrir, 17 con `dialogsAbiertos=1`, 1 error inducido
por interceptar `POST /api/ventas`, 0 errores inesperados. Cubre productos,
variantes, compras, recepción, movimientos, ventas, servicios, usuarios, descarte
y resultado incierto. Los escritorios cargan un único `iframe` del mismo origen.
La selección para revisión está en `docs/evidencias/REVISION_VISUAL_JEAN.md`.

### Pendiente real, no afirmado como comprobado

- **Correo:** Brevo devolvió HTTP 401 en el primer intento; `enviado=false`.
  Falta que Jean actualice `BREVO_API_KEY` y confirme; después se reenviará a la
  cuenta #5. No hay recepción confirmada ni activación ni login de esa cuenta.
- **Cuenta #5 / correo:** V17 convirtió `OPERADOR` a `EMPRENDEDOR`, pero no se
  crearon credenciales ni se activó esa cuenta. Las pruebas de roles usan
  usuarios ficticios en PostgreSQL aislado; no validan esa identidad.
- **Revisión visual:** este modelo no puede ver imágenes; las capturas y la guía
  requieren inspección humana.
- **Teclado:** Tab, Shift+Tab y Escape con teclado físico, y recorrido con
  teclado virtual en celular real, pendientes para Jean. Solo se emuló 390×844
  con eventos de Edge headless.
- **Mensajería/despliegue:** worker con RabbitMQ y despliegues externos no
  verificados aquí; las pruebas del worker se leyeron pero no se ejecutaron en
  esta compilación integrada final.

## 14. Galería de diagramas académicos

La documentación gráfica navegable está en `docs/diagramas-academicos/index.html`.
Se abre directamente en el navegador, sin dependencias ni servicios externos.
Contiene 31 diagramas generados desde el código real: DFD nivel 0, arquitectura,
modelo de datos, casos de uso de negocios, casos de uso del sistema (general y por
módulo), actividades por funcionalidad y secuencias de los casos principales.
Incluye búsqueda, zoom, descarga SVG, impresión y guía de notación. La galería
fue actualizada a los dos roles vigentes (ADMIN/EMPRENDEDOR), al esquema V1–V19,
a la anulación de ventas y a los estados `PERDIDO`/`ELIMINADO` de pedidos.

Los archivos de datos están junto al `index.html` (`data-*.js`) y las utilidades
de dibujo en `render.js`; `render.js` conserva `operador` como alias de color
para no romper diagramas históricos. Cuando el código cambie, deben actualizarse
esos archivos y volver a validar que cada SVG se renderice sin errores.
