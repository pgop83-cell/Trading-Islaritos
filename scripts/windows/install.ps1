# Instala el bucle de Islaritos en este PC (sin permisos de administrador):
#   1. Comprueba que estan Node.js (20 o superior) y Git.
#   2. Crea local\config.env con las claves (y lo abre en el Bloc de notas para rellenarlo).
#   3. Comprueba que Git puede subir a GitHub (la primera vez abre el inicio de sesion de GitHub).
#   4. Pone el arranque automatico al iniciar sesion (carpeta Inicio, sin ventana).
#   5. Evita que el PC se suspenda mientras esta enchufado.
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Local = Join-Path $Root 'local'
New-Item -ItemType Directory -Force -Path $Local | Out-Null

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Falta Node.js. Instalalo con: winget install OpenJS.NodeJS.LTS' }
$major = [int]((node -p "process.versions.node.split('.')[0]").Trim())
if ($major -lt 20) { throw "Node.js $major es antiguo; hace falta 20 o superior (winget upgrade OpenJS.NodeJS.LTS)." }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'Falta Git. Instalalo con: winget install Git.Git' }
Write-Host "Node $(node --version) y $(git --version) encontrados."

Push-Location $Root
try {
  $branch = (git rev-parse --abbrev-ref HEAD).Trim()
  if ($branch -ne 'main') { git checkout main }
  git pull --rebase --autostash origin main

  $cfg = Join-Path $Local 'config.env'
  if (-not (Test-Path $cfg)) {
    Copy-Item (Join-Path $PSScriptRoot 'config.env.example') $cfg
    Write-Host "Creado $cfg. Rellena las claves (las mismas que los secrets de GitHub) y guarda."
    Start-Process notepad.exe $cfg -Wait
  } else {
    Write-Host "Ya existe $cfg; no se toca."
  }

  Write-Host 'Comprobando que Git puede subir a GitHub...'
  git push --dry-run origin HEAD:main
  if ($LASTEXITCODE -ne 0) { throw 'Git no puede subir a GitHub. Inicia sesion cuando lo pida Git y vuelve a ejecutar install.ps1.' }
} finally { Pop-Location }

$startup = [Environment]::GetFolderPath('Startup')
$vbs = Join-Path $startup 'Islaritos-bot.vbs'
$runBot = Join-Path $PSScriptRoot 'run-bot.cmd'
(Get-Content (Join-Path $PSScriptRoot 'start-hidden.vbs') -Raw).Replace('__RUN_BOT__', $runBot) | Set-Content -Encoding ASCII $vbs
Write-Host "Arranque automatico: $vbs"

powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
Write-Host 'Suspension desactivada mientras el PC este enchufado.'
Write-Host ''
Write-Host 'Listo. Arrancalo ahora con:  wscript scripts\windows\start-hidden.vbs'
Write-Host 'Registro:                     local\pc-loop.log'
