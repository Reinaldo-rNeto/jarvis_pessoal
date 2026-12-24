<#
  Cifra e decifra um texto com o DPAPI, a proteção do próprio Windows. Quem chama é o cofre.js.

  O que faz: lê base64 da entrada padrão e escreve base64 na saída. O segredo nunca vai na linha de comando,
  porque ela aparece para outros programas no Gerenciador de Tarefas.
  Como testar, na pasta integracoes:  npm test

  Perguntas rápidas:
  - Onde está a senha da cifra? Com o Windows, ligada ao seu usuário. O Ultron não guarda nenhuma.
  - Outro usuário ou outro PC abre o arquivo? Não.
  - E um programa rodando com o seu usuário? Esse consegue. É o limite do DPAPI.
#>
param([Parameter(Mandatory)][ValidateSet('cifrar', 'decifrar')][string]$Acao)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Security
  $entrada = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())
  $dono = [Security.Cryptography.DataProtectionScope]::CurrentUser
  $saida = if ($Acao -eq 'cifrar') { [Security.Cryptography.ProtectedData]::Protect($entrada, $null, $dono) }
  else { [Security.Cryptography.ProtectedData]::Unprotect($entrada, $null, $dono) }
  [Console]::Out.Write([Convert]::ToBase64String($saida))
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
