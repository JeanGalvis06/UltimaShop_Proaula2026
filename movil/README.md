# Ultima Shop Móvil

App propia de Vue 3 + TypeScript para gestionar un negocio desde el móvil. Interfaz azul, gris y blanca con Dashboard, Inventario, Ventas, Servicios y Movimientos. No es Android ni una tienda pública. Usa exclusivamente datos del backend; no contiene resultados de demostración.

## Ejecutar

Requiere Node 22.12+ en la rama 22, Node 24+, o Node 26+ (validado con Node 24.14) y npm. Desde esta carpeta:

```sh
npm ci
npm run dev
```

Abrir http://localhost:5174/movil/. El puerto es estricto. Vite envía `/backend/*` a `http://127.0.0.1:8090/*` por defecto y elimina `/backend`; el destino se cambia solo con `API_PROXY_TARGET` del servidor Vite. La API integrada usa la base `ultimashop_dev` de `ultimashop-local-dev`, la misma de la web. No usa worker para obtener el dashboard: consume `/api/dashboard` real.

La configuración por defecto basta para desarrollo. `.env.example` documenta `VITE_API_PREFIX` (solo cliente) y `API_PROXY_TARGET` (solo servidor Vite, nunca se expone al navegador). No contiene secretos. No guardar credenciales en archivos del frontend.

```sh
npm test
npm run build
npm run preview
```

`build` comprueba TypeScript y genera `dist/`. `preview` sirve la compilación, **sin** proxy de desarrollo: necesita un origen con backend o configurar deliberadamente el prefijo y las políticas del servidor para ese entorno. No se deben relajar CSRF ni las cookies para solucionar una integración.

## Producción futura, mismo origen

La base de recursos es `/movil/`, con router hash (`/movil/#/ventas`). Copiar el contenido generado de `dist/` a la ubicación estática `/movil/` que prepare el responsable del backend, preservando sus subcarpetas. Esta tarea no copia ni despliega nada fuera de esta carpeta.

En producción el prefijo API es vacío por defecto: peticiones a `/api/*`, `/login` y `/logout` del mismo origen. **No compilar producción con `VITE_API_PREFIX=/backend`**. Si existe un `.env` con ese valor, quitarlo o compilar con `VITE_API_PREFIX` vacío en ese entorno. Se puede reemplazar explícitamente mediante la variable de compilación `VITE_API_PREFIX`.

El manifest y el icono SVG propios permiten agregar un acceso en navegadores compatibles. La disponibilidad del menú de instalación depende del navegador. No se registra service worker, no se cachean peticiones API y no se ofrece operación sin conexión. No hay cola de escrituras ni éxito ficticio offline.

## Sesión y seguridad

- Al abrir, `GET /api/auth/me` es la autoridad de sesión; no se asume autenticación por cookies existentes ni por HTML.
- Login: `GET /api/auth/csrf`, `POST /login` form-urlencoded con `username`, `password` y el nombre de parámetro CSRF recibido (actualmente `_csrf`), `GET /api/auth/me`, y de nuevo `GET /api/auth/csrf` para obtener el token rotado. Login y logout usan `redirect: manual`: aceptan redirecciones opacas/302 sin navegar a las páginas de destino de Spring, que podrían dar 404 en Vite. Solo `/me` acredita la sesión; no se interpreta HTML.
- El perfil contiene `id`, `username`, `nombre`, `telefono`, `rol: ADMIN | EMPRENDEDOR`. La contraseña se borra del formulario al terminar cada intento. No hay JWT, Firebase, logs de credenciales ni almacenamiento local/sessionStorage/IndexedDB.
- Todas las peticiones usan `credentials: include` y `cache: no-store`. Las mutaciones JSON llevan la cabecera `headerName: token` recibida del servidor.
- Un 401 borra el perfil y vuelve al acceso. Un 403 invalida el token y muestra la opción **Renovar seguridad**: vuelve a verificar `/me` y obtiene CSRF. El usuario debe reintentar la operación explícitamente. No hay reenvíos de credenciales ni de mutaciones automáticos.
- Logout usa `POST /logout` con CSRF y redirección manual, y confirma la invalidación mediante `/me` 401. Limpia el estado local incluso ante fallo y distingue cierre local de cierre confirmado por el servidor. Ofrece reintentar el cierre remoto.
- ADMIN administra solo usuarios y edita su perfil; no ve los módulos operativos. EMPRENDEDOR administra productos, pedidos, servicios, entradas, ajustes, movimientos y ventas, y edita su perfil; no gestiona usuarios. El backend continúa siendo la autoridad de permisos.

## Contratos revisados directamente

Se leyeron `AGENTS.md`, controladores REST, DTOs y configuración de seguridad de `C:/Jean_Project/Proaula_2026` sin modificarlos.

