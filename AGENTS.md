# Ultima Shop

Gestor web de inventario, ventas y servicios para emprendedores. Proyecto académico del taller DevOps y Proaula. No es una tienda en línea.

## Equipo y límites
- Jean Galvis: api/, interfaz, PostgreSQL, migraciones comerciales y outbox. Su PC ejecuta y proyecta la demostración.
- Bryan Pedroza: Gitea, Docker, Compose, CI/CD, Render e integración del entorno. Reservar infra/ para su trabajo.
- Lewis: worker/ Java, publicador outbox, RabbitMQ, comprobantes y resumen asíncrono del dashboard.
- No implementar la parte de Bryan o Lewis salvo solicitud expresa. No borrar ni reorganizar archivos existentes sin revisar.

## Base técnica
Java 21, Spring Boot, Maven y PostgreSQL. Elegir una versión estable compatible de Spring Boot consultando documentación oficial y registrar la elegida. Maven Wrapper para reproducibilidad. Aplicación modular; no cinco microservicios.
Arquitectura real autorizada: una sola API REST Spring Boot y una sola PostgreSQL compartidas por dos interfaces. La web usa Thymeleaf con CSS/JavaScript locales dentro de api/. La interfaz móvil es una SPA Vue+TypeScript en `movil/`, desarrollada con Vite en el puerto 5174 y servida en producción por Spring Boot desde `/movil/` sin despliegue separado. El build Vue se copia a `api/src/main/resources/static/movil/`; ver `docs/GUIA_INTEGRACION_MOVIL.md`. No crear otra API, otra base de datos ni un frontend publicado por separado.

## Módulos
Dashboard: ventas diarias, ingresos de servicios, stock bajo y actividad reciente.
Ventas: productos y servicios, total calculado por servidor e historial.
Inventario: costo, precio, existencias y stock mínimo; entradas y ajustes con motivo.
Servicios: nombre, precio fijo y activo; su prestación se registra en ventas. No consumen productos inicialmente.
Movimientos: entradas, salidas y ajustes con fecha, cantidad y motivo.
Un negocio y datos ficticios inicialmente. Fuera de alcance inicial: pagos, facturación electrónica legal, agendas, múltiples negocios y anulaciones. No publicar con datos reales sin autenticación y permisos.

## Consistencia y API
Confirmar venta, descontar existencias, registrar salida y guardar evento outbox en una transacción PostgreSQL. Controlar concurrencia para impedir stock negativo. Dinero con BigDecimal; productos con cantidades enteras positivas. Calcular precios/totales en servidor. Venta confirmada inmutable inicialmente; no borrar productos referenciados, desactivarlos.
Rutas base: /api/productos, /api/servicios, /api/ventas, /api/movimientos, /api/dashboard, /api/ventas/{id}/comprobante y /actuator/health.
No implementar todas las rutas antes de acordar sus contratos.

## Acuerdo con Lewis
Jean define y guarda outbox; Lewis implementa su publicación. VentaRegistrada v1 contiene eventId UUID, eventType, schemaVersion, occurredAt UTC, ventaId, total, totalProductos, totalServicios y moneda COP. Importes como cadenas decimales. Acordar esquema definitivo antes de consumidores.
Exchange topic ultima.events, clave venta.registrada, colas durables ultima.comprobantes y ultima.dashboard. El worker no descuenta stock. Resumen del dashboard eventual; tablas operativas entregan alertas y movimientos.
Cada consumidor deduplica por (consumerName, eventId). Coordinar números de migración entre Jean y Lewis.

## Forma de trabajo
Trabajar por actividades pequeñas, comprobables y solicitadas. Explicar archivos cambiados, comandos, pruebas y pendientes. No inventar ejecuciones exitosas.
No instalar herramientas globales, sobrescribir configuración del PC o cambiar JAVA_HOME permanentemente sin indicarlo y solicitar aprobación. Se permite proponer configuración temporal por sesión.
No guardar secretos en Git. Configurar PostgreSQL por variables de entorno; incluir ejemplos sin credenciales reales. Usar Flyway; no ddl-auto=update para gestionar el esquema.
Pruebas de transacciones/concurrencia deben usar PostgreSQL real o Testcontainers, no afirmar equivalencia con H2. Si no hay Docker/PostgreSQL disponibles, informar el bloqueo y avanzar con compilación y comprobaciones independientes.
No inicializar remoto, publicar, desplegar ni hacer push sin instrucción. No usar autoaprobación general.
