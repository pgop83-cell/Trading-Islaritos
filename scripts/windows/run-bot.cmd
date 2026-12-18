@echo off
rem Arranca el bucle de Islaritos y lo relanza si se cae o si se actualiza su codigo.
rem Lo abre start-hidden.vbs al iniciar sesion en Windows.
cd /d "%~dp0\..\.."
if not exist local mkdir local
set PC_LOOP_QUIET=1
:loop
echo [%date% %time%] Arrancando bucle del PC >> local\stdout.log
node worker\pc-loop.mjs >> local\stdout.log 2>&1
if %errorlevel%==3 (
  echo [%date% %time%] Ya habia otro bucle en marcha; este termina >> local\stdout.log
  exit /b 0
)
echo [%date% %time%] El bucle termino con codigo %errorlevel%; reinicio en 15 s >> local\stdout.log
ping -n 16 127.0.0.1 >nul
goto loop
