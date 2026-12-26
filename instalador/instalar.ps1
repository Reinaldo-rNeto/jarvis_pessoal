<#
  Instalador do Ultron para Windows.

  O que faz:
    1. confere o que já existe: Node.js, Python, Ollama, janela, voz, modelos e gestos;
    2. mostra o que falta e o tamanho aproximado de cada item;
    3. pergunta antes de baixar. Sem o seu "s", nada é baixado nem instalado;
    4. instala só o que falta e confere de novo no fim.

  Como usar: dois cliques no instalar.bat, na pasta do projeto. Pelo terminal:
    .\instalar.bat                 confere, pergunta e instala
    .\instalar.bat -SoConferir     só mostra a tabela
    .\instalar.bat -SemVoz         só a janela e os gestos: não precisa de Ollama nem dos modelos

  Perguntas rápidas:
  - Posso rodar de novo? Sim. O que já está pronto é pulado. Se a internet cair no meio, rode outra vez.
  - Precisa ser administrador? Não. O Windows pode pedir permissão para instalar o Node.js.
  - De onde vem cada coisa? Programas pelo winget, da Microsoft; o resto do npm, do PyPI, do Hugging Face, do Ollama
    e do Google (modelo de mãos). As licenças estão em docs/LICENCAS.md.
  - Não tenho placa da NVIDIA. Funciona? Sim. As bibliotecas da placa e o modelo de voz maior ficam de fora.
  - Ele mexe nas minhas configurações? Não. Não cria nem altera config.json, voz\.env ou notas.
  - Falta o winget? Ele diz o site oficial de cada programa, para você instalar à mão.
  - O ExecutionPolicy Bypass do .bat muda o Windows? Não. Vale só para esta execução.
#>
param([switch]$SoConferir, [switch]$SemVoz)
. (Join-Path $PSScriptRoot 'comum.ps1')

$Janela = Join-Path $Raiz 'janela'
$Voz = Join-Path $Raiz 'voz'
$Gestos = Join-Path $Raiz 'gestos'
$PythonVoz = Join-Path $Voz '.venv\Scripts\python.exe'
$ModeloLocal = 'qwen3.5:4b'

# ---------- Conferências: cada uma só olha, nunca muda nada ----------

function Achar-Comando([string]$Nome) {
  # A pasta WindowsApps tem atalhos que só abrem a Microsoft Store: não contam
  return Get-Command $Nome -CommandType Application -ErrorAction SilentlyContinue |
    Where-Object { $_.Source -notlike '*\WindowsApps\*' } | Select-Object -First 1 -ExpandProperty Source
}

function Tem-Node {
  $node = Achar-Comando 'node.exe'
  if (-not $node -or -not (Achar-Comando 'npm.cmd')) { return $false }
  return ((& $node -p 'process.versions.node.split(String.fromCharCode(46))[0]') -as [int]) -ge 22
}

# O caminho de um Python de 64 bits, da versão 3.12 à 3.14, ou nada
function Achar-Python {
  $candidatos = @(Achar-Comando 'python.exe')
  foreach ($v in '313', '314', '312') {
    $candidatos += "$env:LOCALAPPDATA\Programs\Python\Python$v\python.exe"
    $candidatos += "$env:ProgramFiles\Python$v\python.exe"
  }
  foreach ($exe in $candidatos) {
    if (-not $exe -or -not (Test-Path -LiteralPath $exe)) { continue }
    $versao = & $exe -c 'import sys; print(sys.version_info[0]*100+sys.version_info[1] if sys.maxsize > 2**32 else 0)'
    if (($versao -as [int]) -ge 312 -and ($versao -as [int]) -le 314) { return $exe }
  }
}

function Achar-Ollama {
  $exe = Achar-Comando 'ollama.exe'
  if ($exe) { return $exe }
  $padrao = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
  if (Test-Path -LiteralPath $padrao) { return $padrao }
}

