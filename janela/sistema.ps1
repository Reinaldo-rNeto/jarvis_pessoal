<#
  Volume, mídia, digitar no Chrome, fechar programa, bloquear e suspender no Windows, para o Ultron.

  O que faz: executa UMA ação da lista fechada abaixo e termina. Quem chama é o executores.js.
  Como usar à mão, na pasta janela:
    powershell -NoProfile -ExecutionPolicy Bypass -File sistema.ps1 volume_definir 40
    powershell -NoProfile -ExecutionPolicy Bypass -File sistema.ps1 midia_pausar
    powershell -NoProfile -ExecutionPolicy Bypass -File sistema.ps1 fechar_programa -Caminho "C:\pasta\programa.exe"
    powershell -NoProfile -ExecutionPolicy Bypass -File sistema.ps1 nova_aba -Caminho "C:\pasta\chrome.exe"

  O que devolve: nas ações de volume, escreve o nível final (0 a 100). Em fechar_programa, escreve "fechou",
  "fundo" (sem janela, mas ainda rodando) ou "aberto" (a janela continua lá, talvez pedindo para salvar).
  Código de saída: 0 deu certo, 3 não há nenhum player aberto, 4 o programa não está aberto, 5 o Chrome não está aberto,
  6 o Windows não deixou trazer o Chrome para a frente, 7 outra janela veio para a frente no meio, 1 qualquer outra falha.

  Perguntas rápidas:
  - Por que não apertar as teclas de mídia do teclado? A tecla de play e pausa é a mesma e só alterna: pedir "pausa"
    com a música parada daria play. Aqui, pausar sempre pausa e silenciar sempre silencia.
  - Quais players funcionam? Os que aparecem no controle de mídia do Windows: Spotify, Chrome, Edge e outros.
  - Com dois players abertos, qual obedece? O que o Windows considera o atual, em geral o último usado.
  - Como o som volta depois de silenciar? Aumentando o volume ou escolhendo um nível acima de zero.
  - Fechar é à força? Não. Cada janela do programa recebe o mesmo pedido do X, e ele pode perguntar se quer salvar.
  - Como ele acha o programa? Pelo .exe do cadastro. Vale também um .exe de mesmo nome em uma subpasta, porque o
    Discord roda de lá. Se as janelas forem de outro .exe (Steam), o cadastro diz qual no campo "janela".
  - E um aplicativo da Microsoft Store? O -Pacote diz a família dele, e vale qualquer janela que rode da pasta desse pacote.
    Os que o Windows desenha dentro de outra janela, como a Calculadora, não são achados.
  - Digitar escreve onde? No campo do Chrome em que o cursor está. Vai letra por letra, como um teclado, sem usar o Ctrl+V: o que
    você copiou continua lá. Antes de cada pedaço ele confere se o Chrome ainda é a janela da frente.
  - Por que o texto vem em base64? Para aspas, acentos e sinais chegarem iguais. O Enter só vai com -Enter.
  - Suspender funciona em todo PC? Nos que têm a suspensão clássica, usa a função do Windows. Nos de suspensão moderna
    (S0) essa função falha: aqui a tela é bloqueada e apagada, e o Windows entra na suspensão moderna a partir disso.
  - O ExecutionPolicy Bypass muda o Windows? Não. Vale só para esta execução.
