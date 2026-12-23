@echo off
cd /d "%~dp0.."

call npm run update:characters:nanoka
if errorlevel 1 exit /b %errorlevel%
call npm run fetch:lightcone:nanoka
if errorlevel 1 exit /b %errorlevel%
call npm run update:relic:nanoka
if errorlevel 1 exit /b %errorlevel%
call npm run fetch:moc:nanoka
if errorlevel 1 exit /b %errorlevel%
call npm run update:aa:nanoka
if errorlevel 1 exit /b %errorlevel%
call npm run update:as:nanoka
if errorlevel 1 exit /b %errorlevel%
call npm run wuwa:data:update -- --version=latest