# Olha a pasta do Ollama em vez de perguntar a ele: assim funciona com ele fechado
function Tem-ModeloLocal {
  $pasta = $env:OLLAMA_MODELS
  if (-not $pasta) { $pasta = Join-Path $env:USERPROFILE '.ollama\models' }
  return Test-Path -LiteralPath (Join-Path $pasta ('manifests\registry.ollama.ai\library\' + $ModeloLocal.Replace(':', '\')))
}

function Tem-PlacaNvidia { return [bool](Achar-Comando 'nvidia-smi.exe') }

function Tem-PacotesDaVoz {
  if (-not (Test-Path -LiteralPath $PythonVoz)) { return $false }
  if ($Placa -and -not (Test-Path -LiteralPath (Join-Path $Voz '.venv\Lib\site-packages\nvidia\cudnn'))) { return $false }
  # find_spec acha cada pacote sem carregá-lo, então é rápido
  & $PythonVoz -c "import sys, importlib.util as u; sys.exit(any(u.find_spec(p) is None for p in ('httpx','edge_tts','piper','parselmouth','numpy','scipy','soundfile','sounddevice','faster_whisper')))"
  return $LASTEXITCODE -eq 0
}

function Tem-Whisper([string]$Nome) {
  foreach ($arquivo in 'model.bin', 'config.json', 'tokenizer.json') {
    if (-not (Test-Path -LiteralPath (Join-Path $ModelosWhisper "$Nome\$arquivo"))) { return $false }
  }
  return $true
}

function Tem-Gestos {
  foreach ($arquivo in 'hand_landmarker.task', 'three.min.js', 'vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm') {
    if (-not (Test-Path -LiteralPath (Join-Path $Gestos "vendor\$arquivo"))) { return $false }
  }
  return $true
}

# ---------- Instalações ----------

# Roda um programa numa pasta e para tudo se ele falhar
function Rodar([string]$Pasta, [string]$Programa, [string[]]$Argumentos) {
  Push-Location -LiteralPath $Pasta
  try { & $Programa @Argumentos | Out-Host } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { throw "$(Split-Path -Leaf $Programa) terminou com erro $LASTEXITCODE." }
}

function Instalar-Programa([string]$Id, [string]$Site) {
  $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
  if (-not $winget) { throw "O winget não está neste PC. Baixe em $Site, instale e rode o instalar.bat de novo." }
  # Sem aceitar os termos por você: se o winget perguntar, quem responde é você
  & $winget.Source install --id $Id --exact --source winget | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "O winget não conseguiu instalar. Baixe em $Site e rode o instalar.bat de novo." }
  # O programa novo entra no PATH do Windows, mas não no deste terminal: lê de novo
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Instalar-Janela {
  Rodar $Janela (Achar-Comando 'npm.cmd') @('ci', '--no-fund', '--no-audit')
  # O npm traz só o pacote; este passo baixa o programa do Electron e confere o hash
  Rodar $Janela (Achar-Comando 'node.exe') @('node_modules\electron\install.js')
}

function Instalar-PacotesDaVoz {
  if (-not (Test-Path -LiteralPath $PythonVoz)) { Rodar $Voz (Achar-Python) @('-m', 'venv', '.venv') }
  $lista = Join-Path $Voz 'requirements.txt'
  if ($Placa) { Rodar $Voz $PythonVoz @('-m', 'pip', 'install', '--disable-pip-version-check', '-r', $lista); return }
  # Sem placa da NVIDIA, as bibliotecas dela (quase 2 GB) não servem para nada
  $curta = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllLines($curta, [string[]]([IO.File]::ReadAllLines($lista) | Where-Object { $_ -notmatch '^nvidia-' }))
    Rodar $Voz $PythonVoz @('-m', 'pip', 'install', '--disable-pip-version-check', '-r', $curta)
  } finally { Remove-Item -LiteralPath $curta -Force }
}

function Instalar-Whisper([string]$Nome) {
  # O caminho vai como argumento, e não dentro do código, para aspas e acentos na pasta não atrapalharem
  Rodar $Voz $PythonVoz @('-c', 'import sys; from faster_whisper import download_model; download_model(sys.argv[1], output_dir=sys.argv[2])', $Nome, (Join-Path $ModelosWhisper $Nome))
}

function Instalar-ModeloLocal {
  $ollama = Achar-Ollama
  $nosso = $null
  $responde = { try { Invoke-WebRequest 'http://127.0.0.1:11434/api/version' -UseBasicParsing -TimeoutSec 2 | Out-Null; $true } catch { $false } }
  if (-not (& $responde)) {
    # Com o Ollama fechado, liga só para baixar e desliga no fim
    $nosso = Start-Process -FilePath $ollama -ArgumentList 'serve' -WindowStyle Hidden -PassThru
    foreach ($i in 1..15) { if (& $responde) { break }; Start-Sleep -Seconds 1 }
  }
  try { Rodar $Raiz $ollama @('pull', $ModeloLocal) } finally { if ($nosso -and -not $nosso.HasExited) { Stop-Process -Id $nosso.Id -Force } }
}

# ---------- A lista ----------

$Placa = Tem-PlacaNvidia
$MB = 1MB
# Tamanho: o quanto se baixa, aproximado, medido em dezembro de 2026. A ordem importa: cada item usa os de cima.
$Itens = @(
  @{ Nome = 'Node.js 22 ou mais novo'; Tamanho = 35 * $MB; Tem = { Tem-Node }; Instalar = { Instalar-Programa 'OpenJS.NodeJS.LTS' 'https://nodejs.org' } }
  @{ Nome = 'Python 3.12 a 3.14'; Tamanho = 30 * $MB; Tem = { [bool](Achar-Python) }; Instalar = { Instalar-Programa 'Python.Python.3.13' 'https://www.python.org' } }
  @{ Nome = 'Janela (Electron)'; Tamanho = 150 * $MB; Tem = { Test-Path -LiteralPath (Join-Path $Janela 'node_modules\electron\dist\electron.exe') }; Instalar = { Instalar-Janela } }
  @{ Nome = 'Gestos (MediaPipe)'; Tamanho = 20 * $MB; Tem = { Tem-Gestos }; Instalar = { Rodar $Gestos (Achar-Comando 'node.exe') @('baixar.js') } }
)
if (-not $SemVoz) {
  $Itens += @{ Nome = 'Pacotes da voz'; Tamanho = $(if ($Placa) { 1400 } else { 200 }) * $MB; Tem = { Tem-PacotesDaVoz }; Instalar = { Instalar-PacotesDaVoz } }
  $Itens += @{ Nome = 'Voz Faber'; Tamanho = 60 * $MB; Tem = { (Test-Path -LiteralPath (Join-Path $Voz 'vozes\pt_BR-faber-medium.onnx')) -and (Test-Path -LiteralPath (Join-Path $Voz 'vozes\pt_BR-faber-medium.onnx.json')) }
    Instalar = { Rodar $Voz $PythonVoz @('-m', 'piper_tts.download_voices', 'pt_BR-faber-medium', '--download-dir', 'vozes') } }
  $Itens += @{ Nome = 'Whisper small (ouvir)'; Tamanho = 465 * $MB; Tem = { Tem-Whisper 'small' }; Instalar = { Instalar-Whisper 'small' } }
  if ($Placa) { $Itens += @{ Nome = 'Whisper large-v3-turbo (ouvir)'; Tamanho = 1550 * $MB; Tem = { Tem-Whisper 'large-v3-turbo' }; Instalar = { Instalar-Whisper 'large-v3-turbo' } } }
  $Itens += @{ Nome = 'Ollama'; Tamanho = 2010 * $MB; Tem = { [bool](Achar-Ollama) }; Instalar = { Instalar-Programa 'Ollama.Ollama' 'https://ollama.com/download' } }
  $Itens += @{ Nome = "Modelo $ModeloLocal"; Tamanho = 3200 * $MB; Tem = { Tem-ModeloLocal }; Instalar = { Instalar-ModeloLocal } }
}

# Mostra a tabela e devolve só o que falta
function Conferir {
  $faltam = @()
  foreach ($item in $Itens) {
    if (& $item.Tem) { Write-Host ('  pronto   {0}' -f $item.Nome) -ForegroundColor DarkGray }
    else { Write-Host ('  falta    {0,-32} {1}' -f $item.Nome, (Texto-Tamanho $item.Tamanho)) -ForegroundColor Yellow; $faltam += $item }
  }
  return , $faltam
}

# ---------- Começo ----------

Write-Host "`nUltron: conferindo o que já existe neste PC`n"
if (-not $SemVoz -and -not $Placa) { Write-Host "  Sem placa da NVIDIA: a voz vai usar o processador, com o modelo menor.`n" }
$faltam = Conferir
$abrir = "Para abrir, dois cliques em janela\abrir.bat. Ele começa no modo simulado: só diz o que faria."

if (-not $faltam.Count) { Write-Host "`nNão falta nada. $abrir"; exit 0 }

$total = ($faltam | ForEach-Object { $_.Tamanho } | Measure-Object -Sum).Sum
$livre = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Raiz))).AvailableFreeSpace
Write-Host ("`nTotal a baixar: cerca de {0}. Livre no disco: {1}." -f (Texto-Tamanho $total), (Texto-Tamanho $livre))
if ($SoConferir) { exit 0 }

