@echo off
rem Dashboard do Ultron: atualiza os dados (dados.js). Como usar: dois cliques.
rem Para ficar atualizando sozinho: python coletar.py --observar
cd /d "%~dp0"
python coletar.py
if errorlevel 1 echo Nao deu certo. Confira o config.json e se o Python esta instalado.
pause