| Operación | Contrato |
| --- | --- |
| Productos | `GET /api/productos?q&activo&stockBajo` → array; `GET /{id}`; `POST /api/productos` y `PUT /{id}`: `codigo,nombre,descripcion,costo,precio,stockMinimo`. Creación sin stock inicial. |
| Estado producto | `PATCH /api/productos/{id}/activo`: `{activo}`; confirmación explícita. |
| Entradas / ajustes | `POST /api/productos/{id}/entradas`: `{cantidad,motivo}`; `/ajustes`: `{cantidadFinal,motivo}`. Cantidades enteras, ajuste ≥0, entrada >0; motivo hasta 300 caracteres. |
| Servicios | `GET /api/servicios?q&activo` → array; `POST /api/servicios`, `PUT /{id}`: `nombre,descripcion,precio,activo`. `codigo` es generado por backend. `PATCH /{id}/activo`: `{activo}`; confirmación explícita. |
| Ventas | `GET /api/ventas` → array; `GET /api/ventas/{id}` → detalle; `POST /api/ventas`: `{claveIdempotencia,items:[{tipo: PRODUCTO o SERVICIO,referenciaId,cantidad}]}`. No se envían precios. |
| Respuesta venta | `id,claveIdempotencia,fechaUtc,fecha,estado,total,totalProductos,totalServicios,moneda,usuarioNombre,items`; detalle: `id,tipo,referenciaId,nombre,codigo,cantidad,precioUnitario,subtotal`. |
| Movimientos | `GET /api/movimientos?productoId&tipo&desde&hasta&page&size` → **objeto paginado**, no array: `content,page,size,totalElements,totalPages`. Fechas ISO de calendario; páginas desde 0. |
| Movimiento | `id,productoId,codigoProducto,nombreProducto,tipo,cantidadAnterior,cambio,cantidadResultante,fecha,fechaLocal,motivo,usuarioNombre,ventaId`. |
| Dashboard | `GET /api/dashboard`: `zonaHoraria,ventasHoy,ingresosHoy,ingresosProductos,ingresosServicios,productosStockBajo,ultimosMovimientos,ventasRecientes`. Sin indicadores calculados ficticios. |
| Errores | `ApiError`: `timestamp,status,error,mensaje,campos`; la app muestra `mensaje` y los errores por campo. También rechaza respuestas HTML y JSON inválido. |

ProductoResponse utiliza `id,codigo,nombre,descripcion,costo,precio,stockMinimo,stockActual,activo,createdAt,updatedAt`; ServicioResponse utiliza `id,codigo,nombre,descripcion,precio,activo`.

## Venta incierta y reintentos

Cada carrito tiene un UUID generado una sola vez. Al primer envío se congela el contenido y cualquier reintento conserva el mismo UUID y el mismo cuerpo. Una petición lenta bloquea otro envío; una venta confirmada no puede reenviarse. El éxito requiere una respuesta de venta con ID, clave coincidente e items. El total estimado es orientativo; precio, stock y total definitivo pertenecen al servidor.

El carrito permanece en memoria al navegar. Si expira la sesión, se conserva la venta incierta para el mismo usuario al volver a ingresar; otro usuario recibe un carrito limpio. Logout borra ese estado y avisa antes si hay una venta incierta. Se advierte antes de abandonar un carrito enviado o cerrar/recargar la página. No hay persistencia: tras cerrar la app, revisar el historial y su clave antes de iniciar otra venta si el resultado anterior fue incierto. Los navegadores pueden omitir el aviso al cerrar; no se promete recuperación tras un cierre.

Entradas y ajustes no tienen clave idempotente en el contrato actual. Ante una respuesta de red incierta, revisar Movimientos antes de repetir; la interfaz lo indica.

## Validación

Las pruebas de `src/api.test.ts` y `src/cart.test.ts` usan transporte HTTP **simulado**: verifican la secuencia de sesión y CSRF, errores, HTML, logout, cantidades, bloqueo de envío concurrente e idempotencia. No prueban transacciones PostgreSQL ni sustituyen pruebas del backend.

Validación ejecutada el 23 de noviembre de 2026 sobre la integración: `npm ci`, `npm test` y `npm run build` correctos, con **24 pruebas Vue aprobadas**. `scripts\compilar-integrado.ps1` terminó con Maven **BUILD SUCCESS**, **43 pruebas backend** con PostgreSQL Testcontainers y Flyway hasta v9. El JAR contiene `BOOT-INF/classes/static/movil/index.html` y sus assets. Render no se ha actualizado.

La comprobación antigua a 390 px se hizo contra la base aislada de demostración móvil y **no** acredita la integración con `ultimashop_dev`. La verificación integrada real está en `docs/GUIA_INTEGRACION_MOVIL.md`: login/logout confirmados por `/me`, cinco secciones con datos de la base compartida, producto/entrada/servicio ficticios, venta mixta de $ 8.500 calculada por el servidor, stock 5→3, movimiento de salida y permisos OPERADOR. El navegador integrado no permitió cambiar el viewport de 1000×700 a 390 px; ese límite se documenta allí.

Prueba manual de integración cuando el backend local esté listo: login ADMIN/OPERADOR, validar permisos, crear producto y entrada con motivo, crear servicio, vender ambos, revisar detalle y movimientos, filtrar stock bajo, desactivar con confirmación, expirar sesión, renovar CSRF, cortar conexión durante venta y reintentar el mismo carrito, cerrar sesión. Usar cuentas y datos de desarrollo; no se incluyen credenciales.

Referencias técnicas oficiales: [Vue con TypeScript](https://vuejs.org/guide/typescript/overview), [Vite](https://vite.dev/guide/).
