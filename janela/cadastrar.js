/*
  Cadastrar: acha os programas instalados neste PC e põe no config.json os que faltam.

  O que faz:
    1. lê os atalhos do menu Iniciar e os aplicativos da Microsoft Store;
    2. tira desinstaladores, manuais, ferramentas de administrador e o que já está cadastrado;
    3. mostra a lista numerada e pergunta. Sem a sua resposta, nada muda;
    4. guarda uma cópia do config.json (config.anterior.json) e grava.

  Como usar, na pasta janela (ou dois cliques em cadastrar.bat):
    node cadastrar.js            mostra a lista e pergunta
    node cadastrar.js --ver      só mostra
  Depois, feche e abra o Ultron.
  Como testar:  npm test

  Perguntas rápidas:
  - Posso rodar de novo? Sim, sempre que instalar um programa. O que já está cadastrado não muda.
  - Ele abre ou instala alguma coisa? Não. Só lê o menu Iniciar.
  - Por que Prompt de Comando, PowerShell e Editor do Registro ficam de fora? São ferramentas de administrador. Se quiser um deles
    mesmo assim, cadastre à mão no config.json.
  - Entrou um programa que não quero. Como tiro? Apague o bloco dele no config.json.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const CONFIG = path.join(__dirname, 'config.json');
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
// Devolve [{ nome, caminho }] dos atalhos sem argumentos e [{ nome, aplicativo }] dos aplicativos da Store
const LISTAR = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$shell = New-Object -ComObject WScript.Shell
$lista = @()
foreach ($pasta in [Environment]::GetFolderPath('CommonPrograms'), [Environment]::GetFolderPath('Programs')) {
  Get-ChildItem -LiteralPath $pasta -Recurse -Filter *.lnk | ForEach-Object {
    $a = $shell.CreateShortcut($_.FullName)
    if ($a.TargetPath -like '*.exe' -and -not $a.Arguments -and (Test-Path -LiteralPath $a.TargetPath)) { $lista += @{ nome = $_.BaseName; caminho = $a.TargetPath; pasta = $_.Directory.Name } }
  }
}
Get-StartApps | Where-Object { $_.AppID -match '^[^\\\\/]+_[a-z0-9]{13}!' } | ForEach-Object { $lista += @{ nome = $_.Name; aplicativo = $_.AppID } }
ConvertTo-Json -Compress -InputObject @($lista)
`;
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
// Nomes que não são programas do dia a dia
const FORA = /\b(uninstall|desinstal\w*|manual|manuals|docs|documentation|help|ajuda|faqs?|release notes|website|readme|novidades|o que ha de novo|support center|setup|install|instalar|command prompt|prompt de comando|powershell|registro|registry|odbc|iscsi|servicos|gerenciamento|diagnostico|politica de seguranca|configuracao do sistema|visualizador de eventos|agendador|desfragmentar|limpeza de disco|unidade de recuperacao|monitor de recursos|monitor de desempenho|informacoes do sistema|gravador de passos|obter ajuda|introducao|hub de comentarios|git (?:cmd|gui|bash)|idle|python|node\.js)\b/;
const PASTAS_FORA = /^(administrative tools|ferramentas administrativas|windows powershell|system tools|accessibility|startup|inicializar)$/;
// Como você costuma chamar cada um
const APELIDOS = {
  'google chrome': ['chrome', 'navegador'], 'microsoft edge': ['edge'], 'epic games launcher': ['epic', 'epic games'], 'rockstar games launcher': ['rockstar'], 'microsoft teams': ['teams'],
  'visual studio code': ['vs code', 'code'], 'obs studio': ['obs'], 'power bi desktop': ['power bi'], 'bloco de notas': ['notepad'], 'explorador de arquivos': ['explorador', 'meus arquivos'], 'microsoft to do': ['to do', 'tarefas'],
  'armoury crate': ['armoury'], 'google drive': ['drive'], 'reprodutor multimidia': ['player'], 'ferramenta de captura': ['captura de tela'],
};
const VALE = /^[a-z]:\\[^<>:"|?*\x00-\x1f]*\.exe$/i, STORE = /^[A-Za-z0-9.-]{2,60}_[a-z0-9]{13}![A-Za-z0-9._-]{1,80}$/; // as mesmas regras do regras.js

// achados: o que o LISTAR devolve. config: o que está no arquivo. Devolve { id: cadastro } só do que é novo.
function escolher(achados, config) {
  const atuais = Object.entries(config.programas || {}), novos = {};
  const nomes = new Set([...atuais, ...Object.entries(config.pastas || {}), ...Object.entries(config.sites || {})].flatMap(([id, i]) => [id, i.nome, ...(i.apelidos || [])]).filter(Boolean).map(semAcento));
  const usados = new Set(atuais.flatMap(([, i]) => [i.caminho && path.win32.normalize(i.caminho).toLowerCase(), i.aplicativo?.toLowerCase()]).filter(Boolean));
  for (const { nome, caminho, aplicativo, pasta } of achados) {
    if (typeof nome !== 'string') continue;
    const n = semAcento(nome), quem = (aplicativo || (caminho ? path.win32.normalize(caminho) : '')).toLowerCase();
    if (!n || nome.length > 60 || FORA.test(n) || (pasta && PASTAS_FORA.test(semAcento(pasta))) || !(aplicativo ? STORE.test(aplicativo) : VALE.test(caminho || ''))) continue;
    if (usados.has(quem) || nomes.has(n)) continue;
    const base = n.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36);
    if (!base) continue;
    let id = base; for (let i = 2; Object.hasOwn(novos, id) || Object.hasOwn(config.programas || {}, id); i++) id = `${base}-${i}`;
    const apelidos = (APELIDOS[n] || []).filter((a) => !nomes.has(a)); // apelido já usado por outro daria "qual deles?"
    novos[id] = { nome: nome.trim(), apelidos, ...(aplicativo ? { aplicativo } : { caminho: caminho.replaceAll('\\', '/'), argumentos: [] }) };
    usados.add(quem); [n, ...apelidos].forEach((x) => nomes.add(x));
  }
  return novos;
}

async function main() {
  let config;
  try { config = JSON.parse(fs.readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, '')); } catch (e) {
    console.log(e.code === 'ENOENT' ? 'Não achei o config.json. Copie o config.exemplo.json com esse nome primeiro.' : 'O config.json tem um erro de escrita. Não mudei nada.');
    process.exitCode = 1; return;
  }
  console.log('Procurando programas no menu Iniciar...');
  const saida = execFileSync(POWERSHELL, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(LISTAR, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, maxBuffer: 1e7, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
  const novos = Object.entries(escolher(JSON.parse(saida), config)).sort(([, a], [, b]) => a.nome.localeCompare(b.nome));
  if (!novos.length) return console.log('Não achei nenhum programa novo. Já está tudo cadastrado.');
  console.log('\nAinda não cadastrados:');
  novos.forEach(([, i], n) => console.log(`  ${String(n + 1).padStart(3)}  ${i.nome}${i.apelidos.length ? ` (${i.apelidos.join(', ')})` : ''}`));
  if (process.argv.includes('--ver')) return;
  const leitor = require('node:readline/promises').createInterface({ input: process.stdin, output: process.stdout });
  const resposta = semAcento(await leitor.question('\nEnter cadastra todos. Para escolher, digite os números (ex.: 1 4 7). "n" cancela: '));
  leitor.close();
  if (/^n(ao)?$/.test(resposta)) return console.log('Certo. Nada mudou.');
  const numeros = new Set((resposta.match(/\d+/g) || []).map(Number));
  if (resposta && !numeros.size) return console.log('Não entendi. Nada mudou.');
  const certos = novos.filter((_, n) => !numeros.size || numeros.has(n + 1));
  if (!certos.length) return console.log('Nenhum desses números está na lista. Nada mudou.');
  config.programas = { ...config.programas, ...Object.fromEntries(certos) };
  fs.copyFileSync(CONFIG, path.join(__dirname, 'config.anterior.json'));
  fs.writeFileSync(CONFIG + '.novo', JSON.stringify(config, null, 2) + '\n');
  fs.renameSync(CONFIG + '.novo', CONFIG); // troca de uma vez: uma queda no meio não deixa pela metade
  console.log(`\nCadastrei ${certos.length}. Feche e abra o Ultron para valer.`);
}

module.exports = { escolher, LISTAR };
if (require.main === module) main().catch((e) => { console.log('Não consegui terminar:', e.message); process.exitCode = 1; });