# O Windows para em 260 letras por caminho, e os arquivos mais fundos daqui somam uns 155
if ($Raiz.Length -gt 100) { Write-Host "`nO caminho desta pasta é longo demais ($($Raiz.Length) letras; o limite é 100). Mova o projeto para uma pasta mais perto do começo do disco. Nada foi baixado." -ForegroundColor Red; exit 1 }
# Instalado, tudo ocupa até o dobro do que foi baixado
if ($livre -lt 2 * $total) { Write-Host "`nPouco espaço: libere $(Texto-Tamanho (2 * $total)) antes de instalar. Nada foi baixado." -ForegroundColor Red; exit 1 }
if (-not (Perguntar "`nPosso baixar e instalar o que falta?")) { Write-Host 'Certo. Nada foi baixado.'; exit 0 }

foreach ($item in $faltam) {
  Write-Host "`n== $($item.Nome)" -ForegroundColor Cyan
  try { & $item.Instalar }
  catch { Write-Host "`nParei em `"$($item.Nome)`": $($_.Exception.Message)" -ForegroundColor Red; Write-Host 'O que já foi instalado continua valendo. Rode o instalar.bat de novo para seguir daqui.'; exit 1 }
}

Write-Host "`nConferindo de novo`n"
if ((Conferir).Count) { Write-Host "`nAinda falta algo da lista acima. Rode o instalar.bat de novo." -ForegroundColor Red; exit 1 }
Write-Host "`nTudo instalado. $abrir" -ForegroundColor Green
if (-not $SemVoz) { Write-Host 'Opcional: para usar o modelo da nuvem, copie voz\.env.exemplo para voz\.env e ponha a sua chave da NVIDIA.' }
exit 0
