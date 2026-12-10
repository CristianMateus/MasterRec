@echo off
setlocal
cd /d "%~dp0"
set "UV_CACHE_DIR=%CD%\.local\uv-cache"
set "HF_HOME=%CD%\.local\hf"
set "HF_HUB_DISABLE_TELEMETRY=1"
set "HF_HUB_DISABLE_XET=1"
set "VITE_TELEMETRY_DISABLED=1"
where uv >nul 2>&1
if errorlevel 1 (
  echo Install uv and add it to PATH before running setup.
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS and npm before running setup.
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo This setup needs Node.js 24 or newer on PATH.
  exit /b 1
)
echo Setting up project-local Python dependencies from the lockfile...
uv sync --locked --python 3.12 --no-dev
if errorlevel 1 exit /b 1
echo Downloading the pinned Whisper base model...
.venv\Scripts\python.exe scripts\fetch-model.py
if errorlevel 1 exit /b 1
echo Installing the locked frontend dependency tree...
pushd frontend
call npm ci --ignore-scripts --cache "..\.local\npm-cache" --no-fund
if errorlevel 1 (
  popd
  exit /b 1
)
call npm run build
if errorlevel 1 (
  popd
  exit /b 1
)
popd
.venv\Scripts\python.exe -m potaje.cli doctor
echo Setup complete. Check the FFmpeg entries above, then run start.bat.



