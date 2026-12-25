@echo off
cd /d "%~dp0"
if "%~1"=="" (
  set PORT=8130
) else (
  set PORT=%~1
)
start "" cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:%PORT%/"
node serve.mjs %PORT%
