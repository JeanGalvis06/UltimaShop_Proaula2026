# Archivos para entrega (preparación técnica)

Este documento prepara el contenido para entregar. **No se hizo commit, push,
publicación ni despliegue.** No incluye credenciales, tokens ni enlaces de activación.

> Nota de cierre V17–V19: este inventario es histórico. Las referencias a
> `OPERADOR` y a migraciones hasta V16 se conservan como evidencia; el estado
> vigente está en `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`.

## 1. Qué debe entregarse

### Código y configuración de la aplicación

| Ruta relativa al raíz | Contenido | Incluir |
|---|---|---|
| `api/src/main/java/` | Código Spring Boot: seguridad, inventario, servicios, ventas, movimientos, tienda, dashboard y configuración. | Sí |
| `api/src/main/resources/templates/` | Plantillas Thymeleaf del escritorio. | Sí |
| `api/src/main/resources/static/css/`, `api/src/main/resources/static/js/` | CSS/JS locales del escritorio, incluido el manejo de ventanas flotantes. | Sí |
| `api/src/main/resources/db/migration/` | Migraciones Flyway `V1__baseline.sql` … `V14__venta_total_no_negativo.sql`. | Sí, intactas |
| `api/src/main/resources/application.properties` | Configuración de la API; `ddl-auto=validate` y Flyway activo. | Sí |
| `api/pom.xml`, `api/mvnw`, `api/mvnw.cmd`, `api/.mvn/` | Maven Wrapper para reproducibilidad. | Sí |
| `api/src/test/` | Pruebas de integración Java (75 casos). | Sí |
| `movil/src/`, `movil/index.html`, `movil/package.json`, `movil/package-lock.json`, `movil/vite.config.ts`, `movil/tsconfig*.json` | SPA Vue + TypeScript; pruebas Vitest. | Sí |
| `movil/.env.example` | Nombres de variables Vite, sin secretos. | Sí |
| `scripts/compilar-movil.ps1`, `scripts/compilar-integrado.ps1`, `scripts/arrancar-integrado.ps1` | Construcción y arranque reproducibles. | Sí |
| `scripts/capture-evidencias-modales.mjs`, `scripts/capture-evidencias-reales.mjs`, `scripts/verificar-*.mjs` | Generación de evidencias; requieren Edge y sesión local. | Sí, si se quiere reproducir evidencia |
| `scripts/invitar-operador-demo.mjs`, `scripts/reenviar-invitacion-demo.mjs` | Invitación/reenvío del OPERADOR de demostración; salida sanitizada. | Sí, con `.env.demo` **fuera** del paquete |
| `local-dev/compose.yaml`, `local-dev/cargar-brevo.ps1`, `local-dev/.env.example` | PostgreSQL local y carga opcional de correo; solo ejemplos. | Sí |
| `api/.env.example` | Plantilla de variables de entorno, con marcadores. | Sí |
| `docs/ADAPTACION_ULTIMA_STORE.md`, `docs/GUIA_INTEGRACION_MOVIL.md`, `docs/evidencias/` | Documentación técnica y evidencias. Revisar las capturas antes de compartir. | Sí |
| `docs/ARCHIVOS_PARA_ENTREGA.md`, `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`, `docs/CIERRE_AUDITORIA_A01_A13.md` | Fuentes factuales para el cierre. | Sí |

`api/src/main/resources/static/movil/` es un directorio **generado e ignorado** por
Git. No debe empaquetarse: se reconstruye desde `movil/` con los guiones indicados
abajo.

### Responsabilidad de otros integrantes

- `worker/` pertenece a Lewis y `infra/` a Bryan. Se leyeron para describir el
  estado, pero **no se modificaron en esta acción** (el árbol puede contener
  cambios previos de sus responsables). Su inclusión en el paquete debe decidirla
  cada responsable.
- Los archivos académicos y diagramas que Jean y otro asistente estén preparando
  no se generaron ni se sobrescribieron aquí.

## 2. Requisitos

- JDK 21 (el guion `compilar-integrado.ps1` usa por defecto una ruta de este PC;
  acepta `-JavaHome "<ruta local al JDK 21>"`).
- Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` y npm.
- PostgreSQL 16. En local se usa el contenedor `ultimashop-local-dev-postgres`,
  definido en `local-dev/compose.yaml`.
- Docker/Docker Compose para ese contenedor y para los `Testcontainers` de las
  pruebas Java.
- Microsoft Edge solo si se desean regenerar las capturas (variable `EDGE_PATH`).
- Para correo real: clave de Brevo válida configurada **solo en local**. El valor
  por defecto de `MAIL_ENABLED` es `false`.

## 3. Arranque desde una copia limpia

Las rutas son relativas al raíz del repositorio. Los comandos de PowerShell son
ejemplos; en Linux/macOS se pueden usar los equivalentes (`./mvnw`, `cp`, etc.).

```powershell
# 1) Copiar ejemplos; rellenar valores locales sin versionarlos.
Copy-Item local-dev\.env.example local-dev\.env
# Editar local-dev/.env: DB_NAME, DB_USER, DB_PASSWORD.

# 2) PostgreSQL local (si no existe ya el contenedor/volumen).
docker compose --env-file local-dev/.env -f local-dev/compose.yaml up -d

# 3) Construir SPA y API, ejecutando todas las pruebas.
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\compilar-integrado.ps1 -JavaHome "<ruta-local-JDK-21>"

# 4) Arrancar solo la API integrada en el puerto 8090.
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\arrancar-integrado.ps1 -JavaHome "<ruta-local-JDK-21>"

# 5) Comprobación mínima.
curl.exe http://localhost:8090/actuator/health
```

`arrancar-integrado.ps1` reutiliza la configuración del contenedor existente,
fija `SERVER_PORT=8090`, `COOKIE_SECURE=false`, `ULTIMASHOP_DASHBOARD_FUENTE=tablas`
y `APP_BASE_URL=http://localhost:8090`; **no define `APP_ADMIN_*`**, para no crear
ni restablecer cuentas. En una base vacía, si se necesita el primer usuario ADMIN,
definan `APP_ADMIN_USERNAME` y `APP_ADMIN_PASSWORD` solo en la sesión del primer
arranque, siguiendo `api/.env.example`; luego no hace falta repetirlos.

Flyway aplica las migraciones desde cero y Hibernate usa `ddl-auto=validate`.
No se debe usar `flyway repair`, borrar el volumen ni reescribir migraciones ya
aplicadas.

## 4. Variables necesarias (sin secretos)

| Variable | Dónde se usa | Ejemplo seguro |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | API y worker; requeridas. Ver `api/.env.example`. | `jdbc:postgresql://localhost:5432/ultimashop_dev` / marcador `REEMPLAZAR_CON_VALOR_LOCAL` |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | `local-dev/.env` para `local-dev/compose.yaml`. | valores de ejemplo sin credenciales reales |
| `SERVER_PORT` | API (8090 en el arranque integrado); worker (8082). | `8090` |
| `COOKIE_SECURE` | `false` en HTTP local; `true` detrás de HTTPS. | `false` |
| `APP_ADMIN_USERNAME`, `APP_ADMIN_PASSWORD`, `APP_ADMIN_NAME` | Solo inicialización del primer ADMIN en base vacía. | marcadores, nunca en Git |
| `MAIL_ENABLED` | Habilita intentos de envío real. | `false` |
| `BREVO_API_KEY`, `BREVO_API_URL`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`, `APP_BASE_URL` | Correo transaccional. Solo en `local-dev/.env.brevo` local o variables de sesión. | clave vacía; `APP_BASE_URL=http://localhost:8090` |
| `INVITACION_TOKEN_HORAS`, `RECUPERACION_TOKEN_MINUTOS` | Vigencia de tokens. | `24`, `30` |
| `LOGIN_*`, `RECUPERACION_*`, `INVITACION_*`, `TRUST_PROXY_HEADERS` | Límites y proxy inverso. | valores por defecto de `application.properties` |
| `ULTIMASHOP_DASHBOARD_FUENTE` | Origen del resumen (`tablas` local; `worker` en el overlay de eventos). | `tablas` |
| `VITE_API_PREFIX`, `API_PROXY_TARGET` | SPA Vite; ver `movil/.env.example`. | vacío / `http://127.0.0.1:8090` |
| `RABBIT_HOST`, `RABBIT_PORT`, `RABBIT_USER`, `RABBIT_PASSWORD`, `PUBLICADOR_ENABLED`, `CONSUMIDORES_ENABLED` | Worker de Lewis, leído pero no modificado. | ver `worker/src/main/resources/application.properties` |

