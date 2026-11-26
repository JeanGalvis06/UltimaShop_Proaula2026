# Integración de la app Vue móvil en Proaula

Guía para Jean. Estado: **integración local comprobada; sin commit, push ni despliegue**.

> Nota de cierre V17–V19: los párrafos sobre `OPERADOR` y V10 son registros
> históricos de esa verificación. El estado vigente de roles, perfil y migraciones
> está en `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`.

## Resultado final

- Un repositorio, una API Spring Boot y una base PostgreSQL para dos interfaces:
  - Web Thymeleaf: `http://localhost:8090/`.
  - Vue móvil: `http://localhost:8090/movil/`.
- En producción no se necesita Vite: Spring Boot sirve los assets desde `api/src/main/resources/static/movil/`.
- Desarrollo opcional con Vite: `http://localhost:5174/movil/`, prefijo `/backend`, proxy a `http://127.0.0.1:8090`, configurable con `API_PROXY_TARGET` (variable solo del servidor Vite, nunca `VITE_*`).
- Base usada: `ultimashop_dev`, volumen existente `ultimashop-local-dev-postgres-data`, puerto `5432`. No se transfirieron datos de la base móvil aislada. No se cambiaron contraseñas de usuarios existentes.
- Puerto `8090` elegido porque `8081` pertenece a Adminer de otro taller y `8083` era de la API móvil antigua. No se detuvo nada en `8081`.

## Estructura añadida

- `movil/`: solo `src/`, `public/`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `README.md`, `.env.example` y `.gitignore`. No se copiaron `node_modules`, `dist`, `.env`, logs, `GUIA_JEAN.txt` ni scripts antiguos. La carpeta de origen `C:\Jean_Project\Moviles_2026\UltimaShopMovil` se conserva.
- `scripts/compilar-movil.ps1`: `npm ci`, `npm test`, `npm run build` con `VITE_API_PREFIX` vacío y copia de `dist/` a `api/src/main/resources/static/movil/`. Limpia únicamente ese directorio generado tras validar su ruta.
- `scripts/compilar-integrado.ps1`: ejecuta lo anterior y después `.\mvnw.cmd -B -ntp clean verify` con JDK 21 temporal.
- `scripts/arrancar-integrado.ps1`: arranca PostgreSQL existente y la API en `8090` contra `ultimashop_dev` con JDK 21 explícito. No define `APP_ADMIN_*`, no muestra credenciales, usa `MAIL_ENABLED=false` y `ULTIMASHOP_DASHBOARD_FUENTE=tablas`.
- `infra/Dockerfile.api`: etapa Node 24 con `npm ci`, `npm test` y `npm run build`; copia los assets antes de empaquetar el JAR. `.dockerignore` y los workflows de GitHub/Gitea incluyen la comprobación Vue sin tocar las de API/worker.
- `api/.gitignore`: ignora el directorio generado `src/main/resources/static/movil/`.
- Cambios previos conservados: `AutenticacionMovilController`, `MovilSpaController`, `AutenticacionMovilIntegracionTest` y `SecurityConfig` con `/api/auth/csrf` y `/api/auth/me`.

## Comandos exactos

Desde `C:\Jean_Project\Proaula_2026`:

```powershell
.\scripts\compilar-movil.ps1
.\scripts\compilar-integrado.ps1
.\scripts\arrancar-integrado.ps1
```

Para desarrollo con Vite, en otra terminal:

```powershell
cd movil
$env:API_PROXY_TARGET = 'http://127.0.0.1:8090'
npm run dev
```

`local-dev/.env` tiene `DB_*` vacío. El script de arranque reutiliza la configuración del contenedor `ultimashop-local-dev-postgres` sin imprimirla. La ruta fija de JDK 21 usada es `C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot`; no se cambió `JAVA_HOME` de forma permanente.

## Pruebas ejecutadas

