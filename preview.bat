@echo off
setlocal
cd /d "%~dp0"
title Preview website

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install it from https://nodejs.org and try again.
  pause & exit /b 1
)
where hugo >nul 2>nul
if errorlevel 1 (
  echo Hugo extended is required. Install it from https://gohugo.io/installation/
  pause & exit /b 1
)

rem Decrypts resume.enc in memory and writes data\resume.json (git-ignored)
node tools\resume.mjs build
if errorlevel 1 (
  pause & exit /b 1
)

echo.
echo Starting preview at http://localhost:1313/  (Ctrl+C to stop)
hugo server --baseURL http://localhost:1313/ --disableFastRender
pause
