# Adaptación de Ultima Store a Proaula 2026

> Nota de cierre V17–V19: este documento registra la adaptación histórica hasta
> V16. Los roles vigentes son `ADMIN` y `EMPRENDEDOR`, y las migraciones actuales
> llegan a V19; ver `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`.

## Comparación breve

La referencia `C:\Jean_Project\Ecosistema Ultima\ultima-store` es una SPA React/Vite
con Supabase. Lo funcional no es el tema visual ni los textos de marketing: está en
`src/components/Forms.jsx`, la RPC `store_write()` y la migración
`20261123130000_store_stabilization.sql`.

| Proceso | Referencia verificada | Proaula antes de este trabajo | Adaptación |
|---|---|---|---|
| Catálogo | Producto con variantes (SKU, color, versión, presentación, mínimo) | Producto plano con `stock_actual`; V10 ya tenía marca/modelo/categoría | V11 crea `variantes`; cada producto existente conserva su id y obtiene una variante `cantidad` con su SKU = código |
| Existencias | Lotes con costo propio y FIFO por unidad | Entradas/ajustes sueltos, sin lote ni costo histórico | V11 crea `lotes` y `unidades_inventario`; `productos.stock_actual` queda como caché sincronizada por trigger |
| Compras | Borrador → pedido → recibido; gastos adicionales prorrateados; recepción idempotente | No existían compras | V12 crea `compras` y `compra_lineas`, con guardas SQL para impedir recepción sin lote/movimiento y edición de recibidos |
| Ventas | Variante, cliente, precio real, descuento, COGS FIFO, ganancia | Venta plana, precio sugerido, sin costo ni ganancia | V13 persiste cliente, descuento, costo y ganancia; el precio se calcula en servidor con `BigDecimal` |
| Dashboard | Valor de inventario, unidades, reposición, compras pendientes/recibidas, ventas/ganancia | Ventas diarias, ingresos de servicios, stock bajo y movimientos | `/api/resumen` y `/api/dashboard` ampliados sin cambiar el contrato anterior |
| Concurrencia | Bloqueo por variante/lote, deduplicación por clave | Bloqueo por producto y clave de idempotencia | Se conserva el bloqueo por producto y se añade `FOR UPDATE` sobre variantes y lotes en FIFO |
| Eventos | Publicación desacoplada | Outbox `VentaRegistrada` v1 | Contrato v1 intacto; costos y ganancia viven en tablas propias, no en el payload |

Elementos **no adaptados** porque no son reglas de negocio de Proaula: Supabase/RLS,
Auth externa, Finance vía `postMessage`, saludos/temas y el servidor local que invoca
`psql`.

## Decisiones

1. Una sola API Spring Boot y una sola PostgreSQL compartida; Vue en `movil/` y
   Thymeleaf siguen consumiendo el mismo backend.
2. Sin Supabase, sin otro despliegue de frontend y sin servicios nuevos para Bryan o Lewis.
3. V10 no se renombra ni se modifica. Se añaden V11, V12, V13 y V14. V14 refuerza
   `chk_venta_totales` sin reescribir V13, que ya estaba aplicada en la base compartida.
4. Los lotes son la fuente de verdad de existencias; `stock_actual` se sincroniza
   automáticamente para no romper dashboard, filtros ni plantillas actuales.
5. Guardar o marcar una compra como pedido nunca aumenta stock. Solo la recepción
   confirmada crea lotes, unidades y movimientos; reintentos y recepciones
   concurrentes no duplican entradas.
6. El Evento outbox v1 sigue publicando solamente `eventId`, `eventType`,
   `schemaVersion`, `occurredAt`, `ventaId`, totales y `moneda` COP.
7. Los DTOs antiguos conservan constructores de compatibilidad para clientes
   Vue/Thymeleaf ya existentes. El escritorio amplió sus formularios sin llamar a
   la API REST: convierte los datos a los mismos DTOs que valida el servicio de
   negocio. El formulario de venta bloquea el botón de envío para impedir
   reenvíos mientras espera respuesta.
8. La aplicación móvil Vue expone las cuatro etapas funcionales en este orden:
   variantes y lotes, compras y recepción, ventas con precio real y descuento,
   y resumen/historial. El carrito conserva la clave de idempotencia y congela
   el primer payload ante fallos de red inciertos.
9. El escritorio Thymeleaf recibe las mismas tres capacidades (variantes,
   compras/recepción y ventas con precio real) a través de `TiendaService` y
   `VentaService`. No hay lógica de negocio duplicada ni una segunda API.

## Estado de la verificación

