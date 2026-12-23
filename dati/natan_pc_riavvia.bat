@echo off
rem Aggiorna Natan PC e lo riaccende: chiede il permesso di amministratore una volta sola
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
cd /d C:\NatanPC
echo Aggiorno Natan...
schtasks /end /tn "Natan PC" >nul 2>&1
taskkill /f /im cloudflared.exe >nul 2>&1
timeout /t 3 /nobreak >nul
if exist nuovo.py (
  copy /y natan_pc.py natan_pc_vecchio.py >nul
  copy /y nuovo.py natan_pc.py >nul
)
schtasks /run /tn "Natan PC"
echo.
echo Fatto: Natan PC e' aggiornato e acceso. Questa finestra si chiude da sola.
timeout /t 8 >nul
