@echo off
SETLOCAL ENABLEDELAYEDEXPANSION
cd /d "%~dp0"
set PORT=3000
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /r /c=":%PORT% .*LISTENING"') do (
    echo Deteniendo proceso con PID %%a que escucha en el puerto %PORT%
    taskkill /F /PID %%a >nul 2>&1
)
echo Dashboard detenido >> ..\logs\dashboard.log
ENDLOCAL
