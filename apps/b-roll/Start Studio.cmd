@echo off
setlocal
cd /d "%~dp0"
set "BROLL_NODE=node"
where node >nul 2>&1
if errorlevel 1 (
  if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" (
    set "BROLL_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
  ) else (
    echo B-roll Studio requires Node.js 20 or later.
    pause
    exit /b 1
  )
)
if not defined BROLL_PORT set "BROLL_PORT=4783"
"%BROLL_NODE%" server.mjs --open
pause