#>
param(
  [Parameter(Mandatory)]
  [ValidateSet('volume_aumentar', 'volume_baixar', 'volume_definir', 'volume_silenciar', 'midia_tocar', 'midia_pausar', 'midia_proxima', 'midia_anterior', 'nova_aba', 'digitar', 'fechar_programa', 'bloquear_tela', 'suspender')]
  [string]$Acao,
  [ValidateRange(0, 100)][int]$Nivel = 0,
  [string]$Caminho = '', # fechar_programa, nova_aba e digitar: o .exe cadastrado
  [string]$Janela = '', # fechar_programa: o .exe dono das janelas, quando é outro
  [ValidatePattern('^([A-Za-z0-9.-]+_[a-z0-9]{13})?$')][string]$Pacote = '', # fechar_programa: a família de um aplicativo da Microsoft Store
  [ValidatePattern('^[A-Za-z0-9+/=]*$')][string]$Texto = '', # digitar: em base64, UTF-8
  [switch]$Enter # digitar: aperta Enter no fim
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

function Usar-Janelas {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Janelas {
  delegate bool Visita(IntPtr janela, IntPtr nada);
  [DllImport("user32.dll")] static extern bool EnumWindows(Visita visita, IntPtr nada);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr janela);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr janela);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr janela, uint qual);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr janela, out uint processo);
  [DllImport("user32.dll", SetLastError = true)] static extern bool PostMessage(IntPtr janela, uint mensagem, IntPtr a, IntPtr b);
  [DllImport("user32.dll", SetLastError = true)] static extern bool LockWorkStation();
  [DllImport("user32.dll")] static extern IntPtr DefWindowProc(IntPtr janela, uint mensagem, IntPtr a, IntPtr b);
  [DllImport("powrprof.dll")] [return: MarshalAs(UnmanagedType.U1)] static extern bool IsPwrSuspendAllowed();
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acesso, bool herda, uint processo);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr aberto);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr processo, uint tipo, StringBuilder nome, ref int tamanho);

  // Caminho do .exe de um processo, ou vazio. Pede só o acesso mínimo, por isso responde até para programa de administrador.
  public static string Exe(uint processo) {
    IntPtr p = OpenProcess(0x1000, false, processo);
    if (p == IntPtr.Zero) return "";
    var nome = new StringBuilder(1024); int tamanho = nome.Capacity;
    bool certo = QueryFullProcessImageName(p, 0, nome, ref tamanho);
    CloseHandle(p);
    return certo ? nome.ToString() : "";
  }
  // Janelas principais que dá para ver: com título e sem outra janela como dona
  public static List<KeyValuePair<IntPtr, string>> Abertas() {
    var lista = new List<KeyValuePair<IntPtr, string>>();
    EnumWindows((j, nada) => {
      if (IsWindowVisible(j) && GetWindowTextLength(j) > 0 && GetWindow(j, 4) == IntPtr.Zero) {
        uint processo; GetWindowThreadProcessId(j, out processo);
        lista.Add(new KeyValuePair<IntPtr, string>(j, Exe(processo)));
      }
      return true;
    }, IntPtr.Zero);
    return lista;
  }
  public static bool Fechar(IntPtr janela) { return PostMessage(janela, 0x0112, (IntPtr)0xF060, IntPtr.Zero); } // SC_CLOSE, o clique no X. Com WM_CLOSE direto, alguns programas nem perguntam se quer salvar
  public static bool Bloquear() { return LockWorkStation(); }
  public static bool SuspensaoClassica() { return IsPwrSuspendAllowed(); }
  public static void ApagarTela(IntPtr janela) { DefWindowProc(janela, 0x0112, (IntPtr)0xF170, (IntPtr)2); } // SC_MONITORPOWER, desligar
}
'@
}

# O .exe é o do cadastro, ou um de mesmo nome dentro da pasta dele?
function Do-Programa([string]$exe) {
  if (-not $exe) { return $false }
  if ($Pacote) { # C:\Program Files\WindowsApps\Claude_1.2.3.0_x64__pzs8sxrjxfjjc\app\claude.exe
    $nome, $dono = $Pacote -split '_', 2
    return $exe -match ('\\WindowsApps\\' + [regex]::Escape($nome) + '_[^\\]+_' + [regex]::Escape($dono) + '\\')
  }
  if ($exe -eq $Caminho -or ($Janela -and $exe -eq $Janela)) { return $true }
  $pasta = [IO.Path]::GetDirectoryName($Caminho).TrimEnd('\') + '\'
  [IO.Path]::GetFileName($exe) -eq [IO.Path]::GetFileName($Caminho) -and $exe.StartsWith($pasta, [StringComparison]::OrdinalIgnoreCase)
}

function Fechar-Programa {
  if (-not $Caminho -and -not $Pacote) { throw 'faltou dizer qual programa' }
  $janelas = { @([Janelas]::Abertas() | Where-Object { Do-Programa $_.Value }) }
  $rodando = { @(Get-Process | Where-Object { Do-Programa ([Janelas]::Exe($_.Id)) }).Count -gt 0 }
  $abertas = & $janelas
  if ($abertas.Count -eq 0) { exit 4 }
  foreach ($j in $abertas) { if (-not [Janelas]::Fechar($j.Key)) { throw 'o Windows não deixou fechar essa janela' } }
  $fim = [DateTime]::UtcNow.AddSeconds(6)
  while ((& $janelas).Count -gt 0) {
    if ([DateTime]::UtcNow -ge $fim) { return 'aberto' }
    Start-Sleep -Milliseconds 200
  }
  $fim = [DateTime]::UtcNow.AddSeconds(3) # a janela some antes de o programa terminar
  while (& $rodando) {
    if ([DateTime]::UtcNow -ge $fim) { return 'fundo' }
    Start-Sleep -Milliseconds 300
  }
  'fechou'
}

function Usar-Teclado {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Teclado {
  // O tamanho precisa ser o que o Windows espera, por isso as partes do mouse estão aqui, mesmo sem uso
  [StructLayout(LayoutKind.Sequential)] struct Mouse { public int x, y; public uint dado, modo, hora; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct Tecla { public ushort codigo, letra; public uint modo, hora; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct Parte { [FieldOffset(0)] public Mouse mouse; [FieldOffset(0)] public Tecla tecla; }
  [StructLayout(LayoutKind.Sequential)] struct Entrada { public uint tipo; public Parte parte; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint quantas, Entrada[] entradas, int tamanho);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr janela);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr janela);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr janela);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr janela, int como);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr janela, out uint processo);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint uma, uint outra, bool junto);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  static Entrada Fazer(ushort codigo, ushort letra, uint modo) {
    var e = new Entrada(); e.tipo = 1;
    e.parte.tecla.codigo = codigo; e.parte.tecla.letra = letra; e.parte.tecla.modo = modo;
    return e;
  }
  static bool Mandar(Entrada[] e) { return SendInput((uint)e.Length, e, Marshal.SizeOf(typeof(Entrada))) == e.Length; }
  // Cada letra vai como um aperto e um soltar, pelo código dela: não depende do teclado estar em português
  public static bool Escrever(string pedaco) {
    var e = new Entrada[pedaco.Length * 2];
    for (int i = 0; i < pedaco.Length; i++) { e[2 * i] = Fazer(0, pedaco[i], 4); e[2 * i + 1] = Fazer(0, pedaco[i], 6); }
    return Mandar(e);
  }
  public static bool Enter() { return Mandar(new[] { Fazer(0x0D, 0, 0), Fazer(0x0D, 0, 2) }); }
  public static bool CtrlT() { return Mandar(new[] { Fazer(0x11, 0, 0), Fazer(0x54, 0, 0), Fazer(0x54, 0, 2), Fazer(0x11, 0, 2) }); }
  // O Windows só deixa trocar a janela da frente quem está ligado ao teclado dela. Por isso a ligação dura só este instante.
  public static void Trazer(IntPtr janela) {
    if (IsIconic(janela)) ShowWindow(janela, 9); // minimizada: volta ao tamanho de antes
    uint nada, dela = GetWindowThreadProcessId(GetForegroundWindow(), out nada), minha = GetCurrentThreadId();
    bool junto = dela != 0 && dela != minha && AttachThreadInput(minha, dela, true);
    try { BringWindowToTop(janela); SetForegroundWindow(janela); } finally { if (junto) AttachThreadInput(minha, dela, false); }
  }
}
'@
}

