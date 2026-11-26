# Evidencias finales de la interfaz móvil

Generadas contra la API real en `http://localhost:8090/movil/`, con PostgreSQL compartida `ultimashop_dev` y una sesión ADMIN iniciada en la propia aplicación. No se usó API simulada. El bundle servido en la última regeneración fue `assets/index-DSj_eVUy.js`.

Las capturas originales temporales ya no existían; se regeneraron el 2026-11-24 directamente en esta carpeta permanente.

## Archivos

| Sección | 390 × 844 | Escritorio 1440 × 900 |
|---|---|---|
| Inicio | `inicio-390x844.png` | `inicio-1440x900.png` |
| Inventario | `inventario-390x844.png` | `inventario-1440x900.png` |
| Ventas | `ventas-390x844.png` | `ventas-1440x900.png` |
| Servicios | `servicios-390x844.png` | `servicios-1440x900.png` |
| Historial | `historial-390x844.png` | `historial-1440x900.png` |
| Crear producto | `crear-producto-390x844.png` | `crear-producto-1440x900.png` |
| Ventas sin UUID (regenerada) | `ventas-390x844.png` | `ventas-1440x900.png` |
| Formulario al final (Existencias y botones) | `formulario-existencias-390x844.png` | `formulario-existencias-1440x900.png` |

Ruta absoluta: `C:\Jean_Project\Proaula_2026\docs\evidencias\movil-validacion-final\`.

## Comprobaciones programáticas

- En las 12 vistas originales: `scrollWidth == clientWidth` (390/390 y 1440/1440), 0 elementos fuera del viewport, 5 enlaces de navegación visibles, títulos y botones presentes. «Crear producto» mostró 14 campos.
- Tras simplificar el historial: 8 filas, texto visible `Venta #8 · 24/11/2026 · Demostracion Parcial · $ 960.000 · Ver detalle →`, sin UUID detectable en el texto visible, en ambos tamaños.
- Con el formulario desplazado hasta el final: fieldset «Existencias», tres campos, mensaje de error duplicado y botones «Guardar producto» / «Cancelar» medidos. **0 solapamientos con la navegación inferior**; el error, cuando está visible en la parte superior, tampoco se solapa. `scrollWidth == clientWidth` en ambos tamaños.

## Comportamiento con teclado

No hay dispositivo ni emulador con teclado virtual disponible en esta sesión; solo se usó Edge headless con emulación de viewport. **No se comprobó** el comportamiento real con teclado abierto. Esa comprobación sigue pendiente en dispositivo o emulador.

## Límite de esta evidencia

Las capturas no muestran contraseñas, cookies ni tokens: se tomaron después de iniciar sesión y navegar a cada sección. **Este modelo no puede inspeccionar imágenes**, por lo que no afirma revisión visual de legibilidad, contraste ni estética. Las imágenes quedan pendientes de revisión humana; las mediciones del DOM no sustituyen esa revisión.
