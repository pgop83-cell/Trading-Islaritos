@echo off
rem Pausa el bot sin pararlo: no hace ciclos hasta que ejecutes resume-bot.cmd.
cd /d "%~dp0\..\.."
if not exist local mkdir local
echo pausa > local\PAUSE
echo Bot en pausa. Ejecuta resume-bot.cmd para reanudarlo.
