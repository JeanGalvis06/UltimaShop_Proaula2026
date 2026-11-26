# Compila Vue dentro de la API y ejecuta Maven verify con Java 21 temporal.
param(
    [switch]$SinInstalar,
    [string]$JavaHome = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot'
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'compilar-movil.ps1') -SinInstalar:$SinInstalar

$env:JAVA_HOME = $JavaHome
$env:PATH = "$JavaHome\bin;$env:PATH"
Set-Location -LiteralPath (Join-Path $raiz 'api')
# Maven escribe avisos (por ejemplo, Mockito) en stderr; en PowerShell 5.1 eso no
# debe abortar la compilacion. Se respeta unicamente el codigo de salida real.
$preferenciaAnterior = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
& .\mvnw.cmd -B -ntp clean verify
$codigoMaven = $LASTEXITCODE
$ErrorActionPreference = $preferenciaAnterior
if ($codigoMaven -ne 0) { throw "Maven verify fallo con codigo $codigoMaven; no se declara exito." }

$jar = Join-Path $raiz 'api\target\ultima-shop-api-0.0.1-SNAPSHOT.jar'
if (-not (Test-Path -LiteralPath $jar)) { throw "No se encontro el JAR: $jar" }
Write-Output "JAR: $jar"
Write-Output 'Compilacion integrada terminada. Sin commit, push ni despliegue.'
