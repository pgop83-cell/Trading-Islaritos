# Instala el vigilante de Islaritos (sin administrador):
#   - Tarea "Islaritos-vigilante" del Programador de tareas: una pasada cada 5 minutos (tambien tras reiniciar).
#     Arranca el bot si no esta en marcha (tras un reinicio, un corte de luz o de red), lo reinicia si se cuelga
#     y avisa por WhatsApp/Telegram si con la bolsa abierta no hace ciclos o no trae datos de internet.
#   - Manda un mensaje de prueba para comprobar el aviso.
# Desinstalar:  schtasks /Delete /TN Islaritos-vigilante /F
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$vbs = Join-Path $PSScriptRoot 'watchdog-hidden.vbs'
$cfg = Join-Path $Root 'local\config.env'

if (-not (Test-Path $cfg)) { throw "Falta $cfg. Ejecuta antes scripts\windows\install.ps1" }
$text = Get-Content $cfg -Raw
if ($text -notmatch '(?m)^WHATSAPP_PHONE=\S' -and $text -notmatch '(?m)^TG_CHAT_ID=\S') {
  Write-Host 'Para recibir avisos, rellena en local\config.env WHATSAPP_PHONE y CALLMEBOT_APIKEY (o TG_BOT_TOKEN y TG_CHAT_ID).'
  Write-Host 'Como conseguir la clave gratuita de WhatsApp: https://www.callmebot.com/blog/free-api-whatsapp-messages/'
  Start-Process notepad.exe $cfg -Wait
}

$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbs`"" -WorkingDirectory $Root
$every5 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 4) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Islaritos-vigilante' -Action $action -Trigger $every5 -Settings $settings `
  -Description 'Vigila el bot de Trading Islaritos: lo arranca si se cae y avisa por WhatsApp/Telegram.' -Force | Out-Null
Write-Host 'Tarea "Islaritos-vigilante" instalada (cada 5 min).'

Push-Location $Root
try {
  node worker\notify.mjs "Vigilante instalado en $env:COMPUTERNAME. Te avisare si el bot se para o se queda sin datos."
  if ($LASTEXITCODE -eq 0) { Write-Host 'Mensaje de prueba enviado: mira el movil.' } else { Write-Host 'No se pudo enviar el mensaje de prueba; revisa las claves en local\config.env.' }
} finally { Pop-Location }
Write-Host 'Registro del vigilante: local\watchdog.log'
Write-Host 'Consejo: para que arranque solo tras un corte de luz, activa en la BIOS "Restore on AC power loss" y el inicio de sesion automatico de Windows (netplwiz).'
