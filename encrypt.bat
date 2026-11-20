@echo off
setlocal
cd /d "%~dp0"
title Encrypt resume

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install it from https://nodejs.org and try again.
  pause & exit /b 1
)
if not exist "main.tex" (
  echo main.tex was not found in this folder.
  echo Put your new main.tex here, then run this file again.
  pause & exit /b 1
)

node tools\resume.mjs encrypt
if errorlevel 1 (
  echo.
  echo Encryption FAILED. main.tex was NOT deleted.
  pause & exit /b 1
)

del /f /q "main.tex"
echo.
echo Done. main.tex was deleted and resume.enc was created/updated.
echo Next step: publish it with
echo     git add resume.enc ^&^& git commit -m "Update resume" ^&^& git push
echo and the website will rebuild itself.
pause
