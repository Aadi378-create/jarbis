@echo off
setlocal
cd /d "%~dp0"
title Install JARVIS - Gemini Edition
echo Installing JARVIS and Gemini CLI...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo Installation failed. Check your internet connection and the error above.
  pause
  exit /b 1
)
call npm run setup
echo.
echo Next: open Login-Gemini.cmd and choose Sign in with Google.
pause