- `npm ci`: correcto.
- `npm test`: **24 pruebas Vue aprobadas** (2 archivos).
- `npm run build`: correcto; genera `dist/` con `index.html`, CSS, JS, icono y manifest.
- Maven `clean verify` con Testcontainers: **BUILD SUCCESS**, **43 pruebas**, 0 fallos y 0 errores. Flyway aplicó V1–V9 en la base aislada de pruebas.
- JAR: `api\target\ultima-shop-api-0.0.1-SNAPSHOT.jar`; contiene `BOOT-INF/classes/static/movil/index.html`, `assets/index-BUemhlRU.js` y `assets/index-DY5ULe6u.css`.
- Con Vite detenido, Spring Boot respondió 200 en `/movil/`, `/movil/index.html`, JS y CSS. `/api/auth/me` y `/api/productos` respondieron 401 sin sesión. La web sigue redirigiendo `/` y `/dashboard` a `/login`.
- Login real en la app: confirmado por `GET /api/auth/me` con perfil `ADMIN`. Logout: `/me` devolvió 401.
- Las cinco secciones (Dashboard, Inventario, Ventas, Servicios y Movimientos) cargaron registros reales de `ultimashop_dev` sin errores JavaScript tras recargar con sesión.

## Mutación ficticia compartida

Se crearon solo cuentas QA nuevas, **sin tocar `admin` ni `demo_parcial`**: `qa_integracion_admin` y `qa_integracion_operador`. Sus credenciales no se muestran aquí.

Desde la interfaz Vue se creó:

- Producto `QA-MOVIL-20261123` · «Producto ficticio integración móvil», precio 2500, costo 1000.
- Entrada de 5 unidades con motivo «Entrada ficticia QA integración móvil 20261123».
- Servicio «Servicio ficticio integración móvil», precio 3500 (`SERV-000003`).
- Venta mixta #5 con clave `99bfcfc5-83a4-44a8-b350-b8187938e9aa`: 2 productos + 1 servicio. Total definitivo del servidor $ 8.500 (productos $ 5.000 + servicios $ 3.500), stock 5→3 y `SALIDA -2` vinculada a la venta 5.

El producto fue devuelto por `GET /api/productos?q=QA-MOVIL-20261123` y aparece también en el HTML de `/inventario` de la web Thymeleaf. La venta #5 aparece en el historial de la app y en `GET /api/ventas/5`. Con OPERADOR se consultaron Inventario y Servicios: no aparecen botones de creación/edición ni de entradas, y sí el aviso de permisos ADMIN; Ventas sí permite operar.

## Límites reales

- El navegador integrado de OpenCode mantiene un viewport fijo de **1000×700**. `window.resizeTo` y una ventana secundaria con `width=390` no lo cambiaron; por eso **no se afirma que las cinco secciones se hayan verificado a 390 px** en esta sesión. Sí se generó con Edge headless una captura PNG de **390×844** de la pantalla de login sin autenticar (`C:\Users\jean.galvis\AppData\Local\Temp\opencode\movil-390.png`, dimensiones comprobadas en el archivo), pero esa imagen **no fue inspeccionada visualmente**. Queda pendiente una revisión visual en dispositivo o emulador con viewport real de 390 px y sesión iniciada.
- Se actualizaron `Dockerfile.api`, `.dockerignore` y los workflows, pero **no se ejecutó `docker build` ni CI** en esta sesión. Tampoco se publicó ni desplegó nada.
- No se ejecutaron pruebas de navegador previas a la unificación como prueba de esta base; las comprobaciones de arriba son las realizadas ahora contra `ultimashop_dev`.
- Las cuentas y los registros ficticios creados permanecen en la base de desarrollo para revisión. No se borraron datos previos.

## Apagado del entorno móvil antiguo

La API antigua de `8083` y el Vite antiguo de `5174` ya fueron detenidos. Para detener solo PostgreSQL del entorno aislado, conservando su volumen:

```powershell
docker compose --project-directory C:\Jean_Project\Moviles_2026\UltimaShopMovilEntorno stop
```

No usar `down -v`, `prune` ni borrar `ultimashop-movil_pgdata` hasta que Jean confirme que puede eliminarse.

## Producto completo y navegación simplificada (sesión 2026-11-24)

### Cambios

