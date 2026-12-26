/*
  Executores do Ultron: a parte que mexe de verdade no PC. Abre programas, pastas e sites, controla volume e
  mídia, tira print, cuida dos lembretes, das preferências e das correções, fecha programas, bloqueia a tela e suspende o PC.

  O que faz: recebe um pedido já conferido pelo acoes.js e executa. O que abrir sai do cadastro do config.json.
  Só roda no modo real (menos os lembretes, as preferências e as correções, que valem sempre) e com o pânico desligado; quem garante isso é o acoes.js, antes de chamar aqui.
  Fechar, bloquear e suspender só chegam aqui depois do ok, também garantido por ele.
  Como testar:  npm test

  Perguntas rápidas:
  - Dá para o pedido trazer um caminho ou um comando? Não. Ele traz só a chave, e o resto sai do cadastro.
  - Por que sem shell? Um shell interpretaria sinais como & e %. Sem ele, os argumentos chegam iguais ao cadastro.
  - E aplicativo da Microsoft Store? Ele não tem um .exe que dê para abrir direto. Quem abre é o Explorador do Windows, pelo código do cadastro.
  - Como ele digita no Chrome? O sistema.ps1 traz o Chrome para a frente e escreve no campo em que o cursor está. Antes de cada pedaço
    ele confere se a janela da frente ainda é o Chrome; se não for, para.
  - E abrir abas? O Chrome recebe o endereço e abre na janela que já existe. Sem o Chrome no cadastro, vale o navegador padrão.
  - Fechar o Ultron fecha o que ele abriu? Não. O programa fica independente.
  - E programa que pede administrador? Não abre, e o Ultron avisa que não conseguiu.
  - "Pronto" garante que o programa está funcionando? Garante que o Windows o iniciou. Depois disso é com ele.
  - Como o volume e a mídia funcionam? Pelo sistema.ps1, que só aceita as ações da lista dele e um número de 0 a 100.
  - Fechar um programa pode perder trabalho? Ele recebe o mesmo pedido do X da janela e pode perguntar se quer salvar.
    Nunca é encerrado à força. Se continuar aberto, o Ultron avisa.
  - Onde ficam os prints? Na pasta Ultron, dentro da sua pasta Imagens. Nunca substitui um print antigo.
*/
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');

// Caminho completo, para nunca pegar outro "powershell" que esteja no PATH
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
// Códigos de saída do sistema.ps1 que têm uma frase própria
const AVISOS = { 3: 'Não achei nenhum player aberto.', 4: 'Esse programa não está aberto.', 5: 'O Chrome não está aberto.', 6: 'Não consegui ir para o Chrome. Clique no campo e peça de novo.', 7: 'Parei de digitar: outra janela veio para a frente.' };
const EXPLORADOR = path.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe');
const BUSCA = { google: 'https://www.google.com/search?q=', youtube: 'https://www.youtube.com/results?search_query=', maps: 'https://www.google.com/maps/search/' };

// Abre um programa sem shell e sem prender o Ultron a ele
const abrirExe = (caminho, argumentos) => new Promise((certo, errado) => {
  // Sem windowsHide: no Windows ele esconderia também a janela do programa aberto
  const filho = spawn(caminho, argumentos, { cwd: path.dirname(caminho), shell: false, detached: true, stdio: 'ignore' });
  filho.once('error', errado); // não existe, sem permissão ou pede administrador
  filho.once('spawn', () => { filho.unref(); certo(); });
});

// Falha com um motivo que a tela pode mostrar. As outras aparecem só como "Não consegui fazer isso."
const falhaClara = (aviso) => Object.assign(new Error(aviso), { aviso });

