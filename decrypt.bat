@echo off
setlocal
cd /d "%~dp0"
title Decrypt resume

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install it from https://nodejs.org and try again.
  pause & exit /b 1
)
node tools\resume.mjs decrypt
if errorlevel 1 (
  pause & exit /b 1
)
echo.
echo main.tex is back in this folder. Edit it, then run encrypt.bat.
echo (main.tex is git-ignored, but never leave it lying around.)
pause
