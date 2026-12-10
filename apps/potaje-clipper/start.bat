@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto setup_needed
if not exist "frontend\dist\index.html" goto setup_needed
echo Potaje Clipper will open at http://127.0.0.1:8765
echo Press Ctrl+C in this window to stop the app.
.venv\Scripts\python.exe -m potaje.cli %* serve --open-browser
if errorlevel 1 pause
exit /b

:setup_needed
echo Run setup.bat before starting Potaje Clipper.
pause
exit /b 1

