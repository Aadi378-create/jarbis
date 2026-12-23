@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Start-Jarvis-Bedrock.ps1" -AppWindow -ReplaceKey -SaveKeyOnly
