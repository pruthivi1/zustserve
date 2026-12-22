@echo off
setlocal
cd /d "%~dp0app" || goto failed
where node >nul 2>&1
if errorlevel 1 goto neednode
node -e "process.exit(parseInt(process.versions.node) >= 24 ? 0 : 1)"
if errorlevel 1 goto neednode
if not exist node_modules\stripe\package.json goto deps
if not exist node_modules\csv-parse\package.json goto deps
goto ready
:deps
call npm install --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto failed
:ready
echo Open http://127.0.0.1:4173/ or use the custom origin printed below.
echo Keep this window open while using Relaydesk.
if not defined LOCAL_KEY_SETUP (
  if not exist "..\config\.env" set "LOCAL_KEY_SETUP=true"
  for %%F in ("..\config\.env") do if "%%~zF"=="0" set "LOCAL_KEY_SETUP=true"
)
node --env-file-if-exists=../config/.env backend/server.mjs
if errorlevel 1 goto failed
exit /b 0
:neednode
echo Install Node.js 24.11 or later and run this file again.
:failed
echo See START HERE.txt in your Relaydesk folder. If the port is busy, the app may already be running.
pause
exit /b 1
