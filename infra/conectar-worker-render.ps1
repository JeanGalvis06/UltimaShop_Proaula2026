$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
function Config($path) { $cfg=@{};foreach($line in [IO.File]::ReadAllLines($path)){if($line -match '^([^#=]+)=(.*)$'){$cfg[$Matches[1]]=$Matches[2]}};return $cfg }
$remote=Config (Join-Path $root 'local-dev/.env.render')
foreach($key in @('RENDER_DB_URL','RENDER_DB_USER','RENDER_DB_PASSWORD')){if(-not $remote[$key] -or $remote[$key] -match 'REEMPLAZAR|HOST_EXTERNO'){throw "Complete $key en el archivo privado antes de conectar."}}
if($remote.RENDER_DB_URL -notmatch '^jdbc:postgresql://' -or $remote.RENDER_DB_URL -match '//(?:localhost|127\.0\.0\.1|postgres):'){throw 'Se necesita la URL JDBC EXTERNA de Render.'}
$local=Config (Join-Path $root 'local-dev/.env')
$auth=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($local.RABBIT_USER+':'+$local.RABBIT_PASSWORD))
$headers=@{Authorization='Basic '+$auth}
Invoke-RestMethod -Uri 'http://localhost:15672/api/vhosts/ultimashop-render' -Method Put -Headers $headers -ContentType 'application/json' -Body '{}' | Out-Null
$user=[uri]::EscapeDataString($local.RABBIT_USER)
Invoke-RestMethod -Uri "http://localhost:15672/api/permissions/ultimashop-render/$user" -Method Put -Headers $headers -ContentType 'application/json' -Body '{"configure":".*","write":".*","read":".*"}' | Out-Null
Push-Location $root
try {
    docker compose --env-file local-dev/.env --env-file local-dev/.env.render -f infra/compose.worker-render.yaml config --quiet
    if($LASTEXITCODE -ne 0){throw 'Configuracion remota incompleta.'}
    docker compose --env-file local-dev/.env --env-file local-dev/.env.render -f infra/compose.worker-render.yaml up -d
    if($LASTEXITCODE -ne 0){throw 'No se pudo iniciar worker remoto.'}
} finally {Pop-Location}
Write-Output 'Worker local conectado a base Render; salud en http://localhost:8083/actuator/health. Verifique la respuesta antes de declararlo listo.'
