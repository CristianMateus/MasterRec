@echo off
setlocal
cd /d "%~dp0"
set "BROADCAST_NODE=node"
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "BROADCAST_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%BROADCAST_NODE%" server.mjs --open
if errorlevel 1 pause
