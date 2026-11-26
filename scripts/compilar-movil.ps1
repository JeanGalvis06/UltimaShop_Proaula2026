# Compila la app Vue y copia dist/ a los recursos estaticos de la API.
# El destino es generado y esta ignorado por Git; no toca outras plantillas ni recursos.
param([switch]$SinInstalar)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$movil = Join-Path $raiz 'movil'
$relativo = 'api\src\main\resources\static\movil'
$destino = [System.IO.Path]::GetFullPath((Join-Path $raiz $relativo))
$esperado = [System.IO.Path]::GetFullPath((Join-Path $raiz 'api\src\main\resources\static\movil'))
if ($destino -ne $esperado) { throw "Ruta de destino inesperada: $destino" }
if (-not $destino.StartsWith([System.IO.Path]::GetFullPath($raiz) + [System.IO.Path]::DirectorySeparatorChar)) {
    throw 'El destino queda fuera del repositorio; no se borra nada.'
}

$prefijoAnterior = [System.Environment]::GetEnvironmentVariable('VITE_API_PREFIX', 'Process')
try {
    # Produccion: mismo origen, sin prefijo /backend. No se escribe en .env ni en Git.
    [System.Environment]::SetEnvironmentVariable('VITE_API_PREFIX', '', 'Process')
    Set-Location -LiteralPath $movil
    if (-not $SinInstalar) {
        npm ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci fallo.' }
    }
    npm test
    if ($LASTEXITCODE -ne 0) { throw 'npm test fallo.' }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'npm run build fallo.' }
} finally {
    [System.Environment]::SetEnvironmentVariable('VITE_API_PREFIX', $prefijoAnterior, 'Process')
}

$dist = Join-Path $movil 'dist'
if (-not (Test-Path -LiteralPath (Join-Path $dist 'index.html'))) {
    throw 'dist/index.html no existe; no se copio nada.'
}

# Se limpia SOLO el directorio generado, despues de validar su ruta.
if (Test-Path -LiteralPath $destino) { Remove-Item -LiteralPath $destino -Recurse -Force }
New-Item -ItemType Directory -Path $destino -Force | Out-Null
Copy-Item -Path (Join-Path $dist '*') -Destination $destino -Recurse -Force

Write-Output "Assets Vue copiados a $relativo"
Write-Output 'node_modules y dist no se versionan; el destino generado esta ignorado por Git.'
