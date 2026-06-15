@echo off
:: ======================================================
:: 🛠️ Script para reparar problemas comunes de red en Windows
:: 
:: ======================================================

echo.
echo ==============================================
echo   REPARADOR AUTOMATICO DE RED - Windows
echo ==============================================
echo.

:: Paso 1: Liberar la IP actual
echo [1/7] Liberando IP actual...
ipconfig /release
echo.

:: Paso 2: Limpiar cache DNS
echo [2/7] Limpiando cache DNS...
ipconfig /flushdns
echo.

:: Paso 3: Renovar IP
echo [3/7] Renovando IP...
ipconfig /renew
echo.

:: Paso 4: Restablecer Winsock
echo [4/7] Restableciendo Winsock...
netsh winsock reset
echo.

:: Paso 5: Restablecer configuraciones TCP/IP
echo [5/7] Restableciendo configuraciones TCP/IP...
netsh int ip reset
echo.

:: Paso 6: Restablecer configuración del Firewall de Windows
echo [6/7] Restableciendo Firewall de Windows...
netsh advfirewall reset
echo.

:: Paso 7: Mostrar estado final
echo [7/7] Mostrando configuracion de red actual...
ipconfig /all
echo.

echo ==============================================
echo ✅ Reparación de red completada.
echo 🔁 Es recomendable REINICIAR el equipo ahora.
echo ==============================================
pause