// Chama o sistema.ps1 e devolve o que ele escreveu. Os argumentos vão separados, sem shell.
function rodarSistema(...argumentos) {
  return new Promise((certo, errado) => {
    const tudo = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'sistema.ps1'), ...argumentos.map(String)];
    // Suspender só responde quando o PC volta, talvez horas depois: ali o limite de tempo daria falha falsa
    execFile(POWERSHELL, tudo, { windowsHide: true, timeout: argumentos[0] === 'suspender' ? 0 : 15000 }, (erro, saida, detalhe) => {
      if (!erro) return certo(saida.trim());
      errado(Object.hasOwn(AVISOS, erro.code) ? falhaClara(AVISOS[erro.code]) : new Error(detalhe.trim() || erro.message));
    });
  });
}

// "Print 2026-12-23 18-40-05-123.png", na hora do PC
function nomeDoPrint(d = new Date()) {
  const n = (v, casas = 2) => String(v).padStart(casas, '0');
  return `Print ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}-${n(d.getMinutes())}-${n(d.getSeconds())}-${n(d.getMilliseconds(), 3)}.png`;
}

/*
  Tudo o que toca no Windows vem de fora, para o teste poder usar um de mentira:
  shell:       o do Electron, com openPath e openExternal
  capturar:    função que devolve o print em PNG
  pastaPrints: onde gravar os prints
  lembretes:   o que o criarLembretes devolve
  preferencias: o que o criarPreferencias devolve
  correcoes:   o que o criarCorrecoes devolve
  avisos:      o que o criarAvisos devolve
  sistema:     quem chama o sistema.ps1
  iniciar:     quem abre um .exe
  sairDaFrente: tira o Ultron de cima antes de digitar
  Cada executor pode devolver a frase que o Ultron mostra. Sem frase, sai "Pronto."
*/
function criarExecutores({ shell, capturar, pastaPrints, lembretes, preferencias, correcoes, avisos, sistema = rodarSistema, iniciar = abrirExe, sairDaFrente = async () => {} }) {
  const volume = async (...pedido) => `Volume em ${await sistema(...pedido)}%.`;
  const midia = (nome) => async () => { await sistema(nome); };
  // O endereço vai como um argumento só e sempre começa com https, então nunca vira uma opção do Chrome
  const noChrome = (url, { programas }) => (programas?.chrome?.caminho ? iniciar(programas.chrome.caminho, [url]) : shell.openExternal(url));
  // O texto vai em base64: assim aspas, acentos e um traço no começo chegam iguais ao PowerShell
  const digitar = async (texto, enter, { programas }) => {
    if (!programas?.chrome?.caminho) throw falhaClara('Falta cadastrar o Chrome no config.json.');
    await sairDaFrente();
    await sistema('digitar', '-Caminho', programas.chrome.caminho, '-Texto', Buffer.from(texto, 'utf8').toString('base64'), ...(enter ? ['-Enter'] : []));
    return enter ? 'Digitei e apertei Enter.' : 'Digitei no Chrome.';
  };
  return {
    abrir_programa({ programa }, { programas }) {
      const { caminho, argumentos, aplicativo } = programas[programa];
      return aplicativo ? iniciar(EXPLORADOR, [`shell:AppsFolder\\${aplicativo}`]) : iniciar(caminho, argumentos);
    },

    async abrir_aba({ endereco }, cadastro) { await noChrome(new URL(endereco).href, cadastro); return `Abri ${new URL(endereco).hostname.replace(/^www\./, '')}.`; },
    async pesquisar({ texto, onde }, cadastro) { await noChrome(BUSCA[onde] + encodeURIComponent(texto), cadastro); return 'Pesquisa aberta.'; },
    async nova_aba(_p, { programas }) {
      if (!programas?.chrome?.caminho) throw falhaClara('Falta cadastrar o Chrome no config.json.');
      await sairDaFrente();
      try { await sistema('nova_aba', '-Caminho', programas.chrome.caminho); } catch (e) { // Chrome fechado: abrir já traz uma aba nova
        if (e.aviso !== AVISOS[5]) throw e;
        await iniciar(programas.chrome.caminho, []);
      }
      return 'Aba nova aberta.';
    },
    digitar: ({ texto }, cadastro) => digitar(texto, false, cadastro),
    digitar_enter: ({ texto }, cadastro) => digitar(texto, true, cadastro), // só chega aqui depois do ok

    async abrir_pasta({ pasta }, { pastas }) {
      const { caminho } = pastas[pasta];
      // O openPath executa arquivos (.bat, .exe). Por isso só passa o que é pasta mesmo.
      if (!(await fs.stat(caminho)).isDirectory()) throw new Error('o caminho cadastrado não é uma pasta');
      const erro = await shell.openPath(caminho); // devolve o texto do erro, ou vazio se abriu
      if (erro) throw new Error(erro);
    },

    // O endereço já foi conferido ao ler o config: só https, sem usuário nem senha
    abrir_site: ({ site }, cadastro) => noChrome(cadastro.sites[site].endereco, cadastro),

    volume_aumentar: () => volume('volume_aumentar'),
    volume_baixar: () => volume('volume_baixar'),
    volume_definir: ({ nivel }) => volume('volume_definir', nivel),
    async volume_silenciar() { await sistema('volume_silenciar'); return 'Som desligado.'; },

    midia_tocar: midia('midia_tocar'),
    midia_pausar: midia('midia_pausar'),
    midia_proxima: midia('midia_proxima'),
    midia_anterior: midia('midia_anterior'),

    async tirar_print() {
      const imagem = await capturar();
      await fs.mkdir(pastaPrints, { recursive: true });
      await fs.writeFile(path.join(pastaPrints, nomeDoPrint()), imagem, { flag: 'wx' }); // wx: falha em vez de substituir
      return 'Print salvo em Imagens, pasta Ultron.';
    },

    async anotar_lembrete(p) { return lembretes.guardar(p); }, // devolve a frase com o dia e a hora
    async concluir_lembrete({ aviso }) { return avisos.concluir(aviso); },
    async adiar_lembrete({ aviso }) { return avisos.adiar(aviso); },

    async guardar_preferencia({ texto }) { return preferencias.guardar(texto); },
    async esquecer_preferencia({ texto }) { return preferencias.esquecer(texto); }, // só chega aqui depois do ok

    async guardar_correcao({ de, para }) { return correcoes.guardar(de, para); },
    async editar_correcao({ de, para }) { return correcoes.editar(de, para); },
    async esquecer_correcao({ de }) { return correcoes.esquecer(de); },
    async desfazer_correcao() { return correcoes.desfazer(); },
    async guardar_atalho({ frase, pedido }) { return correcoes.guardarAtalho(frase, pedido); },
    async esquecer_atalho({ frase }) { return correcoes.esquecerAtalho(frase); },
    async desfazer_atalho() { return correcoes.desfazerAtalho(); },
    async guardar_estilo({ estilo }) { return correcoes.guardarEstilo(estilo); },
    async esquecer_estilo() { return correcoes.esquecerEstilo(); },

    async fechar_programa({ programa }, { programas }) {
      const { nome, caminho, janela, aplicativo } = programas[programa];
      const quem = aplicativo ? ['-Pacote', aplicativo.split('!')[0]] : ['-Caminho', caminho, ...(janela ? ['-Janela', janela] : [])];
      const como = await sistema('fechar_programa', ...quem);
      if (como === 'fechou') return `Fechei: ${nome}.`;
      if (como === 'fundo') return 'Fechei a janela. Segue em segundo plano.'; // Steam e Discord ficam perto do relógio
      if (como === 'aberto') throw falhaClara('Ainda aberto. Veja se ele pede para salvar.');
      throw new Error('resposta inesperada do sistema.ps1');
    },
    async bloquear_tela() { await sistema('bloquear_tela'); },
    async suspender() { await sistema('suspender'); },
  };
}

module.exports = { criarExecutores, rodarSistema };
