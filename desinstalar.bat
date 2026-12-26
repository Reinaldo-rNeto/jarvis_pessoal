@echo off
rem Remove o que o instalar.bat baixou. Pergunta antes, e a parte se apaga os seus dados.
rem As explicacoes estao em instalador\desinstalar.ps1.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalador\desinstalar.ps1" %*
set codigo=%errorlevel%
pause
exit /b %codigo%
