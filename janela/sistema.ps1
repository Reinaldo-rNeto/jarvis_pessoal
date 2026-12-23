<#
  Volume e mídia do Windows, para o Ultron.

  O que faz: executa UMA ação da lista fechada abaixo e termina. Quem chama é o executores.js.
  Como usar à mão, na pasta janela:
    powershell -NoProfile -ExecutionPolicy Bypass -File sistema.ps1 volume_definir 40
    powershell -NoProfile -ExecutionPolicy Bypass -File sistema.ps1 midia_pausar

  O que devolve: nas ações de volume, escreve o nível final (0 a 100).
  Código de saída: 0 deu certo, 3 não há nenhum player aberto, 1 qualquer outra falha.

  Perguntas rápidas:
  - Por que não apertar as teclas de mídia do teclado? A tecla de play e pausa é a mesma e só alterna: pedir "pausa"
    com a música parada daria play. Aqui, pausar sempre pausa e silenciar sempre silencia.
  - Quais players funcionam? Os que aparecem no controle de mídia do Windows: Spotify, Chrome, Edge e outros.
  - Com dois players abertos, qual obedece? O que o Windows considera o atual, em geral o último usado.
  - Como o som volta depois de silenciar? Aumentando o volume ou escolhendo um nível acima de zero.
  - O ExecutionPolicy Bypass muda o Windows? Não. Vale só para esta execução.
#>
param(
  [Parameter(Mandatory)]
  [ValidateSet('volume_aumentar', 'volume_baixar', 'volume_definir', 'volume_silenciar', 'midia_tocar', 'midia_pausar', 'midia_proxima', 'midia_anterior')]
  [string]$Acao,
  [ValidateRange(0, 100)][int]$Nivel = 0
)
$ErrorActionPreference = 'Stop'
$PASSO = 10 # quanto "aumenta" e "abaixa" mudam, em pontos

function Usar-Volume {
  # Interfaces de áudio do Windows. A ordem das funções é a do sistema e não pode mudar; as vN são as que não usamos.
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IVolume {
  void v1(); void v2(); void v3(); void v4();
  void Definir(float nivel, IntPtr contexto);
  void v6();
  void Ler(out float nivel);
  void v8(); void v9(); void v10(); void v11();
  void Silenciar([MarshalAs(UnmanagedType.Bool)] bool sim, IntPtr contexto);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISaida { void Ativar(ref Guid id, int contexto, IntPtr parametros, [MarshalAs(UnmanagedType.IUnknown)] out object volume); }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISaidas { void v1(); void Padrao(int fluxo, int papel, out ISaida saida); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class Saidas { }
public static class Som {
  static IVolume Pegar() {
    ISaida saida; object volume; Guid id = typeof(IVolume).GUID;
    ((ISaidas)new Saidas()).Padrao(0, 1, out saida); // a saída de som padrão
    saida.Ativar(ref id, 23, IntPtr.Zero, out volume);
    return (IVolume)volume;
  }
  public static int Ler() { float n; Pegar().Ler(out n); return (int)Math.Round(n * 100); }
  public static void Definir(int nivel) { Pegar().Definir(nivel / 100f, IntPtr.Zero); }
  public static void Silenciar(bool sim) { Pegar().Silenciar(sim, IntPtr.Zero); }
}
'@
  switch ($Acao) {
    'volume_silenciar' { [Som]::Silenciar($true) }
    'volume_baixar' { [Som]::Definir([Math]::Max(0, [Som]::Ler() - $PASSO)) }
    default {
      $novo = if ($Acao -eq 'volume_definir') { $Nivel } else { [Math]::Min(100, [Som]::Ler() + $PASSO) }
      [Som]::Definir($novo)
      if ($novo -gt 0) { [Som]::Silenciar($false) } # quem pede volume quer ouvir
    }
  }
  [Som]::Ler()
}

function Usar-Midia {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $gerente = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  # Essas funções do Windows respondem depois; o AsTask deixa esperar a resposta aqui, por até 5 segundos
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  function Esperar($operacao, $tipo) {
    $tarefa = $asTask.MakeGenericMethod($tipo).Invoke($null, @($operacao))
    if (-not $tarefa.Wait(5000)) { throw 'o Windows demorou a responder' }
    $tarefa.Result
  }
  $player = (Esperar ($gerente::RequestAsync()) $gerente).GetCurrentSession()
  if ($null -eq $player) { exit 3 }
  $pedido = switch ($Acao) {
    'midia_tocar' { $player.TryPlayAsync() }
    'midia_pausar' { $player.TryPauseAsync() }
    'midia_proxima' { $player.TrySkipNextAsync() }
    'midia_anterior' { $player.TrySkipPreviousAsync() }
  }
  if (-not (Esperar $pedido ([bool]))) { throw 'o player não aceitou o pedido' }
}

try {
  if ($Acao -like 'volume_*') { Usar-Volume } else { Usar-Midia }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