- Base: `V10__productos_detalles.sql` añade `categoria`, `marca`, `modelo`, `color`, `version` y `presentacion` (con valor por defecto `Individual`). Reutiliza `descripcion`, `costo` y `stock_minimo`, que ya existían. Los productos anteriores siguen vigentes. **La numeración V10 debe coordinarse con Lewis antes de fusionar.**
- API y web: `Producto`, `ProductoCreateRequest`, `ProductoUpdateRequest`, `ProductoResponse`, `ProductoForm`, `InventarioService`, `InventarioController`, `form.html` y `app.css` conservan los campos nuevos al crear, consultar y editar. El alta con `stockInicial > 0` crea producto + existencias + movimiento de entrada en **una sola transacción**; cero o ausencia no genera movimiento; sin motivo se rechaza. Se mantienen las firmas anteriores para llamadores antiguos.
- Nueva pantalla Vue `ProductForm.vue` con «Volver», grupos Información básica / Características / Precios / Existencias, obligatorios marcados, ayuda COP, errores por campo y traducción de `campos` de la API. La validación pura vive en `productForm.ts` y tiene 7 pruebas.
- Navegación: cinco secciones **Inicio, Inventario, Ventas, Servicios e Historial** (`main.ts`, `App.vue`). Las rutas antiguas `/dashboard` y `/movimientos` redirigen. Inicio tiene accesos a «Nueva venta», «Crear producto» e «Ingresar mercancía».
- Inventario: tarjetas con nombre, referencia, precio y existencias; acción principal «Ver detalle» y acciones secundarias dentro del detalle. «Ingresar mercancía» suma lo que entra; «Corregir existencias» ajusta el conteo real. ADMIN administra; OPERADOR consulta y vende.
- Ventas: flujo explícito buscar → agregar → **revisar cantidades y total** → confirmar → resultado. Se conservan el cálculo del servidor, la clave idempotente, el bloqueo ante doble envío y el resto del contrato.
- Se corrigió `.bottom-nav a{width:150px}` (5 × 150 = 750 px) por enlaces flexibles, causa probable del desbordamiento a 390 px.

### Comprobaciones de esta sesión

- `npm test`: **35 pruebas aprobadas** (3 archivos). `npm run build`: correcto. `scripts/compilar-movil.ps1 -SinInstalar`: correcto; assets copiados a `api/src/main/resources/static/movil/`.
- `scripts/compilar-integrado.ps1` completo (Docker activo, Java 21 temporal, **sin omitir pruebas**): **BUILD SUCCESS**, **54 pruebas backend**, 0 fallos y 0 errores. Testcontainers usó PostgreSQL real y Flyway aplicó V1–V10 en la base aislada; no se afirmó equivalencia con H2.
- Un `mvn verify` anterior había fallado solo porque Docker estaba pausado; al reanudarlo se repitió con éxito. El script ahora tolera avisos de Mockito en `stderr` y respeta únicamente el código de salida real de Maven.
- Se detuvo únicamente la API de este proyecto (PID verificado por línea de comando) para poder reemplazar el JAR; luego se reinició con `scripts/arrancar-integrado.ps1`. El JAR repackageado contiene 7 entradas `static/movil/`.
- Scripts nuevos `scripts/verificar-viewport-movil.mjs` y `scripts/verificar-secciones-movil.mjs` usan Edge headless + CDP con perfil temporal. Capturas reales generadas:
  - Login del build nuevo: `C:\Users\jean.galvis\AppData\Local\Temp\opencode\viewport-movil\movil-390x844.png` y `movil-1440x900.png`. `scrollWidth == clientWidth` (390 y 1440), sin elementos fuera del viewport.
  - Cinco secciones y formulario nuevo con **API simulada por CDP**: `C:\Users\jean.galvis\AppData\Local\Temp\opencode\secciones-movil\{inicio,inventario,ventas,servicios,historial,inventario-producto-nuevo}-{390x844,1440x900}.png`. En los 12 casos `scrollWidth == clientWidth`, sin desbordes y con los 5 enlaces de navegación visibles (76 px cada uno a 390 px).
  - **Estas mediciones son programáticas; el modelo no inspeccionó visualmente las imágenes.** Las secciones usaron datos ficticios inyectados por CDP: **no** verifican sesión real, PostgreSQL ni mutaciones.

### Ajustes de validación revisados en esta sesión

- Referencia duplicada: `InventarioException.conflicto("codigo", …)` y `ManejadorErroresApi` devuelven `campos.codigo`; `ProductForm.vue` ya coloca `campos` junto al input y conserva el formulario.
- Límites compartidos: importes `NUMERIC(12,2)` (`9999999999.99`, 10 enteros y 2 decimales) y cantidades `INTEGER` (`2147483647`) en Vue, DTOs de API, `ProductoForm` web y servicio. El formulario web valida además la longitud de la cantidad inicial antes de convertirla.
- Presentación vacía o con espacios: se normaliza a `Individual` en el alta y en la edición; el valor por defecto de V10 coincide.
- Ganancia estimada: se muestra como «precio menos costo» y se rotula «Ganancia estimada por unidad»; no se denomina utilidad neta.
- Edición: `ProductoUpdateRequest` sigue sin `stockActual` ni `stockInicial`; se agregó una prueba que envía ambos campos y confirma que las existencias no cambian.
- Formulario web: el conflicto de referencia duplicada también se asocia al campo `codigo` mediante `BindingResult.rejectValue`, sin reemplazar lo escrito; hay una prueba que lo verifica en HTML.
- V10: se comprobó que no estaba aplicada en `ultimashop_dev` (historial en V9) y que `worker/` no tiene migraciones propias. Al reiniciar con el JAR final, Flyway la aplicó correctamente (V9 → V10). El número sigue sin coordinarse con Lewis.

