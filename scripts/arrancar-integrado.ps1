# Arranca la API integrada contra la base existente de ultimashop-local-dev.
# No crea ni cambia usuarios: APP_ADMIN_* no se define y la base se conserva.
# No muestra credenciales. El correo queda desactivado salvo configuracion local explicita.
param([string]$JavaHome = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot')
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$contenedor = 'ultimashop-local-dev-postgres'
$valores = @{}
$archivoEnv = Join-Path $raiz 'local-dev\.env'
if (Test-Path -LiteralPath $archivoEnv) {
    Get-Content -LiteralPath $archivoEnv | Where-Object {
        $_ -and -not $_.StartsWith('#') -and $_ -match '^\s*([^=]+)=(.*)$'
    } | ForEach-Object { $valores[$Matches[1]] = $Matches[2] }
}

# Lee la configuracion privada de correo sin imprimir valores. Solo claves conocidas.
function Leer-ConfigCorreo {
    $archivoBrevo = Join-Path $raiz 'local-dev\.env.brevo'
    $config = @{}
    if (-not (Test-Path -LiteralPath $archivoBrevo)) { return $config }
    $permitidas = @('BREVO_API_KEY', 'BREVO_API_URL', 'MAIL_FROM_EMAIL',
                    'MAIL_FROM_NAME', 'APP_BASE_URL', 'MAIL_ENABLED')
    foreach ($linea in (Get-Content -LiteralPath $archivoBrevo)) {
        if ([string]::IsNullOrWhiteSpace($linea)) { continue }
        if ($linea.TrimStart().StartsWith('#')) { continue }
        if ($linea -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { continue }
        $clave = $Matches[1]
        if ($clave -notin $permitidas) { continue }
        $valor = $Matches[2]
        if ($valor.Length -ge 2 -and
            (($valor.StartsWith('"') -and $valor.EndsWith('"')) -or
             ($valor.StartsWith("'") -and $valor.EndsWith("'")))) {
            $valor = $valor.Substring(1, $valor.Length - 2)
        }
        $config[$clave] = $valor
    }
    return $config
}

# Precedencia: valor explicito de la sesion, luego .env.brevo, luego el default.
function Obtener-ValorCorreo {
    param([string]$Clave, [hashtable]$Config, [string]$ValorPorDefecto = '')
    $deSesion = [System.Environment]::GetEnvironmentVariable($Clave, 'Process')
    if (-not [string]::IsNullOrWhiteSpace($deSesion)) { return $deSesion }
    if ($Config.ContainsKey($Clave) -and -not [string]::IsNullOrWhiteSpace($Config[$Clave])) {
        return $Config[$Clave]
    }
    return $ValorPorDefecto
}

# local-dev/.env tiene DB_* vacios: se reutiliza la configuracion del contenedor
# existente sin imprimirla. Nunca se crea otro volumen ni se cambia la contraseña.
foreach ($clave in @('DB_NAME', 'DB_USER', 'DB_PASSWORD')) {
    if (-not $valores.ContainsKey($clave) -or [string]::IsNullOrWhiteSpace($valores[$clave])) {
        $crudo = docker inspect $contenedor --format '{{json .Config.Env}}'
        if ($LASTEXITCODE -ne 0) { throw "No se pudo leer la configuracion de $contenedor" }
        $entorno = @{}
        foreach ($entrada in ($crudo | ConvertFrom-Json)) {
            $partes = $entrada -split '=', 2
            $entorno[$partes[0]] = $partes[1]
        }
        $equivalente = @{ DB_NAME = 'POSTGRES_DB'; DB_USER = 'POSTGRES_USER'; DB_PASSWORD = 'POSTGRES_PASSWORD' }
        $valor = $entorno[$equivalente[$clave]]
        if ([string]::IsNullOrWhiteSpace($valor)) { throw "Falta $clave en local-dev/.env y en $contenedor" }
        $valores[$clave] = $valor
    }
}

$estado = docker inspect $contenedor --format '{{.State.Status}}'
if ($LASTEXITCODE -ne 0) { throw "No se encontro el contenedor $contenedor" }
if ($estado -ne 'running') {
    docker start $contenedor | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo iniciar $contenedor" }
}
$sano = ''
for ($intento = 0; $intento -lt 30; $intento++) {
    $sano = docker inspect $contenedor --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}sin-healthcheck{{end}}'
    if ($sano -eq 'healthy' -or $sano -eq 'sin-healthcheck') { break }
    Start-Sleep -Seconds 1
}
if ($sano -ne 'healthy' -and $sano -ne 'sin-healthcheck') { throw "PostgreSQL no esta saludable: $sano" }

$env:DB_URL = 'jdbc:postgresql://localhost:5432/' + $valores['DB_NAME']
$env:DB_USER = $valores['DB_USER']
$env:DB_PASSWORD = $valores['DB_PASSWORD']
$env:SERVER_PORT = '8090'
$configCorreo = Leer-ConfigCorreo
$env:APP_BASE_URL = Obtener-ValorCorreo 'APP_BASE_URL' $configCorreo 'http://localhost:8090'
$mailHabilitado = (Obtener-ValorCorreo 'MAIL_ENABLED' $configCorreo 'false') -match '^(?i:true|1|si|sí|yes)$'
$env:MAIL_ENABLED = if ($mailHabilitado) { 'true' } else { 'false' }
$env:BREVO_API_URL = Obtener-ValorCorreo 'BREVO_API_URL' $configCorreo 'https://api.brevo.com/v3/smtp/email'
$env:BREVO_API_KEY = Obtener-ValorCorreo 'BREVO_API_KEY' $configCorreo ''
$env:MAIL_FROM_EMAIL = Obtener-ValorCorreo 'MAIL_FROM_EMAIL' $configCorreo ''
$env:MAIL_FROM_NAME = Obtener-ValorCorreo 'MAIL_FROM_NAME' $configCorreo 'Ultima Shop'
$env:COOKIE_SECURE = 'false'
$env:ULTIMASHOP_DASHBOARD_FUENTE = 'tablas'
# APP_ADMIN_* NO se define: la inicializacion no crea usuarios nuevos.

$jar = Join-Path $raiz 'api\target\ultima-shop-api-0.0.1-SNAPSHOT.jar'
if (-not (Test-Path -LiteralPath $jar)) { throw "Compila primero con scripts\\compilar-integrado.ps1: $jar" }

Write-Output 'Base: ultimashop_dev en localhost:5432 (volumen ultimashop-local-dev-postgres-data).'
Write-Output "Correo: $(if ($env:MAIL_ENABLED -eq 'true') { 'habilitado' } else { 'desactivado' }) | APP_BASE_URL=$env:APP_BASE_URL"
$java = Join-Path $JavaHome 'bin\java.exe'
if (-not (Test-Path -LiteralPath $java)) { throw "No se encontro Java 21 en $JavaHome" }
Write-Output 'API integrada: http://localhost:8090  |  Vue: http://localhost:8090/movil/'
& $java -jar $jar
