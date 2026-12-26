@echo off
rem Erzeugt alle PDFs (Deckblatt, Karten, Abhaklisten) aus den Sektionsdokumenten.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\pdf-erzeugen.ps1"
if errorlevel 1 (
  echo.
  echo FEHLER beim Erzeugen der PDFs - siehe Meldung oben.
)
echo.
pause
