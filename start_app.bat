@echo off
setlocal
set "PLATFORM_DIR=%~dp0platform"

if not exist "%PLATFORM_DIR%\start_backend.bat" (
    echo Backend launcher not found: "%PLATFORM_DIR%\start_backend.bat"
    exit /b 1
)

if not exist "%PLATFORM_DIR%\start_frontend.bat" (
    echo Frontend launcher not found: "%PLATFORM_DIR%\start_frontend.bat"
    exit /b 1
)

if not exist "%PLATFORM_DIR%\backend\.venv\Scripts\python.exe" (
    echo Backend environment is not set up yet.
    echo Run these commands once:
    echo cd /d "%PLATFORM_DIR%\backend"
    echo python -m venv .venv
    echo .venv\Scripts\activate.bat
    echo python -m pip install -r requirements.txt
    exit /b 1
)

if not exist "%PLATFORM_DIR%\frontend\node_modules\vite\bin\vite.js" (
    echo Frontend dependencies are not installed yet.
    echo Run: cd /d "%PLATFORM_DIR%\frontend" ^&^& npm.cmd install
    exit /b 1
)

start "EnergyIQ Backend" /D "%PLATFORM_DIR%" cmd.exe /k call start_backend.bat
start "EnergyIQ Frontend" /D "%PLATFORM_DIR%" cmd.exe /k call start_frontend.bat

echo EnergyIQ is starting in two windows.
echo Frontend: http://localhost:5173
echo Backend:  http://127.0.0.1:8000/docs
