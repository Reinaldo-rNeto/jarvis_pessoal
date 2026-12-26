@echo off
rem Confere o que falta para o Ultron, diz o tamanho e pergunta antes de baixar.
rem As explicacoes estao em instalador\instalar.ps1.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalador\instalar.ps1" %*
set codigo=%errorlevel%
pause
exit /b %codigo%
