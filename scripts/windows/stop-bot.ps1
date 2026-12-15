# Para el bucle de Islaritos (run-bot.cmd de esta carpeta y node pc-loop.mjs). No toca el de CryptoTrading.
$runBot = Join-Path $PSScriptRoot 'run-bot.cmd'
$procs = Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -eq 'cmd.exe' -and $_.CommandLine -like "*$runBot*") -or
  ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*pc-loop.mjs*')
}
foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue; Write-Host "Parado $($p.Name) ($($p.ProcessId))" }
if (-not $procs) { Write-Host 'No habia nada en marcha.' }