El loader `local-dev/cargar-brevo.ps1` acepta únicamente seis claves
(`BREVO_API_KEY`, `BREVO_API_URL`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`,
`APP_BASE_URL`, `MAIL_ENABLED`). Un valor ya presente en la sesión tiene
prioridad sobre el archivo; antes de reenviar hay que comprobar que no quede una
variable antigua de sesión.

## 5. Construcción de los assets móviles integrados

`scripts/compilar-movil.ps1` hace, en orden:

1. Fija `VITE_API_PREFIX=""` solo en el proceso.
2. `npm ci` (omitido solo con `-SinInstalar`).
3. `npm test` (Vitest).
4. `npm run build` (`vue-tsc --noEmit && vite build`).
5. Valida `movil/dist/index.html`.
6. Recrea `api/src/main/resources/static/movil/` y copia `dist/*` allí.

`scripts/compilar-integrado.ps1` llama a ese guion y después ejecuta
`./mvnw.cmd -B -ntp clean verify` dentro de `api/`. El JAR resultante
(`api/target/ultima-shop-api-0.0.1-SNAPSHOT.jar`) incluye la SPA en
`BOOT-INF/classes/static/movil/`, servida por Spring Boot en `/movil/`.
No hay despliegue separado ni segundo frontend.

En Docker, `infra/Dockerfile.api` realiza el mismo recorrido: compila Vue con Node 24,
copia `dist/` a `static/movil/` y luego construye la API con Java 21 (leitura;
archivo propiedad de Bryan).

## 6. Exclusiones

No empaquetar:

- `.env`, `.env.*`, claves, contraseñas, tokens, enlaces de activación ni
  `local-dev/.env.demo`, `local-dev/.env.brevo`, `local-dev/.env.gitea`,
  `local-dev/.env.render`. Sí incluir solo `*.env.example`.
- `node_modules/`, `movil/dist/`, `api/target/`, `worker/target/` y cualquier
  `target/`.
- `*.log`, `*.log.err`, `*.pid`, `*.dump`, `backups/`, `screenshots/`,
  `artifacts/`, `ultima-store/` y temporales del sistema.
- Datos personales reales. Las capturas contienen datos ficticios; aun así,
  revísalas antes de distribuirlas.

Estas exclusiones ya están reflejadas en `.gitignore`, `api/.gitignore`,
`movil/.gitignore` y `local-dev/.gitignore`.

## 7. Estado Git y cambios preparados

- **Preparados en el cierre de esta entrega:** este archivo y
  `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`. Además se mantuvieron actualizados
  `docs/ADAPTACION_ULTIMA_STORE.md` y
  `docs/evidencias/REVISION_VISUAL_JEAN.md` con resultados y pendientes reales.
- **Trabajo previo conservado:** correcciones de permisos en
  `api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java` y
  plantillas de inventario, variantes, servicios y compras; prueba
  `api/src/test/java/com/ultimashop/seguridad/OperadorPermisosIntegracionTest.java`;
  guiones de invitación/reenvío; evidencias de ventanas.
- **Archivos del equipo ajenos a esta acción:** `worker/`, `infra/` y los
  documentos académicos/diagramas que Jean y otro asistente estén escribiendo.
  No se borraron ni se reorganizaron.
- El árbol tiene muchos archivos modificados y sin seguimiento de sesiones
  anteriores. No se debe añadir todo indiscriminadamente: revisar la lista con
  `git status --short` y respetar la propiedad de cada integrante.

## 8. Estado verificado y límites

- Compilación integrada final: `BUILD SUCCESS`, **75 pruebas Java** y
  **79 pruebas Vitest**, sin fallos.
- `/actuator/health` responde `UP` en `http://localhost:8090`.
- El HTML servido en `/movil/` referencia los mismos assets que
  `api/src/main/resources/static/movil/index.html` y que el JAR:
  `index-D8jWqpPo.js` e `index-B_wWL_BY.css` en esta ejecución.
- La cuenta OPERADOR #5 sigue pendiente de activación; Brevo devolvió HTTP 401
  en el intento previo. No se reenvió ni se activó manualmente.
- No hay revisión visual humana de capturas ni prueba con celular real: quedan
  registradas como pendientes para Jean en `docs/evidencias/REVISION_VISUAL_JEAN.md`.
- No se verificó ningún despliegue en Render/Gitea ni el funcionamiento del
  worker contra RabbitMQ; lo aquí documentado corresponde al entorno local.
