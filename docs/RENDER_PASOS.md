# Render para la demostración

## Base
PostgreSQL ultimashop-db en Virginia. Usar los valores reales mostrados por Render: el nombre del servicio no garantiza el nombre interno de la base. El plan Free caduca; esta configuración es para el parcial.

## Servicio web
Crear Web Service desde JeanGalvis06/UltimaShop_Proaula2026, rama main, lenguaje Docker, región Virginia y plan elegido conscientemente (Free para la demostración si está disponible). Root Directory vacío; Dockerfile Path `infra/Dockerfile.api`; contexto raíz `.`; health `/actuator/health`.

Variables privadas del servicio:
- SERVER_PORT=10000
- DB_URL=jdbc:postgresql://HOST_INTERNO:5432/BASE_REAL?sslmode=require
- DB_USER y DB_PASSWORD: los de la base.
- APP_ADMIN_USERNAME y APP_ADMIN_PASSWORD: administrador nuevo; contraseña privada y fuerte.
- APP_ADMIN_NAME=Administrador Ultima Shop
- COOKIE_SECURE=true
- MAIL_ENABLED=false

No usar una URL `postgresql://usuario:password@host/base` directamente como DB_URL. JDBC espera `jdbc:postgresql://host:puerto/base`, con usuario y contraseña separados. El primer arranque aplica las migraciones y crea al administrador si no existe. Un despliegue posterior no restablece su contraseña.

La ruta del Dockerfile construye la aplicación desde el repositorio. No configurar Node/npm ni la carpeta de referencia ultima-store. Verificar los logs del build y después `/actuator/health` y login. No anunciar despliegue listo antes de observar salud UP.

## Eventos de la aplicación remota
Un servicio Render no puede conectarse al RabbitMQ de localhost en Windows. Para la demostración sin contratar worker/broker cloud, se puede ejecutar un worker LOCAL conectado por TLS a la base EXTERNA de Render y al broker local en un vhost separado.

1. Completar manualmente `local-dev/.env.render` con RENDER_DB_URL (JDBC EXTERNA), RENDER_DB_USER y RENDER_DB_PASSWORD. No subir ese archivo. Puede ser necesario permitir la IP de este PC en las conexiones externas de Render.
2. Esperar a que la API remota haya aplicado V9.
3. Con RabbitMQ local funcionando, ejecutar `./infra/conectar-worker-render.ps1` desde PowerShell.
4. Verificar http://localhost:8083/actuator/health.
5. En Render establecer ULTIMASHOP_DASHBOARD_FUENTE=worker y desplegar la configuración.
6. Registrar una venta remota y comprobar `/integracion`, comprobante y resumen en la URL pública.

El vhost ultimashop-render impide mezclar eventos locales y remotos con bases distintas. Este diseño requiere que el PC y Docker sigan encendidos para procesar eventos cloud; no es una solución de producción. La API remota puede guardar ventas y outbox cuando el worker está detenido, y recuperarlas al volver a iniciarlo.

Si no se configura aún el worker remoto, conservar el dashboard operativo por tablas y mostrar comprobantes como pendientes. No afirmar procesamiento RabbitMQ cloud basándose únicamente en la prueba local.
