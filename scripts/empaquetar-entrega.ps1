# Genera el ZIP de entrega desde fuentes seleccionadas, sin secretos ni artefactos.
# No modifica los originales; solo sobrescribe el ZIP indicado.
param([string]$Destino = 'entrega\ultima-shop-entrega-20261126.zip')

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$raizConBarra = $raiz + [System.IO.Path]::DirectorySeparatorChar
$destino = [System.IO.Path]::GetFullPath((Join-Path $raiz $Destino))
$fase = Join-Path $env:TEMP ('empaquetado-' + [guid]::NewGuid().ToString('N'))
$contenido = Join-Path $fase 'ultima-shop-entrega'
New-Item -ItemType Directory -Path $contenido -Force | Out-Null

function Copiar-Relativo([string]$relativo) {
    $origen = Join-Path $raiz $relativo
    if (-not (Test-Path -LiteralPath $origen -PathType Leaf)) {
        throw "Falta el archivo esperado: $relativo"
    }
    $destinoArchivo = Join-Path $contenido $relativo
    $directorio = Split-Path -Parent $destinoArchivo
    if (-not (Test-Path -LiteralPath $directorio)) {
        New-Item -ItemType Directory -Path $directorio -Force | Out-Null
    }
    Copy-Item -LiteralPath $origen -Destination $destinoArchivo -Force
}

function Agregar-Arbol([string]$relativo, [string[]]$patrones = @('*')) {
    $origen = Join-Path $raiz $relativo
    if (-not (Test-Path -LiteralPath $origen -PathType Container)) {
        throw "Falta el directorio esperado: $relativo"
    }
    Get-ChildItem -LiteralPath $origen -Recurse -File | ForEach-Object {
        $aceptado = $false
        foreach ($patron in $patrones) {
            if ($_.Name -like $patron) { $aceptado = $true; break }
        }
        if ($aceptado) {
            if (-not $_.FullName.StartsWith($raizConBarra, [System.StringComparison]::OrdinalIgnoreCase)) {
                throw "Archivo fuera del repositorio: $($_.FullName)"
            }
            $relativo = $_.FullName.Substring($raizConBarra.Length)
            $excluido = ($relativo -match '(^|[\\/])(target|node_modules|dist|\.git)([\\/]|$)') -or
                        ($relativo -match '(^|[\\/])\.env(\.|$)') -or
                        ($relativo -match '\.(log|log\.err|pid|dump)$')
            if (-not $excluido) { Copiar-Relativo $relativo }
        }
    }
}

# Arboles de codigo fuente y pruebas. Se excluyen target/, node_modules/, dist/
# y api/src/main/resources/static/movil/ por no estar en estas rutas.
Agregar-Arbol 'api/src/main/java' @('*.java')
Agregar-Arbol 'api/src/main/resources/templates' @('*.html')
Agregar-Arbol 'api/src/main/resources/static/css' @('*')
Agregar-Arbol 'api/src/main/resources/static/js' @('*')
Agregar-Arbol 'api/src/main/resources/db/migration' @('*.sql')
Agregar-Arbol 'api/src/test' @('*.java')
Agregar-Arbol 'movil/src' @('*')
Agregar-Arbol 'movil/public' @('*')
Agregar-Arbol 'scripts' @('*')
Agregar-Arbol 'infra' @('*')
Agregar-Arbol 'worker' @('*')
# Solo texto de evidencias: las capturas PNG quedan fuera del paquete.
Agregar-Arbol 'docs/evidencias' @('*.md', '*.json')
# Galería académica navegable, generada desde el código real.
Agregar-Arbol 'docs/diagramas-academicos' @('*')

$archivos = @(
    '.dockerignore', '.gitattributes', '.gitignore', '.gitea/workflows/ci.yml',
    '.github/workflows/ci.yml', 'README.md',
    'api/.env.example', 'api/.gitignore', 'api/.mvn/wrapper/maven-wrapper.properties',
    'api/mvnw', 'api/mvnw.cmd', 'api/pom.xml', 'api/README.md',
    'api/src/main/resources/application.properties',
    'docs/ADAPTACION_ULTIMA_STORE.md', 'docs/ARCHIVOS_PARA_ENTREGA.md',
    'docs/CIERRE_AUDITORIA_A01_A13.md', 'docs/ESTADO_FINAL_PARA_DOCUMENTACION.md',
    'docs/GUIA_INTEGRACION_MOVIL.md',
    'local-dev/.env.example', 'local-dev/.gitignore', 'local-dev/cargar-brevo.ps1',
    'local-dev/compose.yaml', 'local-dev/README.md',
    'movil/.env.example', 'movil/.gitignore', 'movil/index.html',
    'movil/package.json', 'movil/package-lock.json', 'movil/README.md',
    'movil/tsconfig.json', 'movil/vite.config.ts'
)
foreach ($archivo in $archivos) { Copiar-Relativo $archivo }

