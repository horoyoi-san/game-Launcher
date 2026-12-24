@echo off
cd /d "%~dp0.."

call npm run hsr:data:update -- --version=latest
if errorlevel 1 exit /b %errorlevel%
call npm run wuwa:data:update -- --version=latest