- `mvnw.cmd -B -ntp verify` con Java 21 y 14 migraciones: **69 pruebas, 0 fallos,
  0 errores** (PostgreSQL real vía Testcontainers), incluidas 8 pruebas de
  variantes, compras, recepción idempotente (secuencial y concurrente), FIFO,
  costos, ganancia, unidades, stock negativo e idempotencia heredada. El
  `repackage` falló una vez porque el JAR estaba en uso por la API en ejecución;
  se detuvo ese proceso y el `verify` final terminó con `BUILD SUCCESS`.
- Cierre final: `scripts/compilar-integrado.ps1` ejecutado sin omitir la
  instalación ni las pruebas terminó con `BUILD SUCCESS`, 69 pruebas Java y
  52 pruebas Vitest, 0 fallos. La API se reinició sola con correo desactivado
  y `/actuator/health` volvió a responder `UP`.
- Se corrigió el hash de idempotencia: las ventas nuevas usan `v2`, pero los reintentos
  con claves de ventas heredadas también aceptan el hash `v1` anterior, evitando
  conflictos falsos al migrar datos reales.
- Respaldo lógico nuevo: `local-dev/backups/antes-v11-v13-20261124-211640.dump`,
  validado con `pg_restore -l`.
- Recuperación comprobada en contenedor efímero `ultimashop-restaura-test`:
  versión Flyway 9, 9 productos, 4 servicios, 8 ventas y 17 movimientos.
- La base compartida `ultimashop_dev` estaba en Flyway 9 antes del primer reinicio;
  por tanto V10 se aplicó junto con V11–V13. Esto corrige la suposición previa de
  que V10 ya estaba aplicada allí.
- Reinicio final de la API verificado en `http://localhost:8090`: `/actuator/health`
  responde `UP` y Flyway quedó en V14. La migración conservó los 9 productos y los
  4 servicios originales y generó 9 variantes y 8 lotes a partir del stock previo.
- V13 se restauró a su contenido original después de detectar un desajuste de
  checksum; el refuerzo de total no negativo se aplicó en V14, sin `flyway repair`.
- El build Vue se integró con `scripts/compilar-movil.ps1`: 52 pruebas `npm test`
  aprobadas, `npm run build` correcto y bundle servido por Spring Boot en
  `/movil/`. En la compilación integrada final los assets son
  `index-KZMTtBuY.js` e `index-DcjX0pem.css`; coinciden en el HTML servido, en
  `api/src/main/resources/static/movil/index.html` y dentro del JAR. Los nombres
  `index-CfQXzhFO.js`/`index-fRo0Armk.css` corresponden a una ejecución anterior.
- Se corrigió que `/compras/{id}` devolviera `500` cuando el id no existe: ahora
  `TiendaService.compra()` lanza `TiendaException.noEncontrado` y el controlador
  redirige al listado con un mensaje. También se enlazó el SVG de icono existente en
  el layout del escritorio para eliminar el `404` de `/favicon.ico`.
- Comprobación funcional final con sesión ADMIN real (`demo_parcial`) en el
  escritorio, usando los mismos servicios de negocio que la móvil:
  - Compra #1: borrador con 3 × DEMO-CAFE a 14 COP y 300 COP adicionales; se editó
    a 4 unidades, se marcó como pedido sin cambiar stock (4 uds., valor 50 COP),
    se canceló el diálogo de recepción y luego se recibió: stock 8 uds., valor
    406 COP, unidades disponibles 40 → 44 y compras recibidas 0 → 1. Un segundo
    `POST /compras/1/recepcion` no creó otro lote ni otro movimiento.
  - Venta #9: 2 uds. de QA-MOVIL a 3.000 COP por unidad, descuento 500 COP,
    cliente y referencia. Total calculado por el servidor 5.500 COP, costo FIFO
    2.000 COP y ganancia 3.500 COP; stock 3 → 1, valor de inventario −2.000 COP.
    El botón mostró «Registrando venta…» y quedó deshabilitado; un reintento con la
    misma clave devolvió la venta #9 sin duplicarla. Un precio negativo mostró
    «El precio cobrado no puede ser negativo.» junto al campo y conservó los datos.
  - El evento de outbox de la venta #9 conserva `VentaRegistrada` v1 con importes
    como cadenas decimales (`total: "5500.00"`, `totalProductos: "6000.00"`,
    `totalServicios: "0"`, `moneda: "COP"`).
- Comprobación cruzada móvil ↔ escritorio con la misma sesión: ambos muestran
  compra #1 por 356 COP en estado `RECIBIDO`, venta #9 por 5.500 COP, variante
  DEMO-CAFE con 8 uds. y QA-MOVIL con 1 ud., valor de inventario 2.477.458,50 COP,
  42 unidades disponibles y 19 movimientos (entrada de compra y salida de venta
  incluidas). Los indicadores coinciden entre `/dashboard`, `/movil/#/inicio`,
  `/api/resumen` y el detalle de venta.
