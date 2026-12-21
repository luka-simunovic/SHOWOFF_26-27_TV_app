@echo off
title SHOWOFF
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Mode browser
if errorlevel 1 pause