$lista = Get-ChildItem -LiteralPath $contenido -Recurse -File | ForEach-Object {
    $_.FullName.Substring($contenido.Length + 1).Replace('\', '/')
} | Sort-Object
# El total incluye README_ENTREGA.md y el propio manifiesto, que se escriben abajo.
$totalArchivos = $lista.Count + 2
$manifiesto = @('# Manifiesto de inclusion del paquete',
                "# Generado desde $raiz; originales intactos.",
                "# Total de archivos: $totalArchivos", '') + $lista
[System.IO.File]::WriteAllLines((Join-Path $contenido 'MANIFEST_INCLUSION.txt'),
    $manifiesto, (New-Object System.Text.UTF8Encoding($false)))

$readme = @'
# README_ENTREGA — Ultima Shop Proaula 2026

Paquete de entrega preparado el 2026-11-26. **No se hizo commit, push,
publicación ni despliegue.** Jean realiza la entrega.

Contiene fuentes, no artefactos generados. La compilación y las pruebas se
ejecutaron en el árbol de origen; **no se ejecutó una instalación limpia desde
este ZIP**, por lo que no se afirma que todos los comandos funcionen sin ajustes
en otra máquina. La verificación del paquete fue estructural (listado,
extracción y revisión de secretos).

## 1. Qué hay dentro

- Una API REST Spring Boot 3.5.16 / Java 21 con Thymeleaf, Spring Security,
  JPA y Flyway (`api/`).
- Una SPA Vue + TypeScript (`movil/`) servida por la misma API en `/movil/`;
  Vite en el puerto 5174 solo para desarrollo.
- Fuentes y configuración de ejemplo del worker (`worker/`) y de infraestructura
  (`infra/`), propiedad de Lewis y Bryan; no se modificaron en este cierre.
- PostgreSQL local de desarrollo (`local-dev/`), solo ejemplos sin secretos.
- Guiones de construcción, arranque, empaquetado, evidencia e invitación
  (`scripts/`).
- Documentación técnica, incluyendo `docs/CIERRE_AUDITORIA_A01_A13.md`,
  `docs/ESTADO_FINAL_PARA_DOCUMENTACION.md`, la galería navegable de diagramas
  en `docs/diagramas-academicos/index.html` y el manifiesto
  `MANIFEST_INCLUSION.txt`.

No se incluyen: `.git/`, `node_modules/`, `target/`, `dist/`, assets generados
`api/src/main/resources/static/movil/`, logs, temporales, perfiles de navegador,
`.env` reales, claves, contraseñas, tokens, capturas PNG ni borradores
académicos personales. Sí se incluye la galería de diagramas indicada arriba.

## 2. Requisitos

- JDK 21. Los guiones aceptan `-JavaHome "<ruta-local-al-JDK-21>"`; reemplaza la
  ruta por defecto correspondiente al PC de preparación.
- Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` y npm.
- Docker con Compose: PostgreSQL 16 local y Testcontainers de las pruebas Java.
- PowerShell en Windows, o los equivalentes `./mvnw`, `cp`, etc. en Linux/macOS.
- Opcional: Microsoft Edge para regenerar evidencias (`EDGE_PATH`).
- Opcional: clave de Brevo válida configurada **solo en local** para correo real.

Se incluyen `api/mvnw`, `api/mvnw.cmd` y
`api/.mvn/wrapper/maven-wrapper.properties`. Si el JAR del wrapper no está en la
caché del equipo, la primera ejecución lo descarga y requiere internet.

## 3. Variables (sin secretos)

Copiar las plantillas y rellenarlas solo en local:

```powershell
Copy-Item local-dev\.env.example local-dev\.env
```

| Variable | Uso | Valor de ejemplo seguro |
|---|---|---|
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | `local-dev/.env` y Compose | `ultimashop_dev` / marcadores `REEMPLAZAR_CON_VALOR_LOCAL` |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | API y worker; obligatorias | `jdbc:postgresql://localhost:5432/ultimashop_dev` |
| `APP_ADMIN_USERNAME`, `APP_ADMIN_PASSWORD`, `APP_ADMIN_NAME` | Solo primer ADMIN en base vacía | marcadores; nunca en Git |
| `SERVER_PORT` | API 8090 en el arranque integrado; worker 8082 | `8090` |
| `COOKIE_SECURE` | `false` en HTTP local; `true` tras HTTPS | `false` |
| `MAIL_ENABLED` | Habilita intentos reales de envío | `false` |
| `BREVO_API_KEY`, `BREVO_API_URL`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`, `APP_BASE_URL` | Correo; solo en sesión o `local-dev/.env.brevo` local | clave vacía; `APP_BASE_URL=http://localhost:8090` |
| `ULTIMASHOP_DASHBOARD_FUENTE` | `tablas` local; `worker` en el overlay de eventos | `tablas` |
| `VITE_API_PREFIX`, `API_PROXY_TARGET` | Vite; ver `movil/.env.example` | vacío / `http://127.0.0.1:8090` |

`scripts/arrancar-integrado.ps1` lee `local-dev/.env`; si falta, toma la
configuración del contenedor existente. No define `APP_ADMIN_*` para no crear ni
restablecer cuentas. Da prioridad a la sesión sobre el archivo de correo.

## 4. Comandos exactos

Desde la carpeta raíz extraída (`ultima-shop-entrega/`):

```powershell
Copy-Item local-dev\.env.example local-dev\.env
docker compose --env-file local-dev/.env -f local-dev/compose.yaml up -d
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\compilar-integrado.ps1 -JavaHome "C:\ruta\al\JDK-21"
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\arrancar-integrado.ps1 -JavaHome "C:\ruta\al\JDK-21"
curl.exe http://localhost:8090/actuator/health
curl.exe http://localhost:8090/movil/
```

En una base vacía, si necesitas el primer ADMIN, exporta estas tres variables en
la sesión **antes** del arranque y no las versiones:

```powershell
$env:APP_ADMIN_USERNAME = 'admin'
$env:APP_ADMIN_PASSWORD = 'REEMPLAZAR_CON_VALOR_LOCAL'
$env:APP_ADMIN_NAME = 'Admin Demo'
```

Para desarrollo Vite: `Copy-Item movil\.env.example movil\.env`, luego
`npm ci` y `npm run dev` dentro de `movil/` (http://localhost:5174).

Para revisar la documentación gráfica, abre directamente
`docs/diagramas-academicos/index.html` en el navegador; no requiere servidor,
dependencias ni conexión.

## 5. Reconstrucción de assets móviles

Los assets generados no están en el ZIP. `scripts/compilar-movil.ps1` ejecuta
`npm ci`, `npm test` y `npm run build`, valida `movil/dist/index.html` y copia el
resultado a `api/src/main/resources/static/movil/`.
`scripts/compilar-integrado.ps1` hace eso y después `./mvnw.cmd -B -ntp clean
verify`. No hay segundo frontend ni despliegue separado.

## 6. Estado verificado y limitaciones reales

- Batería Java final del 2026-11-26: **BUILD SUCCESS**, **95 pruebas, 0 fallos,
  0 errores**. Flyway aplicó V1–V19 en PostgreSQL/Testcontainers.
- SPA: **81 pruebas Vitest, 0 fallos** y build correcto. Assets:
  `index-798awtM0.js` e `index-B_CzzQZf.css`.
- Cambios incluidos: perfil con teléfono/soporte y roles ADMIN/EMPRENDEDOR,
  anulación de ventas con reversa de stock, pedidos `PERDIDO`/`ELIMINADO`,
  dashboard que excluye anuladas y galería de diagramas actualizada.
- `/actuator/health` = `UP` y `/movil/` = 200 en `http://localhost:8090` en la
  verificación integrada anterior; después de V17–V19 se recompiló el código y
  los assets, pero **no se reinició la API en este cierre**.
- Recorrido real con ADMIN: login, dashboard con `dashboard-auditado.css`,
  páginas operativas, 404 dedicado sin trazas y errores A09 con `campos.precio`.
- **Brevo/cuenta #5:** el intento previo devolvió HTTP 401 y `enviado=false`.
  Falta clave válida y confirmación explícita. No se activó manualmente.
- **Celular:** no hay revisión visual humana ni prueba con teclado virtual en un
  celular real; la emulación 390×844 no sustituye esa comprobación.
- **Worker/RabbitMQ y Render/Gitea:** fuentes incluidas; conexión real y
  despliegue no verificados aquí.
- **Migraciones:** coordinar la numeración con Lewis. Flyway validó V1–V19 en
  PostgreSQL/Testcontainers; no se usó `flyway repair`. No se borraron datos ni
  volúmenes. La base local compartida debe actualizarse al reiniciar la API.

Para regenerar este paquete: `powershell -NoProfile -ExecutionPolicy Bypass -File
.\scripts\empaquetar-entrega.ps1`.
'@
[System.IO.File]::WriteAllText((Join-Path $contenido 'README_ENTREGA.md'),
    $readme, (New-Object System.Text.UTF8Encoding($false)))

$directorioDestino = Split-Path -Parent $destino
if (-not (Test-Path -LiteralPath $directorioDestino)) {
    New-Item -ItemType Directory -Path $directorioDestino -Force | Out-Null
}
Compress-Archive -Path $contenido -DestinationPath $destino -Force
$hash = (Get-FileHash -LiteralPath $destino -Algorithm SHA256).Hash
Write-Output "ZIP: $destino"
Write-Output "ARCHIVOS=$totalArchivos"
Write-Output "SHA256=$hash"