- Evidencia funcional anterior: `verificacion-escritorio-movil.json` y sus
  14 capturas (9 de escritorio y 5 de móvil), generadas con sesión real.
  No hay desbordes horizontales ni errores de consola en ese registro.
- Estado comprobado por SQL antes de las capturas de modales: 9 productos,
  4 servicios, 9 ventas, 19 movimientos, 9 variantes, 9 lotes, 1 compra recibida,
  0 unidades con serial y 9 eventos outbox. Los datos anteriores se conservaron;
  los registros nuevos son ficticios. Después de las capturas existe además la
  compra pendiente #2 usada como evidencia; no se recibió, por lo que no cambió
  stock ni generó movimientos. La prueba de venta incierta se interceptó antes
  del servidor y no creó ventas ni eventos.

## Ventanas flotantes: verificación final

`scripts/capture-evidencias-modales.mjs` abre cada formulario en una ventana
flotante real, captura la imagen y registra medidas en
`docs/evidencias/verificacion-modales.json`. Se ejecuta con sesión ADMIN real
leída de `local-dev/.env.demo`; las credenciales no se imprimen.

- **14 ventanas abiertas correctamente, 0 sin abrir, 0 errores inesperados.**
  Las 20 capturas incluyen producto, variante, compra, venta, servicio,
  movimiento, recepción, usuario, las dos vistas de escritorio para venta,
  el detalle previo a movimiento/recepción y la protección de venta incierta.
- Móvil a 390 × 844: foco en el primer campo, Tab queda dentro del diálogo,
  Escape pide confirmación si hay cambios, el pie de acciones es visible y no
  hay desbordamiento horizontal. Las ventanas anidadas de movimiento y recepción
  se capturan después de llegar al final del detalle.
- Escritorio a 1440 × 1000: el `<dialog>` general carga el formulario en un
  `iframe` del mismo origen, con foco, Escape y bloqueo de scroll.
- Se corrigieron dos fallos encontrados por la propia evidencia:
  1. `ModalDialog.vue` no enlazaba la referencia al `<dialog>`, así que
     `showModal()` nunca se invocaba. Se añadió `ref="dialogo"` y foco inicial.
  2. Spring bloqueaba los `iframe` con `X-Frame-Options: DENY`. Se configuró
     `SAMEORIGIN` y se añadió una prueba que verifica el encabezado. Sin este
     cambio las ventanas de escritorio aparecían vacías.
- Venta enviada con resultado incierto: se interceptó el `POST /api/ventas`
  antes del servidor (`net::ERR_FAILED`, registrado como error esperado). La
  ventana sigue abierta, la clave de idempotencia se conserva, los campos y
  «+ Nueva venta» quedan deshabilitados y Escape muestra una alerta sin cerrar.
  Solo se registró una petición; **no se creó ninguna venta**. También se corrigió
  que el diálogo nativo se cerrara al mostrar esa alerta.
- El script solo abre y cierra ventanas; no envía formularios de producto,
  variante, compra, servicio ni usuario. Reutilizó la compra pendiente #2 para
  mostrar la recepción, sin recibirla: no cambió stock ni generó movimientos.
- Como este modelo no puede ver imágenes, se preparó la selección comentada en
  `docs/evidencias/REVISION_VISUAL_JEAN.md`. Las capturas y esa guía se mostraron
  en el panel de revisión para que Jean las inspeccione; **la revisión visual
  humana sigue pendiente** y no se sustituyó por medidas del DOM.

## Permisos del OPERADOR

`OperadorPermisosIntegracionTest` usa PostgreSQL real (Testcontainers), inicia
sesión con un OPERADOR ficticio y comprueba:

- Consulta de productos, variantes, compras, servicios, movimientos, dashboard
  y resumen (`200`), además del formulario de venta.
- **Venta ficticia registrada** en la base de prueba: 2 productos × $10 y
  1 servicio × $20, total $40 calculado por el servidor.
- Bloqueo (`403`) de alta de productos, variantes, compras, servicios, entradas,
  ajustes, invitaciones y cambio de estado de usuarios, tanto en REST como en
  las rutas de escritorio.
- Las pantallas de escritorio no muestran los botones de administración (nuevo
  producto/variante/servicio/compra, entradas, ajustes, recepción), pero sí
  «Historial», «Ver lotes» y «Nueva venta».

La prueba detectó dos defectos que ya están corregidos:

1. `GET /variantes/nueva` y `GET /compras/nueva` respondían `200` al OPERADOR
   porque una regla GET con comodín autorizaba todas las rutas de un segmento.
   Se añadieron reglas explícitas de ADMIN antes de esa regla en `SecurityConfig`.
