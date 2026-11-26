# Revisión visual pendiente de Jean

Este modelo no puede ver imágenes, así que **no he sustituido la revisión visual por
mediciones del DOM**. Las capturas son reales, tomadas con Edge headless y sesión
ADMIN. Ábrelas en el panel de revisión o desde el explorador de archivos.

## Selección para revisar primero

| # | Archivo | Qué comprobar |
|---|---------|---------------|
| 1 | `modal-movil-producto.png` | Formulario completo, primer campo con foco, pie de acciones visible a 390 × 844. |
| 2 | `detalle-movil-producto.png` | El detalle anterior al modal: el botón que abre la ventana sigue accesible al final. |
| 3 | `modal-movil-variante.png` | SKU, precio, mínimo y seguimiento; sin desbordamiento. |
| 4 | `modal-movil-compra.png` | Líneas, costos y botón final de guardado. |
| 5 | `detalle-movil-compra.png` | Desplazamiento hasta «Recibir mercancía». |
| 6 | `modal-movil-recepcion-abierta.png` | Confirmación flotante sobre la compra, sin ventana anidada. |
| 7 | `modal-movil-movimiento-abierta.png` | Confirmación de movimiento sobre el detalle, sin ventana anidada. |
| 8 | `modal-movil-venta.png` | Carrito, total estimado y «Confirmar venta» visibles. |
| 9 | `modal-movil-venta-resultado-incierto.png` | Clave conservada, campos deshabilitados y aviso de resultado incierto. |
| 10 | `modal-movil-servicio.png` | Nombre, precio y activo. |
| 11 | `modal-movil-usuario.png` | Invitación con correo y rol. |
| 12 | `modal-movil-descartar-cambios.png` | Confirmación al intentar cerrar con cambios. |
| 13 | `modal-escritorio-producto.png` | `<dialog>` con el formulario cargado en `iframe` del mismo origen. |
| 14 | `modal-escritorio-compra.png` | Compra dentro del modal de escritorio. |
| 15 | `modal-escritorio-recepcion.png` | Recepción dentro del modal de escritorio. |
| 16 | `modal-escritorio-venta.png` | Venta dentro del modal de escritorio. |
| 17 | `modal-escritorio-servicio.png` | Servicio dentro del modal de escritorio. |
| 18 | `modal-escritorio-variante.png` | Variante dentro del modal de escritorio. |
| 19 | `modal-escritorio-usuario.png` | Invitación dentro del modal de escritorio. |
| 20 | `modal-escritorio-dashboard-venta.png` | Venta abierta desde el dashboard. |

Todas están en `docs/evidencias/`. El registro `verificacion-modales.json` indica
14 ventanas abiertas, 0 sin abrir y 1 error inducido por la prueba de red.

## Qué mirar en cada una

- Que el formulario esté **completo** y que el botón final (Guardar / Confirmar /
  Registrar / Invitar) se pueda alcanzar haciendo scroll dentro de la ventana.
- Que los errores aparezcan **junto al campo** y no borren lo ya escrito.
- Que no haya una ventana dentro de otra, ni navegación completa dentro del
  `iframe` que haga creer que se salió de la página.
- Que el botón de cierre y la confirmación de descarte sean claros.
- En la venta con resultado incierto: que el aviso explique que no se cierre ni
  se cree otra, y que la clave siga visible.

## Teclado físico (Jean, en el PC)

1. Abre `http://localhost:8090/movil/` e inicia sesión con tu cuenta ADMIN.
2. Abre **Ventas → + Nueva venta**. Toca el primer campo.
3. Pulsa **Tab** varias veces: el foco debe recorrer solo los controles de la
   ventana y volver al inicio; nunca debe quedar en la página de detrás.
4. Pulsa **Shift+Tab** desde el primer campo: debe seguir dentro de la ventana.
5. Escribe algo en un campo y pulsa **Escape**: debe aparecer la confirmación de
   descarte. Cancelar debe conservar lo escrito.
6. Repite en **Inventario → nuevo producto** y en **Compras → nueva compra**.

## Celular real (Jean)

1. Abre `http://<IP-de-la-PC>:8090/movil/` en el celular, en la misma Wi-Fi.
  así no usamos `localhost` desde otro equipo. En este PC sí aplica `localhost`.
2. Inicia sesión y abre cada ventana: producto, variante, compra, recepción,
   venta, servicio, movimiento e invitación de usuario.
3. Toca el primer campo para que se abra el **teclado virtual**. Recorre el
   formulario con la tecla «Siguiente» del propio teclado o tocando cada control:
   comprueba que todos los campos y el botón final sean accesibles y que el
   teclado no tape la acción al desplazarse.
4. Desplaza el contenido de la ventana hasta el final con el dedo; el pie de
   acciones debe quedar visible y no debe aparecer la página de detrás.
5. Escribe datos en un campo y cierra con el botón de cierre de la ventana (o la
   tecla de retroceso del sistema si equivale a Escape): debe aparecer la
   confirmación de descarte y, al cancelar, los datos deben seguir ahí.
6. Pulsa el botón final una sola vez: debe quedar deshabilitado mientras
   responde el servidor. Anota modelo de celular, sistema operativo y si el
   teclado virtual ofrecía «Siguiente».

## Estado de esta comprobación

**Pendiente para Jean.** Aquí no puedo ver las imágenes ni usar un celular real.
Solo se emularon 390 × 844 con eventos de teclado de Edge headless; eso no
sustituye la revisión visual ni la prueba con el teclado virtual de un celular real.
