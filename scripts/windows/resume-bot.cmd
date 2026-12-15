@echo off
rem Reanuda el bot tras pause-bot.cmd.
cd /d "%~dp0\..\.."
if exist local\PAUSE del local\PAUSE
echo Bot reanudado (empieza en menos de 1 minuto).
