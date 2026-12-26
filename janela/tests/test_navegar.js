// Testes do Chrome (abas, pesquisa e digitar) e do cadastro automático de programas. Como rodar, na pasta janela: npm test
// Nada é aberto nem digitado: o Chrome e o sistema.ps1 daqui são de mentira.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { entenderChrome } = require('../tela/navegar');
const { criarAcoes, ACOES } = require('../acoes');
const { criarExecutores } = require('../executores');
const { escolher } = require('../cadastrar');
const { lerConfig } = require('../regras');

const SITES = ['YouTube', 'Gmail', 'GitHub'].map((nome) => ({ tipo: 'site', id: nome.toLowerCase(), nome, apelidos: [] }));
const site = (id) => ({ acao: 'abrir_site', parametros: { site: id } }), busca = (texto, onde = 'google') => ({ acao: 'pesquisar', parametros: { texto, onde } });
const aba = (endereco) => ({ acao: 'abrir_aba', parametros: { endereco } }), digita = (texto, enter) => ({ acao: enter ? 'digitar_enter' : 'digitar', parametros: { texto } });

test('entende abas, pesquisas e o que é para digitar', () => {
  const casos = {
    'Ultron, abre uma aba do YouTube': [site('youtube')], 'abre o gmail no chrome': [site('gmail')], 'nova aba': [{ acao: 'nova_aba', parametros: {} }], 'abre uma aba do chrome': [{ acao: 'nova_aba', parametros: {} }],
    'abre as abas do youtube, gmail e github': [site('youtube'), site('gmail'), site('github')], 'abre uma aba com o youtube e outra com o gmail': [site('youtube'), site('gmail')],
    'abre uma aba em globo.com': [aba('https://globo.com')], 'abre globo ponto com ponto br': [aba('https://globo.com.br')], 'abre uma aba do nubank': [busca('nubank')],
    'pesquisa Receita de Bolo': [busca('Receita de Bolo')], 'Pesquisa Lo-Fi no YouTube': [busca('Lo-Fi', 'youtube')], 'procura farmácia no maps': [busca('farmácia', 'maps')], 'toca Djavan no youtube': [busca('Djavan', 'youtube')],
    'Digita Olá, tudo bem? no Chrome': [digita('Olá, tudo bem?')], 'digita bom dia': [digita('bom dia')], 'escreve meu nome no chrome': [digita('meu nome')],
    'digita bom dia e aperta enter': [digita('bom dia', true)], 'digita oi no campo e envia': [digita('oi', true)],
  };
  for (const [frase, acoes] of Object.entries(casos)) assert.deepEqual(entenderChrome(frase, SITES), { acoes }, frase);
  assert.deepEqual(entenderChrome('digita', SITES), { falta: 'texto' });
  assert.deepEqual(entenderChrome('digita ' + 'a'.repeat(501), SITES), { longo: true });
});
test('não rouba os outros pedidos', () => {
  for (const f of ['procura docker', 'pesquisa docker no segundo cérebro', 'escreve um poema', 'abre o spotify', 'abre o youtube', 'abre a pasta downloads', 'abre o dashboard', 'abre http://a:b@x.com', 'busca o joão', 'fecha']) assert.equal(entenderChrome(f, SITES), null, f);
  assert.equal(entenderChrome('pesquisa docker', SITES, true), null); // com o segundo cérebro aberto, é procurar uma nota
});

