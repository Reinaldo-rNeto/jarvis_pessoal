@echo off
rem Abre a janela do Ultron. Na primeira vez, instala o Electron (precisa de internet).
cd /d "%~dp0"
if not exist "node_modules\electron" call npm install
if not exist "node_modules\electron" goto erro
call npm start
exit /b
:erro
echo Nao consegui instalar. Confira a internet e se o Node.js esta instalado.
pause
