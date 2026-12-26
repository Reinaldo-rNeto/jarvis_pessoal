<#
  Partes usadas pelo instalar.ps1 e pelo desinstalar.ps1. Sozinho, este arquivo não faz nada.

  O que tem: a pasta do projeto, a pergunta de sim ou não, a medida de pastas e a conferência de caminho antes de apagar.
#>
$ErrorActionPreference = 'Stop'
# Acentos certos no terminal, também no texto que vem do Python e do Node
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }

$Raiz = Split-Path -Parent $PSScriptRoot
$ModelosWhisper = Join-Path $Raiz 'teste_ultron\modelos'

# Só "s" ou "sim" vale como sim. Enter vazio é não.
function Perguntar([string]$Pergunta) {
  return ((Read-Host "$Pergunta (s/n)") -match '^\s*(s|sim)\s*$')
}

function Medir([string]$Caminho) {
  if (-not (Test-Path -LiteralPath $Caminho)) { return 0 }
  $soma = (Get-ChildItem -LiteralPath $Caminho -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  if ($soma) { return [double]$soma } else { return 0 }
}

function Texto-Tamanho([double]$Bytes) {
  if ($Bytes -ge 1GB) { return '{0:N1} GB' -f ($Bytes / 1GB) }
  if ($Bytes -ge 1MB) { return '{0:N0} MB' -f ($Bytes / 1MB) }
  return 'menos de 1 MB'
}

# O caminho está mesmo dentro da pasta mãe? Evita apagar fora do lugar por um caminho vazio ou com "..".
function Esta-Dentro([string]$Caminho, [string]$Mae) {
  if (-not $Caminho -or -not $Mae) { return $false }
  $c = [IO.Path]::GetFullPath($Caminho).TrimEnd('\')
  $m = [IO.Path]::GetFullPath($Mae).TrimEnd('\') + '\'
  return $c.StartsWith($m, [StringComparison]::OrdinalIgnoreCase)
}
