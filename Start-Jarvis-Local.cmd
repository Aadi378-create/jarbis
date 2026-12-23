@echo off
cd /d "%~dp0"
set JARVIS_LOCAL_ONLY=1
node scripts/start.mjs --production --app
if errorlevel 1 pause