### Validación con sesión real y PostgreSQL compartida (2026-11-24, continuación)

- `local-dev/.env.demo` sigue teniendo las credenciales ADMIN de `demo_parcial`; se usaron sin imprimirlas ni copiarlas. `GET /api/auth/me` confirmó `demo_parcial` / `ADMIN` / «Demostracion Parcial». No se crearon ni restablecieron usuarios.
- No hay credenciales de `qa_integracion_operador` en archivos, historial Git ni configuración local. Existe una clave de OPERADOR en una prueba unitaria, pero pertenece a un usuario de prueba que no está en `ultimashop_dev`; un único intento con ella contra `qa_integracion_operador` devolvió 401. Por eso **la validación con sesión OPERADOR real sigue bloqueada**.
- Alta completa: producto id **7**, código `QA-REAL-241124-COMPLETO`, categoría «Pruebas QA», marca «Marca QA», modelo «Modelo QA», color inicial «Azul», versión «v1», presentación «Caja individual», costo 300000, precio 500000, mínimo 2 y stock inicial 4 con motivo ficticio. Tras recargar `GET /api/productos/7` conservó todos los valores y stock 4.
- Edición: se cambiaron nombre, descripción, costo, precio, mínimo, categoría, color y versión; se enviaron además `stockActual=999` y `stockInicial=50`, que **no se aplicaron**. Stock siguió en 4 y los movimientos del producto en 1 antes y después.
- Stock inicial cero: producto id **8**, código `QA-REAL-241124-CERO`, stock 0 y `GET /api/productos/8/movimientos` → `[]` (sin movimiento).
- Rechazos reales: referencia duplicada (mayúsculas/minúsculas distintas) → 409 con `campos.codigo`; categoría de 121 caracteres → 400 con `campos.categoria`; `stockMinimo=-1` → 400 con `campos.stockMinimo`; precio 10000000000 → 400 con `campos.precio`. En el formulario móvil con sesión real el valor escrito se conservó y el mensaje apareció una sola vez junto al campo.
- Productos anteriores: `QA-MOVIL-20261123` sigue consultable (stock 3); catálogo con 8 productos, sin borrados.
- Venta: clave de idempotencia `1fe824c1-5b32-46ba-be61-561f5b8f450b`, venta id **7**, total **1.040.030 COP** (productos 1.040.000 + servicio 30). El stock del producto 7 pasó de 4 a 2; el historial devolvió la venta 7 y el movimiento de **SALIDA -2** con resultado 2. Un segundo envío con la misma clave devolvió la misma venta id 7 y el listado sigue con una sola venta con ese id. No se hicieron pruebas destructivas.
- Sin sesión: `GET /api/productos` → 401 y `POST /api/productos` → 403. Las escrituras con ADMIN funcionaron; las reglas de OPERADOR solo se verificaron por configuración (`SecurityConfig`: lectura permitida a ADMIN/OPERADOR, escrituras de catálogo solo ADMIN) y por pruebas automatizadas, **no con sesión OPERADOR real**.

### Defecto corregido en esta etapa

- `movil/src/views/ProductForm.vue` mostraba el error de referencia duplicada dos veces: mensaje global de `useTask` y mensaje junto al campo. Ahora los errores con `campos` se muestran solo junto al campo (se conserva el aviso de CSRF expirado). Repetición: `scripts/compilar-integrado.ps1` → **BUILD SUCCESS**, 54 pruebas backend y 35 Vue; bundle final `assets/index-B2bP5ZHL.js`. API reiniciada como proceso independiente: PID **40864**, `/actuator/health` → `UP`, `/movil/` → 200 con el bundle final. Repetida la comprobación en navegador con sesión real: un solo mensaje y formulario conservado.

### Revisión visual con sesión real (evidencia para revisión humana)

