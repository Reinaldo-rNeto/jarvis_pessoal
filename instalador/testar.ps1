<#
  Testes do desinstalador e da conferência do instalador.

  O que faz: monta um Ultron de mentira numa pasta temporária, com dados e uma chave de registro só do teste, roda o
  desinstalar.ps1 com respostas prontas e confere o que sobrou. Não toca no Ultron deste PC e não baixa nada.
  Como usar, na pasta do projeto:
    powershell -NoProfile -ExecutionPolicy Bypass -File instalador\testar.ps1
  Código de saída: 0 tudo certo, 1 algo falhou.
#>
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
$Base = Join-Path ([IO.Path]::GetTempPath()) ('ultron teste é ' + [guid]::NewGuid().ToString('N').Substring(0, 6))
$Chave = 'HKCU:\Software\UltronTeste' + $PID
$script:erros = 0

function Conferir([string]$Nome, [bool]$Certo) {
  if ($Certo) { Write-Host "  certo   $Nome" } else { $script:erros++; Write-Host "  FALHOU  $Nome" -ForegroundColor Red }
}
function Criar([string]$Arquivo) { New-Item -ItemType File -Force -Path (Join-Path $Base $Arquivo) -Value 'x' | Out-Null }
function Existe([string]$Arquivo) { return Test-Path -LiteralPath (Join-Path $Base $Arquivo) }

function Montar {
  if (Test-Path -LiteralPath $Base) { Remove-Item -LiteralPath $Base -Recurse -Force }
  foreach ($a in 'p\janela\main.js', 'p\janela\node_modules\electron\x', 'p\voz\.venv\x', 'p\voz\vozes\x', 'p\gestos\vendor\x', 'p\gestos\servidor.js',
    'p\teste_ultron\modelos\small\model.bin', 'p\teste_ultron\modelos\large-v3-turbo\model.bin', 'p\teste_ultron\modelos\treino\meu',
    'p\janela\config.json', 'p\voz\.env', 'p\voz\privado.txt', 'p\dashboard\config.json', 'p\gestos\calibracao-1.json',
    'roaming\Ultron\ajustes.json', 'roaming\Outro\x', 'local\Ultron\cofre\gmail', 'fora\nota.md') { Criar $a }
  New-Item -ItemType Directory -Force -Path "$Base\p\instalador" | Out-Null
  Copy-Item "$PSScriptRoot\comum.ps1", "$PSScriptRoot\instalar.ps1", "$PSScriptRoot\desinstalar.ps1" "$Base\p\instalador"
  # Uma ligação para fora do projeto: só a ligação pode sumir, nunca o destino
  New-Item -ItemType Junction -Path "$Base\p\voz\resultados" -Target "$Base\fora" | Out-Null
  New-Item -Path $Chave -Force | Out-Null
  New-ItemProperty -Path $Chave -Name 'Ultron' -Value "`"$Base\p\janela\node_modules\electron\dist\electron.exe`" `"$Base\p\janela`"" | Out-Null
  New-ItemProperty -Path $Chave -Name 'OutroUltron' -Value '"C:\outra\janela\node_modules\electron\dist\electron.exe"' | Out-Null
}

# Roda em outro PowerShell, com as pastas de dados trocadas pelas de mentira
function Rodar([string]$Script, [string[]]$Respostas, [string[]]$Mais) {
  $antes = $env:APPDATA, $env:LOCALAPPDATA
  try {
    $env:APPDATA = "$Base\roaming"; $env:LOCALAPPDATA = "$Base\local"
    $script:texto = ($Respostas | powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$Base\p\instalador\$Script" @Mais) -join "`n"
    return $LASTEXITCODE
  } finally { $env:APPDATA, $env:LOCALAPPDATA = $antes }
}
function Itens-DoInicio { return @((Get-Item -Path $Chave).GetValueNames()) }

try {
  Write-Host 'Resposta "n": nada muda'
  Montar
  Conferir 'saiu sem erro' ((Rodar 'desinstalar.ps1' @('n') @('-ChaveInicio', $Chave)) -eq 0)
  Conferir 'programas continuam' ((Existe 'p\janela\node_modules\electron\x') -and (Existe 'p\voz\.venv\x'))
  Conferir 'início com o Windows continua' ((Itens-DoInicio).Count -eq 2)

  Write-Host 'Resposta "s" e Enter: tira os programas e guarda os dados'
  Montar
  Conferir 'saiu sem erro' ((Rodar 'desinstalar.ps1' @('s', '') @('-ChaveInicio', $Chave)) -eq 0)
  Conferir 'programas e modelos saíram' (-not ((Existe 'p\janela\node_modules') -or (Existe 'p\voz\.venv') -or (Existe 'p\voz\vozes') -or (Existe 'p\gestos\vendor') -or (Existe 'p\teste_ultron\modelos\small') -or (Existe 'p\teste_ultron\modelos\large-v3-turbo')))
  Conferir 'código e outros modelos ficaram' ((Existe 'p\janela\main.js') -and (Existe 'p\gestos\servidor.js') -and (Existe 'p\teste_ultron\modelos\treino\meu'))
  Conferir 'dados ficaram' ((Existe 'p\janela\config.json') -and (Existe 'p\voz\.env') -and (Existe 'roaming\Ultron\ajustes.json') -and (Existe 'local\Ultron\cofre\gmail'))
  Conferir 'só o início desta cópia saiu' ((Itens-DoInicio) -join ',' -eq 'OutroUltron')

  Write-Host 'Palavra errada não apaga os dados'
  Montar
  Rodar 'desinstalar.ps1' @('s', 'apagar') @('-ChaveInicio', $Chave) | Out-Null
  Conferir 'dados ficaram' ((Existe 'p\voz\.env') -and (Existe 'roaming\Ultron\ajustes.json'))

  Write-Host 'APAGAR: tira os dados, e só eles'
  Montar
  Conferir 'saiu sem erro' ((Rodar 'desinstalar.ps1' @('s', 'APAGAR') @('-ChaveInicio', $Chave)) -eq 0)
  Conferir 'dados saíram' (-not ((Existe 'p\janela\config.json') -or (Existe 'p\voz\.env') -or (Existe 'p\voz\privado.txt') -or (Existe 'p\dashboard\config.json') -or (Existe 'p\gestos\calibracao-1.json') -or (Existe 'roaming\Ultron') -or (Existe 'local\Ultron')))
  Conferir 'dados de outro programa ficaram' (Existe 'roaming\Outro\x')
  Conferir 'a ligação saiu e o destino ficou' (-not (Existe 'p\voz\resultados') -and (Existe 'fora\nota.md'))

  Write-Host 'Instalador: conferir não cria nada'
  Montar
  Remove-Item -LiteralPath "$Base\p\janela\node_modules" -Recurse -Force
  Conferir 'saiu sem erro' ((Rodar 'instalar.ps1' @() @('-SoConferir', '-SemVoz')) -eq 0)
  Conferir 'mostrou o que falta' ($texto -match 'falta\s+Janela')
  Conferir 'nada foi criado' (-not (Existe 'p\janela\node_modules'))
} finally {
  if (Test-Path -LiteralPath $Base) { Remove-Item -LiteralPath $Base -Recurse -Force }
  if (Test-Path -Path $Chave) { Remove-Item -Path $Chave -Recurse -Force }
}
if ($erros) { Write-Host "`n$erros falha(s)." -ForegroundColor Red; exit 1 }
Write-Host "`nTudo certo."
exit 0
