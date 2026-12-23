@echo off
setlocal
cd /d "%~dp0"
title JARVIS - Google Sign In
node scripts\login.mjs
pause
