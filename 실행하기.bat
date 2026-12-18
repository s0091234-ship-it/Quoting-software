@echo off
cd /d "%~dp0"
netstat -ano | findstr ":8090 " | findstr "LISTENING" >nul
if errorlevel 1 goto START_SERVER
echo Server is already running on port 8090. Opening browser...
start "" http://localhost:8090
exit /b 0
:START_SERVER
echo Starting IGODA Quote System server on http://localhost:8090 ...
start "" http://localhost:8090
python -m http.server 8090
if errorlevel 1 (
  echo Failed to start Python HTTP server.
  pause
)
