@echo off
setlocal
cd /d "%~dp0react-app" || goto failed
set "ELECTRON_RUN_AS_NODE="
set "companion_exe=%CD%\node_modules\electron\dist\electron.exe"

if not exist "%companion_exe%" (
    echo Installing the desktop runtime...
    where npm.cmd >nul 2>&1 || goto no_npm
    call npm.cmd ci || goto failed
    call npm.cmd exec --no -- install-electron || goto failed
)

if not exist "dist\index.html" (
    echo Building the React interface...
    where npm.cmd >nul 2>&1 || goto no_npm
    call npm.cmd run build || goto failed
)

if not exist "%companion_exe%" goto failed
"%companion_exe%" "%CD%"
if errorlevel 1 goto failed
exit /b 0

:no_npm
echo Node.js and npm are required to finish setting up this app.

:failed
echo.
echo Desktop Companion could not start. See the message above.
pause
exit /b 1
