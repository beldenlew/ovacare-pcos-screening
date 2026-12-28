@echo off
echo ========================================
echo   Starting OvaCare AI PCOS Chatbot
echo ========================================
echo.
cd /d "%~dp0"
echo Current directory: %CD%
echo.
echo Installing dependencies (if needed)...
call npm install
echo.
echo Starting development server...
echo.
echo The chatbot will open at: http://localhost:5173/
echo.
echo Press Ctrl+C to stop the server
echo ========================================
echo.
call npm run dev
pause
