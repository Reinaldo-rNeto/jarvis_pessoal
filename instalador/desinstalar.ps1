<#
  Desinstalador do Ultron para Windows.

  O que faz:
    1. para se o Ultron estiver aberto;
    2. mostra o que foi baixado e o tamanho, e pergunta se pode apagar;
    3. tira o "Iniciar com o Windows";
    4. mostra os seus dados e pergunta, à parte, se apaga também. Aqui é preciso escrever APAGAR;
    5. mostra o comando para remover o modelo do Ollama. Não remove sozinho, porque outros programas podem usá-lo.

  Como usar: dois cliques no desinstalar.bat, na pasta do projeto.

  Perguntas rápidas:
  - O que ele nunca apaga? As notas do vault, os prints, o código do projeto, o Node.js, o Python e o Ollama.
  - Guardei os dados. E se eu instalar de novo? O Ultron volta com os mesmos ajustes, correções e contas.
  - Dá para desfazer? Não. O que é apagado aqui não vai para a Lixeira.
  - Apagar o login do Gmail tira a permissão da conta? Não. Tire também em https://myaccount.google.com/connections.
  - E a pasta do projeto? Apague à mão depois, se quiser.
#>
param([string]$ChaveInicio = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run') # trocada só nos testes
. (Join-Path $PSScriptRoot 'comum.ps1')

$Janela = Join-Path $Raiz 'janela'

# Dois modos de estar aberto: a janela (electron.exe) e a voz (python.exe da pasta voz)
$abertos = @(Get-Process electron, python -ErrorAction SilentlyContinue | Where-Object { $_.Path -and (Esta-Dentro $_.Path $Raiz) })
if ($abertos.Count) { Write-Host 'O Ultron está aberto. Feche pelo menu do ícone perto do relógio e rode de novo. Nada foi apagado.' -ForegroundColor Red; exit 1 }

# Só apaga o que está dentro da pasta mãe esperada. Numa ligação para outra pasta, tira a ligação e deixa o destino.
function Apagar([string]$Caminho, [string]$Mae) {
  if (-not (Esta-Dentro $Caminho $Mae)) { throw "Caminho inesperado: $Caminho" }
  $item = Get-Item -LiteralPath $Caminho -Force
  try {
    if ($item.PSIsContainer -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { [IO.Directory]::Delete($item.FullName) }
    else { Remove-Item -LiteralPath $item.FullName -Recurse -Force }
    Write-Host "  apagado  $Caminho"
  } catch { $script:falhas++; Write-Host "  falhou   $Caminho ($($_.Exception.Message))" -ForegroundColor Red }
}

function Mostrar($Lista) { foreach ($c in $Lista) { Write-Host ('  {0,-14} {1}' -f (Texto-Tamanho (Medir $c)), $c) } }

$falhas = 0

# ---------- 1. O que foi baixado ----------
# Em teste_ultron\modelos, só os dois do instalador: a pasta pode ter outros modelos seus.
$baixados = @('janela\node_modules', 'voz\.venv', 'voz\vozes', 'gestos\vendor', 'teste_ultron\modelos\small', 'teste_ultron\modelos\large-v3-turbo') |
  ForEach-Object { Join-Path $Raiz $_ } | Where-Object { Test-Path -LiteralPath $_ }

Write-Host "`nUltron: desinstalar`n"
if ($baixados) {
  Write-Host 'Programas e modelos baixados:'
  Mostrar $baixados
  if (-not (Perguntar "`nPosso apagar?")) { Write-Host 'Certo. Nada foi apagado.'; exit 0 }
  foreach ($c in $baixados) { Apagar $c $Raiz }
} else { Write-Host 'Nenhum programa ou modelo baixado nesta pasta.' }

# ---------- 2. Iniciar com o Windows ----------
# Só o item que aponta para a janela desta pasta. Outra cópia do Ultron fica como está.
$chave = Get-Item -Path $ChaveInicio -ErrorAction SilentlyContinue
if ($chave) {
  foreach ($nome in $chave.GetValueNames()) {
    if (([string]$chave.GetValue($nome)).IndexOf($Janela + '\', [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
    Remove-ItemProperty -Path $ChaveInicio -Name $nome
    Write-Host '  tirado   Iniciar com o Windows'
  }
}

# ---------- 3. Os seus dados ----------
$dados = @()
foreach ($base in $env:APPDATA, $env:LOCALAPPDATA) {
  if ($base) { $c = Join-Path $base 'Ultron'; if (Test-Path -LiteralPath $c) { $dados += @{ Caminho = $c; Mae = $base } } }
}
foreach ($c in 'janela\config.json', 'janela\config.anterior.json', 'voz\.env', 'voz\privado.txt', 'voz\resultados', 'dashboard\config.json', 'dashboard\dados.js', 'dashboard\.cache.json', 'dashboard\.vivo', 'gestos\resultados') {
  $c = Join-Path $Raiz $c; if (Test-Path -LiteralPath $c) { $dados += @{ Caminho = $c; Mae = $Raiz } }
}
Get-ChildItem -Path (Join-Path $Raiz 'gestos') -Filter 'calibracao*.json' -File -ErrorAction SilentlyContinue | ForEach-Object { $dados += @{ Caminho = $_.FullName; Mae = $Raiz } }

if ($dados.Count) {
  Write-Host "`nSeus dados: ajustes, correções, atalhos, histórico de ações, logins do Gmail e do Spotify, chave da NVIDIA e cadastros."
  Mostrar ($dados | ForEach-Object { $_.Caminho })
  Write-Host 'As notas do vault ficam como estão. Apagar não tem volta.'
  if ((Read-Host "`nPara apagar os seus dados, escreva APAGAR. Para guardar, aperte Enter") -ceq 'APAGAR') {
    foreach ($d in $dados) { Apagar $d.Caminho $d.Mae }
    Write-Host 'Se ligou o Gmail ou o Spotify, tire a permissão na conta: https://myaccount.google.com/connections e https://www.spotify.com/account/apps'
  } else { Write-Host 'Seus dados foram guardados.' }
}

# ---------- 4. Modelo do Ollama ----------
$modelos = $env:OLLAMA_MODELS
if (-not $modelos) { $modelos = Join-Path $env:USERPROFILE '.ollama\models' }
if (Test-Path -LiteralPath (Join-Path $modelos 'manifests\registry.ollama.ai\library\qwen3.5\4b')) {
  Write-Host "`nO modelo qwen3.5:4b (cerca de 3 GB) continua no Ollama, e outros programas podem usá-lo."
  Write-Host 'Para remover, com o Ollama aberto: ollama rm qwen3.5:4b'
}

if ($falhas) { Write-Host "`n$falhas item(ns) não puderam ser apagados. Feche o que estiver usando e rode de novo." -ForegroundColor Red; exit 1 }
Write-Host "`nPronto. O código do projeto continua em $Raiz"
exit 0
