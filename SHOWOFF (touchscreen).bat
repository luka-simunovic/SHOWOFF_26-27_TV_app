@echo off
title SHOWOFF
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Mode kiosk
if errorlevel 1 pause
