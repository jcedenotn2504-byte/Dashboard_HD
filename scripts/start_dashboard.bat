@echo off
SETLOCAL ENABLEDELAYEDEXPANSION
cd /d "%~dp0"
if exist venv\Scripts\activate.bat (
    call venv\Scripts\activate.bat
)
if not exist ..\node_modules (
    echo Instalando dependencias...
    cd /d ..
    npm install
    cd /d "%~dp0"
)
if not exist ..\logs echo Creando carpeta de logs...
if not exist ..\logs mkdir ..\logs
if not exist ..\logs\dashboard.log type nul > ..\logs\dashboard.log
if not exist ..\logs\errors.log type nul > ..\logs\errors.log
echo Iniciando dashboard en http://localhost:3000
start "Dashboard" cmd /k "cd /d .. && node server.js >> logs\dashboard.log 2>&1"
ENDLOCAL