function montar({ sistema = async () => '', chrome = true } = {}) {
  const feito = [], cadastro = { programas: chrome ? { chrome: { nome: 'Chrome', caminho: 'C:\\Chrome\\chrome.exe', argumentos: [] } } : {}, pastas: {}, sites: { github: { nome: 'GitHub', apelidos: [], endereco: 'https://github.com/' } }, rotinas: {} };
  const executores = criarExecutores({ shell: { openExternal: async (u) => { feito.push(['padrao', u]); } }, iniciar: async (...p) => { feito.push(['abriu', ...p]); }, sairDaFrente: async () => { feito.push(['saiu']); }, sistema: async (...p) => { feito.push(p); return sistema(...p); } });
  return { feito, acoes: criarAcoes({ cadastro, trava: { travada: () => false }, executores, modoReal: () => true, registrar() {} }) };
}
test('abre no Chrome, com o endereço num argumento só', async () => {
  const { feito, acoes } = montar();
  await acoes.pedir('abrir_site', { site: 'github' }); await acoes.pedir('abrir_aba', { endereco: 'https://globo.com' });
  await acoes.pedir('pesquisar', { texto: 'pão & "queijo" --x', onde: 'youtube' });
  assert.deepEqual(feito, [['https://github.com/'], ['https://globo.com/'], ['https://www.youtube.com/results?search_query=p%C3%A3o%20%26%20%22queijo%22%20--x']].map((args) => ['abriu', 'C:\\Chrome\\chrome.exe', args]));
  const sem = montar({ chrome: false });
  await sem.acoes.pedir('abrir_site', { site: 'github' });
  assert.deepEqual(sem.feito, [['padrao', 'https://github.com/']]);
  assert.match((await sem.acoes.pedir('digitar', { texto: 'oi' })).texto, /Falta cadastrar o Chrome/);
});
test('endereço estranho é barrado', async () => {
  const { feito, acoes } = montar();
  for (const endereco of ['http://globo.com', 'javascript:alert(1)', 'file:///C:/x', 'https://a:b@globo.com', 'https://127.0.0.1', 'https://localhost', 'https://globo.com:8080', 'https://[::1]/', '--app=https://x.com', '', 5, 'https://a.com/' + 'x'.repeat(300)]) assert.equal((await acoes.pedir('abrir_aba', { endereco })).resultado, 'barrada', String(endereco));
  assert.equal((await acoes.pedir('pesquisar', { texto: 'x', onde: 'toString' })).resultado, 'barrada');
  assert.deepEqual(feito, []);
});
test('digita em base64, sai da frente antes e só aperta Enter com o ok', async () => {
  const { feito, acoes } = montar();
  assert.equal((await acoes.pedir('digitar', { texto: '-Enter "é"' })).texto, 'Digitei no Chrome.');
  const [saiu, pedido] = feito;
  assert.deepEqual(saiu, ['saiu']);
  assert.deepEqual(pedido.slice(0, 4), ['digitar', '-Caminho', 'C:\\Chrome\\chrome.exe', '-Texto']);
  assert.equal(Buffer.from(pedido[4], 'base64').toString(), '-Enter "é"');
  assert.equal(pedido.length, 5); // sem o -Enter de verdade
  const pergunta = await acoes.pedir('digitar_enter', { texto: 'Oi' });
  assert.equal(pergunta.resultado, 'confirmar'); assert.match(pergunta.texto, /Enter.*Oi/); assert.equal(feito.length, 2);
  await acoes.responder(pergunta.codigo, true);
  assert.equal(feito.at(-1).at(-1), '-Enter');
  for (const texto of ['a\nb', 'a\tb', ' a', '', 'a'.repeat(501), 'a\u2028b']) assert.equal((await acoes.pedir('digitar', { texto })).resultado, 'barrada', JSON.stringify(texto));
});
test('nova aba com o Chrome fechado abre o Chrome', async () => {
  const { feito, acoes } = montar({ sistema: async () => { throw Object.assign(new Error('x'), { aviso: 'O Chrome não está aberto.' }); } });
  assert.equal((await acoes.pedir('nova_aba', {})).resultado, 'feita');
  assert.deepEqual(feito.at(-1), ['abriu', 'C:\\Chrome\\chrome.exe', []]);
});
test('aplicativo da Microsoft Store: cadastra, abre pelo Explorador e fecha pelo pacote', async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-')); t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json'), ler = (x) => { fs.writeFileSync(arq, JSON.stringify({ programas: { x: { nome: 'X', ...x } } })); return lerConfig(arq).programas; };
  const aplicativo = 'Claude_pzs8sxrjxfjjc!Claude';
  assert.deepEqual(ler({ aplicativo }), { x: { nome: 'X', apelidos: [], aplicativo } });
  for (const ruim of [{ aplicativo: 'x' }, { aplicativo: 'Claude_pzs8sxrjxfjjc!a b' }, { aplicativo: '..\\x_pzs8sxrjxfjjc!a' }, { aplicativo, caminho: 'C:/a.exe' }, { aplicativo: 5 }]) assert.deepEqual(ler(ruim), {}, JSON.stringify(ruim));
  const feito = [], ex = criarExecutores({ shell: {}, iniciar: async (...p) => { feito.push(p); }, sistema: async (...p) => { feito.push(p); return 'fechou'; } }), c = { programas: { x: { nome: 'X', aplicativo } } };
  await ex.abrir_programa({ programa: 'x' }, c); await ex.fechar_programa({ programa: 'x' }, c);
  assert.match(feito[0][0], /explorer\.exe$/); assert.deepEqual(feito[0][1], ['shell:AppsFolder\\Claude_pzs8sxrjxfjjc!Claude']);
  assert.deepEqual(feito[1], ['fechar_programa', '-Pacote', 'Claude_pzs8sxrjxfjjc']);
});
test('o cadastro automático traz só programa novo e de uso comum', () => {
  const config = { programas: { chrome: { nome: 'Google Chrome', apelidos: ['navegador'], caminho: 'C:/Program Files/Google/Chrome/Application/chrome.exe' } }, sites: { drive: { nome: 'Drive' } } };
  const novos = escolher([
    { nome: 'Google Chrome', caminho: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' }, { nome: 'Claude', aplicativo: 'Claude_pzs8sxrjxfjjc!Claude' }, { nome: 'Epic Games Launcher', caminho: 'C:\\Epic\\EpicGamesLauncher.exe' },
    { nome: 'Google Drive', caminho: 'C:\\Drive\\drive.exe' }, { nome: 'Uninstall Audacity', caminho: 'C:\\a\\unins.exe' }, { nome: 'Editor do Registro', caminho: 'C:\\Windows\\regedit.exe' }, { nome: 'Prompt de Comando', caminho: 'C:\\Windows\\cmd.exe' },
    { nome: 'Windows PowerShell', caminho: 'C:\\Windows\\powershell.exe' }, { nome: 'Serviço X', caminho: 'C:\\x.exe', pasta: 'Administrative Tools' }, { nome: 'Torto', caminho: '\\\\rede\\a.exe' }, { nome: 'Epic de novo', caminho: 'c:\\epic\\epicgameslauncher.exe' }, {},
  ], config);
  assert.deepEqual(novos, {
    claude: { nome: 'Claude', apelidos: [], aplicativo: 'Claude_pzs8sxrjxfjjc!Claude' },
    'epic-games-launcher': { nome: 'Epic Games Launcher', apelidos: ['epic', 'epic games'], caminho: 'C:/Epic/EpicGamesLauncher.exe', argumentos: [] },
    'google-drive': { nome: 'Google Drive', apelidos: [], caminho: 'C:/Drive/drive.exe', argumentos: [] }, // "drive" já é o site
  });
  assert.equal(ACOES.digitar_enter.risco, 'confirmar');
});