2. Las plantillas de escritorio mostraban botones de administración al OPERADOR
   que luego terminaban en `403`. Se ocultaron con `sec:authorize="hasRole('ADMIN')"`
   en inventario, variantes, servicios y compras (listado y detalle).

## Correo e invitaciones

- Precedencia configurada: sesión explícita > `local-dev/.env.brevo` >
  `MAIL_ENABLED=false`. En la sesión actual el envío está desactivado.
- Contrato REST de la SPA bajo `/api/usuarios/**`, restringido a `ADMIN`:
  listado, invitación, reenvío y cambio de estado. `UsuarioApiIntegracionTest`
  añade 3 pruebas: sin sesión da 401, OPERADOR da 403, y con ADMIN se listan
  usuarios, se invita con `enviado=false`, se reenvía y una cuenta pendiente no
  se activa cambiando solo su estado.
- `UsuariosCorreoIntegracionTest` cubre invitación, GET/POST de activación,
  token vencido, reutilizado, reemplazado por reenvío y consumo concurrente,
  además de que el token plano nunca se guarda en la base.
- Un `2xx` de Brevo significa únicamente «solicitud aceptada por Brevo», nunca
  entrega, activación ni login. No se afirma entrega sin revisar el buzón.

### Estado real de la invitación de demostración

- Jean autorizó la dirección `jean.galvismiranda@unicolombo.edu.co` y la creación
  de un OPERADOR de demostración, e indicó que abrirá el enlace **en este PC**;
  por eso `APP_BASE_URL=http://localhost:8090` es correcto y no se usaría
  `localhost` desde otro equipo.
- `scripts/invitar-operador-demo.mjs` creó la cuenta ficticia **#5**, rol
  `OPERADOR`, `activo=false`, `correo_verificado=false`. No se imprimieron
  credenciales, tokens ni enlaces; la contraseña inicial es inaccesible.
- El primer intento devolvió `200` del endpoint, pero `enviado=false`: Brevo
  rechazó la solicitud con **HTTP 401** (clave no aceptada). El servidor solo
  registró «Invitación registrada sin confirmación de entrega».
  **No hay evidencia de correo entregado, buzón revisado, activación ni login.**
- El archivo `local-dev/.env.brevo` conserva `MAIL_ENABLED=false`. El envío se
  habilitó únicamente en la sesión del proceso que intentó el envío; la API
  actual está arrancada con la configuración desactivada por defecto.
- Jean debe reemplazar `BREVO_API_KEY` en `local-dev/.env.brevo` sin pegarla en
  el chat. Después se ejecutará `scripts/reenviar-invitacion-demo.mjs`, que
  reenvía a la cuenta #5 sin crear otra cuenta; el reenvío invalida el token
  anterior. El guion está listo, pero **no se ha ejecutado**.
- Para el recorrido completo faltan, en este orden: solicitud aceptada por
  Brevo, recepción confirmada por Jean en el buzón, apertura del enlace,
  establecimiento de contraseña e inicio de sesión. Cada resultado se registrará
  por separado; un `2xx` de Brevo no probará la recepción.

## Pendiente

- Revisión visual humana de las 20 capturas; la selección y la guía están en
  `docs/evidencias/REVISION_VISUAL_JEAN.md` y fueron mostradas en el panel de
  revisión. Las mediciones DOM no sustituyen esta revisión.
- Prueba pendiente para Jean: con **teclado físico**, Tab, Shift+Tab y Escape;
  en **celular real**, abrir el teclado virtual, recorrer el formulario,
  comprobar campos y botones accesibles, desplazamiento y cierre seguro sin
  perder datos. Las instrucciones están en `REVISION_VISUAL_JEAN.md`.
  Aquí solo se emularon eventos de Edge headless a 390 × 844.
- Brevo rechazó la clave actual con HTTP 401. Falta que Jean actualice
  `BREVO_API_KEY`, confirme la recepción en el buzón, active la cuenta #5 con el
  enlace real y complete el login. Hasta entonces no se afirma entrega.
- La cuenta OPERADOR #5 está creada pero inactiva; no hay credenciales de
  `qa_integracion_operador` y no se crearon ni restablecieron otras cuentas.
  Los permisos están probados con un OPERADOR ficticio en PostgreSQL de prueba
  y con inicio de sesión real; falta reproducirlos en la interfaz con la cuenta
  #5 cuando Jean complete la activación.
- Opcional: el reintento de recepción es idempotente pero muestra el mismo mensaje
  que la primera recepción; se puede distinguir con un texto «ya estaba recibida».
- Coordinar con Lewis la numeración de migraciones antes de fusionar: sus tests
  ejecutan todas las migraciones de `api/`.
- Sin commit, push, publicación ni despliegue.
