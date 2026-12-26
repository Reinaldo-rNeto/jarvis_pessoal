@echo off
rem Acha os programas instalados e cadastra os que faltam. Pergunta antes. As explicacoes estao no cadastrar.js.
cd /d "%~dp0"
node cadastrar.js %*
pause