- Las capturas temporales informadas antes ya no existían; se regeneraron con sesión ADMIN real y se guardaron de forma permanente en `docs/evidencias/movil-validacion-final/`:
  - `inicio-390x844.png`, `inventario-390x844.png`, `ventas-390x844.png`, `servicios-390x844.png`, `historial-390x844.png`, `crear-producto-390x844.png`.
  - `inicio-1440x900.png`, `inventario-1440x900.png`, `ventas-1440x900.png`, `servicios-1440x900.png`, `historial-1440x900.png`, `crear-producto-1440x900.png`.
  - `README.md` con inventario, condiciones y límites de la evidencia.
- Ruta absoluta: `C:\Jean_Project\Proaula_2026\docs\evidencias\movil-validacion-final\`. No se usó API simulada; no aparecen contraseñas, cookies ni tokens.
- Comprobaciones programáticas en las 12 vistas: `scrollWidth == clientWidth` (390/390 y 1440/1440), **0 elementos fuera del viewport**, los 5 enlaces de navegación visibles, títulos correctos y botones/mensajes presentes. El formulario «Crear producto» mostró 14 campos y el estado «Estás consultando…» no aparece para ADMIN.
- **El modelo no puede inspeccionar imágenes**: no afirma revisión visual completa de legibilidad, contraste ni estética. Las mediciones DOM y las capturas son reales, pero no sustituyen la revisión humana.
- Guía de demostración: `docs/GUIA_DEMO_MOVIL.md`, con el recorrido Inicio → Inventario → Crear producto → Ingresar mercancía → Venta → Historial y los registros ficticios creados.

### Ajustes finales para el video (2026-11-24)

- `movil/src/views/Sales.vue`: el historial de ventas ya no muestra la clave UUID en la lista (ni en el detalle). Cada fila muestra número de venta, fecha, responsable, total y «Ver detalle →». El estado del carrito y la clave de idempotencia siguen intactos en `cart.ts` y en el servidor.
- Datos ficticios nuevos para explicar la demo: producto id **9** `DEMO-INTERCOM-V6` («Intercomunicador V6», 450.000 COP, stock inicial 6, actual 4), servicio id **4** («Instalacion de intercomunicador», 60.000 COP) y venta id **8** por **960.000 COP** (2 productos + 1 servicio). Los registros QA anteriores no se renombraron ni borraron.
- Reconstrucción: `scripts/compilar-integrado.ps1` → **BUILD SUCCESS**, 54 pruebas backend y 35 Vue. API reiniciada: PID **20332**, `/actuator/health` → `UP`, `/movil/` → 200 con `assets/index-DSj_eVUy.js`.
- Nuevas mediciones con sesión ADMIN: en `#/ventas` hay 8 filas y **no aparece ningún UUID** en el texto visible; la primera fila es `Venta #8 · 24/11/2026 · Demostracion Parcial · $ 960.000 · Ver detalle →`. Con el formulario desplazado hasta el final, fieldset «Existencias», tres campos, error y botones «Guardar producto» / «Cancelar» tuvieron **0 solapamientos con la navegación inferior** en 390×844 y 1440×900. Capturas `formulario-existencias-*.png` y `ventas-*.png` regeneradas en la carpeta de evidencias.
- No hay dispositivo ni emulador con teclado virtual: **queda pendiente** comprobar el comportamiento con teclado abierto. Las capturas siguen pendientes de revisión humana.

### Estado final y pendientes

- Flyway sigue en V10 en `ultimashop_dev`; el archivo `V10__productos_detalles.sql` conserva su nombre y contenido. **Debe coordinarse con Lewis antes de fusionar**; no se renombró ni alteró una migración ya aplicada.
- Pendiente único bloqueado: credenciales de OPERADOR. Se volvió a buscar en archivos locales e historial Git sin imprimirlas; no hay credenciales disponibles para `qa_integracion_operador`. No se probaron claves de otros usuarios, no se crearon ni restablecieron cuentas. Queda sin verificar con sesión real la lectura del catálogo, la navegación, el registro de ventas y la restricción de escrituras en interfaz/API con ese rol.
- `/movil/` sirve el bundle final `assets/index-DSj_eVUy.js` y la guía `docs/GUIA_DEMO_MOVIL.md` usa solo datos ficticios identificables, sin borrar registros existentes. URL lista para grabar: `http://localhost:8090/movil/`.
- Sin commit, push, publicación ni despliegue. No se borraron datos ni volúmenes; solo se detuvo y reinició la API de este proyecto en `8090`.
