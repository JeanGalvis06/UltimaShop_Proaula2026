# Guía exacta de demostración móvil

URL base: `http://localhost:8090/movil/`. La sesión se inicia en esa pantalla con una cuenta ADMIN local ya existente; no se documentan credenciales. Bundle verificado después de la reconstrucción: `assets/index-DSj_eVUy.js` (CSS `assets/index-BooGyJJ9.css`); `/actuator/health` → `UP`. Lista para grabar.

## Recorrido exacto para grabar

1. **Inicio** — `http://localhost:8090/movil/#/inicio`
   Mostrar tarjetas de ingresos, stock bajo y actividad reciente; pulsar «Actualizar».
2. **Inventario** — `http://localhost:8090/movil/#/inventario`
   Buscar `DEMO-INTERCOM-V6` y abrir «Ver detalle →».
3. **Crear producto** — `http://localhost:8090/movil/#/inventario/producto/nuevo`
   Desplazarse hasta «Existencias» y luego hasta «Guardar» / «Cancelar». La navegación inferior no debe tapar campos ni botones.
4. **Ingresar mercancía** — `http://localhost:8090/movil/#/inventario?ingresar=true`
   Con el producto `DEMO-INTERCOM-V6` (id 9), registrar una entrada ficticia, por ejemplo 2 unidades con motivo «Reposición demostrativa». Esta acción **no se ejecutó** al preparar la guía; queda para el video.
5. **Venta** — `http://localhost:8090/movil/#/ventas`
   Agregar 2 × `Intercomunicador V6` y 1 × `Instalacion de intercomunicador`, revisar y confirmar. El servidor calcula el total y descuenta stock.
6. **Historial**
   - Movimientos: `http://localhost:8090/movil/#/historial` (entradas, salidas y ajustes).
   - Historial de ventas: dentro de `#/ventas`, al final de la pantalla. Ahora muestra solo número de venta, fecha, responsable, total y «Ver detalle →»; la clave UUID sigue existiendo internamente pero no se muestra en la lista.

## Registros ficticios nuevos, creados y verificados

| Tipo | Identificador | Datos observables |
|---|---|---|
| Producto | id **9**, `DEMO-INTERCOM-V6` | «Intercomunicador V6»; categoría «Intercomunicadores», marca Ejeas, modelo V6, color Negro, versión Bluetooth 5.1, presentación «Caja individual»; costo 320.000 COP, precio 450.000 COP, mínimo 2; stock inicial 6 y stock actual 4 tras la venta. |
| Servicio | id **4** | «Instalacion de intercomunicador»; precio 60.000 COP; activo. |
| Venta | id **8** | 2 productos + 1 servicio; total **960.000 COP** (900.000 + 60.000); movimiento de salida -2 sobre el producto 9. La clave de idempotencia queda solo en la base y en el servidor. |

Precios y nombres son ficticios y coherentes en COP. No se renombraron ni borraron los registros QA anteriores (ids 7 y 8, `QA-MOVIL-20261123`, servicio 1 y venta 7); siguen disponibles pero no son los protagonistas del video.

## Evidencias y pendientes

- Capturas: `docs/evidencias/movil-validacion-final/`. Incluyen las vistas y el formulario desplazado hasta Existencias y botones. Pendientes de revisión humana: este modelo no puede inspeccionar imágenes; las mediciones del DOM no sustituyen la revisión visual.
- Operador: sigue pendiente por falta de credenciales locales; no se crearon ni restablecieron cuentas.
- `V10__productos_detalles.sql` conserva su nombre y contenido, ya aplicada en `ultimashop_dev`. Debe coordinarse con Lewis antes de fusionar.