# Deixa o Chrome na frente e devolve a janela dele. A lista vem na ordem da tela: a primeira é a que você usou por último.
function Ir-Ao-Chrome {
  if (-not $Caminho) { throw 'faltou dizer onde está o Chrome' }
  $dele = @([Janelas]::Abertas() | Where-Object { $_.Value -eq $Caminho } | ForEach-Object { $_.Key })
  if ($dele.Count -eq 0) { exit 5 }
  $frente = [Teclado]::GetForegroundWindow()
  if ($dele -contains $frente) { return $frente }
  foreach ($vez in 1..3) {
    [Teclado]::Trazer($dele[0])
    Start-Sleep -Milliseconds 150
    if ([Teclado]::GetForegroundWindow() -eq $dele[0]) { Start-Sleep -Milliseconds 100; return $dele[0] } # dá tempo de o campo receber o cursor
  }
  exit 6
}

function Digitar-No-Chrome {
  $escrever = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Texto))
  if (-not $escrever -or $escrever.Length -gt 500 -or $escrever -match '\p{Cc}') { throw 'texto vazio, longo demais ou com caractere de controle' }
  $chrome = Ir-Ao-Chrome
  for ($i = 0; $i -lt $escrever.Length; $i += 20) {
    if ([Teclado]::GetForegroundWindow() -ne $chrome) { exit 7 }
    if (-not [Teclado]::Escrever($escrever.Substring($i, [Math]::Min(20, $escrever.Length - $i)))) { throw 'o Windows não aceitou a digitação' }
    Start-Sleep -Milliseconds 15
  }
  if ($Enter) {
    Start-Sleep -Milliseconds 100
    if ([Teclado]::GetForegroundWindow() -ne $chrome) { exit 7 }
    if (-not [Teclado]::Enter()) { throw 'o Windows não aceitou o Enter' }
  }
}

function Abrir-Aba {
  Ir-Ao-Chrome | Out-Null
  if (-not [Teclado]::CtrlT()) { throw 'o Windows não aceitou o atalho' }
}

function Bloquear-Tela { if (-not [Janelas]::Bloquear()) { throw 'o Windows não bloqueou a tela' } }

function Suspender-PC {
  Add-Type -AssemblyName System.Windows.Forms
  if ([Janelas]::SuspensaoClassica()) {
    if (-not [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)) { throw 'o Windows não suspendeu' }
    return
  }
  Bloquear-Tela
  Start-Sleep -Milliseconds 1500 # a tela de bloqueio aparece primeiro; apagar antes dela faria a tela acender de novo
  $dona = New-Object System.Windows.Forms.NativeWindow # janela invisível só para levar o pedido, sem avisar os outros programas
  $dona.CreateHandle((New-Object System.Windows.Forms.CreateParams))
  [Janelas]::ApagarTela($dona.Handle)
  $dona.DestroyHandle()
}

try {
  if ($Acao -like 'volume_*') { Usar-Volume }
  elseif ($Acao -like 'midia_*') { Usar-Midia }
  else {
    Usar-Janelas
    if ($Acao -in 'nova_aba', 'digitar') { Usar-Teclado }
    switch ($Acao) { 'fechar_programa' { Fechar-Programa } 'nova_aba' { Abrir-Aba } 'digitar' { Digitar-No-Chrome } 'bloquear_tela' { Bloquear-Tela } 'suspender' { Suspender-PC } }
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
