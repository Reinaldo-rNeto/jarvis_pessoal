/*
  Ajustes, conexões, "O que você sabe fazer?" e a primeira abertura. Três painéis no mesmo espaço das preferências e dos e-mails.

  O que dá para pedir: "ajustes", "conexões", "troca o microfone", "liga o modo leve", "desliga o modo leve", "o que você sabe fazer?"
  O botão "Ajustes" do rodapé e o menu da bandeja abrem o mesmo painel.
  Como testar:  npm test   (só o que ele entende; os painéis são conferidos no npm run test:janela)

  Perguntas rápidas:
  - Quem grava? O processo principal, no ajustes.js. A tela só pede, e mostra a resposta dele.
  - O modo real muda por aqui? Não. O painel só mostra como está. Quem liga é você, no config.json.
  - O que o modo leve faz? Desenha o núcleo a 30 quadros, com menos pontos, e tira o desfoque do vidro. Não mexe na voz nem nas ações.
  - Como entra uma função nova na lista? Um exemplo em FUNCOES. O teste confere se ele é entendido. cerebro: true marca o que vai para a IA.
  - Troquei de microfone e a lista não mudou? Feche e abra o Ultron: o Windows entrega a lista ao ligar.
*/
'use strict';
const FUNCOES = [
  { titulo: 'No PC', exemplos: [{ diz: 'Abre o Spotify' }, { diz: 'Volume em 40' }, { diz: 'Próxima música' }, { diz: 'Tira um print' }, { diz: 'Como está meu PC?' }] },
  { titulo: 'No Chrome', exemplos: [{ diz: 'Abre uma aba do YouTube' }, { diz: 'Pesquisa receita de bolo' }, { diz: 'Digita bom dia no Chrome' }] },
  { titulo: 'No seu dia', exemplos: [{ diz: 'Bom dia' }, { diz: 'O que tenho hoje?' }, { diz: 'Me lembra de ligar pro banco amanhã às 15h' }, { diz: 'Vai chover?' }, { diz: 'Quais as notícias?' }, { diz: 'Notícias de Pernambuco' }, { diz: 'Tem notícia sobre eclipse?' }, { diz: 'Meus e-mails' }] },
  { titulo: 'Nas suas áreas', exemplos: [{ diz: 'Procura Docker no segundo cérebro' }, { diz: 'Mostra o dashboard' }, { diz: 'Mostra o escritório' }] },
  { titulo: 'Sobre você', exemplos: [{ diz: 'Lembra que eu prefiro café sem açúcar' }, { diz: 'O que você sabe sobre mim?' }, { diz: 'Quando eu disser hora do jogo, faz abre o Spotify' }, { diz: 'Não falei doquer, falei Docker' }] },
  { titulo: 'No meu jeito', exemplos: [{ diz: 'Fala mais curto' }, { diz: 'Ativa o modo bruto' }, { diz: 'Liga o ouvindo sempre' }, { diz: 'Liga o modo leve' }, { diz: 'Ajustes' }] },
  { titulo: 'Conversa', exemplos: [{ diz: 'Me explica o que é Docker', cerebro: true }] },
];

// t: em minúsculas e sem acento. Frase inteira, para "abre as configurações do Windows" não cair aqui.
function entenderAjuste(t) {
  const f = t.replace(/^ultron[ ,]+/, '').replace(/[\s?!.]+$/, '').replace(/[ ,]+por favor$/, '');
  if (/^(?:me )?ajuda$|^o que (?:e que )?(?:voce|vc) (?:sabe fazer|faz|consegue fazer|pode fazer)$|^o que (?:eu )?(?:da|posso) (?:para |pra )?(?:te )?pedir$|^(?:(?:mostra|quais(?: sao)?) )?(?:as )?(?:suas )?funcoes$/.test(f)) return { funcoes: true };
  if (/^(?:(?:abre|abra|abrir|mostra|mostre|ver) )?(?:os |as )?(?:seus |suas )?(?:ajustes|configuracoes|conexoes)$|^(?:troca|trocar|muda|mudar|escolher) (?:o |de )?microfone$/.test(f)) return { ajustes: true };
  if (/^(?:desliga|desligar|desativa|desativar|sai|sair|tira|tirar) (?:o |do )?modo leve$/.test(f)) return { leve: false };
  if (/^(?:(?:liga|ligar|ativa|ativar|entra|entrar) (?:o |no |em )?)?modo leve$/.test(f)) return { leve: true };
  return null;
}

// ---- Daqui para baixo, só dentro da janela ----
const LATERAIS = ['sabe', 'emails', 'ajustes', 'funcoes', 'inicio']; // um por vez no mesmo espaço
function fecharLaterais(menos) {
  for (const id of LATERAIS) if (id !== menos) document.querySelector('#' + id).hidden = true;
  if (menos !== 'emails') document.querySelector('#emails-lista').replaceChildren(); // o texto dos e-mails sai da memória da tela
}
function abrirLateral(id) {
  if (area) fecharArea(true); // o painel fica atrás da área
  fecharLaterais(id);
  document.querySelector('#' + id).hidden = false;
  if (janela !== 'cheia') window.ultron.estado('cheia');
}

function elemento(tag, texto, classe) { const x = document.createElement(tag); if (texto) x.textContent = texto; if (classe) x.className = classe; return x; }
function linhaDeAjuste(nome, explica, controle) {
  const linha = elemento('div', '', 'item ajuste'), lado = elemento('span', nome);
  if (explica) lado.append(elemento('small', explica));
  linha.append(lado, controle);
  return linha;
}
function chave(nome, ligada, mudar) {
  const b = elemento('button', ligada ? 'Ligado' : 'Desligado', 'chave');
  b.type = 'button'; b.setAttribute('aria-pressed', ligada); b.setAttribute('aria-label', nome);
  b.onclick = () => { if (!ocupado) mudar(!ligada); };
  return b;
}
function escolhaDoMicrofone(a) {
  const s = document.createElement('select'), nomes = [...new Set([...a.microfones, ...(a.microfone ? [a.microfone] : [])])];
  s.setAttribute('aria-label', 'Microfone');
  for (const nome of ['', ...nomes]) {
    const o = elemento('option', !nome ? 'Padrão do Windows' : a.microfones.includes(nome) ? nome : `${nome} (não encontrado)`);
    o.value = nome; o.selected = nome === a.microfone; s.append(o);
  }
  s.disabled = !a.voz;
  s.onchange = () => mudarAjuste('microfone', s.value);
  return s;
}
function escolhaDaConversa(a) {
  const s = document.createElement('select');
  s.setAttribute('aria-label', 'Conversa sem o nome');
  for (const v of [8, 20, 30]) { const o = elemento('option', `${v} segundos`); o.value = v; o.selected = v === a.conversa; s.append(o); }
  s.onchange = () => mudarAjuste('conversa', Number(s.value));
  return s;
}
// Tudo entra com textContent: nome de microfone também vem de fora
async function escreverAjustes() {
  const a = await window.ultron.ajustes().catch(() => null), lista = document.querySelector('#ajustes-lista');
  if (!a) { lista.textContent = 'Não consegui ler os ajustes.'; return; }
  lista.replaceChildren(
    linhaDeAjuste('Microfone', !a.voz ? 'A voz está desligada.' : a.microfones.length ? '' : 'A lista aparece quando a voz terminar de abrir.', escolhaDoMicrofone(a)),
    linhaDeAjuste('Iniciar com o Windows', '', chave('Iniciar com o Windows', a.iniciar, (v) => mudarAjuste('iniciar', v))),
    linhaDeAjuste('Modo leve', 'Menos quadros e sem desfoque.', chave('Modo leve', a.leve, (v) => mudarAjuste('leve', v))),
    linhaDeAjuste('Ouvindo sempre', 'Espera você dizer Ultron.', chave('Ouvindo sempre', a.ouvindo, async (v) => { await cuidarDaEscuta({ ligar: v }); escreverAjustes(); })),
    linhaDeAjuste('Conversa sem o nome', 'Quanto ouço depois de responder.', escolhaDaConversa(a)),
    linhaDeAjuste('Modo real', 'Só muda no config.json.', elemento('b', a.modoReal ? 'Ligado' : 'Simulado')),
    linhaDeAjuste('Mostrar ou esconder', '', elemento('b', a.atalho.replaceAll('Control', 'Ctrl'))),
    linhaDeAjuste('Pânico', 'Destrava só na bandeja.', elemento('b', a.atalhoPanico.replaceAll('Control', 'Ctrl'))),
    elemento('h3', 'Conexões'),
    ...a.conexoes.map((c) => { const l = linhaDeAjuste(c.nome, c.texto, elemento('b', { ok: 'Ok', atencao: 'Atenção', falta: 'Falta' }[c.estado])); l.classList.add(c.estado); return l; }),
  );
}
async function mudarAjuste(nome, valor) {
  const r = await window.ultron.mudarAjuste(nome, valor).catch(() => null);
  if (r && r.ok && nome === 'leve') vestirLeve(valor);
  if (r && r.ok && nome === 'conversa') esperarConversa(valor);
  comoFalar(r && r.ok)(r ? r.texto : 'Não consegui mudar isso.');
  if (!document.querySelector('#ajustes').hidden) escreverAjustes();
}
function vestirLeve(sim) { ult.leve = sim; document.documentElement.classList.toggle('leve', sim); medir(); }

function abrirAjustes() { abrirLateral('ajustes'); escreverAjustes(); falar('Os ajustes estão na tela.'); }
function abrirFuncoes() {
  abrirLateral('funcoes');
  document.querySelector('#funcoes-lista').replaceChildren(...FUNCOES.flatMap(({ titulo, exemplos }) => [elemento('h3', titulo), ...exemplos.map(({ diz }) => {
    const b = elemento('button', diz, 'item exemplo');
    b.type = 'button'; b.title = 'Pôr no campo';
    b.onclick = () => { const c = document.querySelector('#cmd'); c.value = diz; c.focus(); }; // só escreve: quem manda é o seu Enter
    return b;
  })]));
  falar('Está na tela. Clique em um exemplo e aperte Enter.');
}
// A primeira abertura aparece uma vez. Qualquer botão dela encerra; fechar sem escolher deixa para a próxima.
function abrirInicio() {
  abrirLateral('inicio');
  window.ultron.ajustes().then((a) => { if (a) document.querySelector('#inicio-panico').textContent = a.atalhoPanico.replaceAll('Control', 'Ctrl'); }).catch(() => {}); // o atalho pode ter sido trocado no config.json
  falar('Sou o Ultron. Três coisas antes de começar.');
}
function encerrarInicio(depois) {
  document.querySelector('#inicio').hidden = true;
  window.ultron.mudarAjuste('apresentado', true).catch(() => {});
  apresentado = true;
  if (depois) depois(); else falar('Pronto. É só pedir.');
}
let apresentado = true; // o processo principal diz quando ainda não foi

function cuidarDoAjuste(p) {
  if (p.funcoes) return abrirFuncoes();
  if (p.ajustes) return abrirAjustes();
  return mudarAjuste('leve', p.leve);
}
if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-fechar]').forEach((b) => { b.onclick = () => { document.querySelector('#' + b.dataset.fechar).hidden = true; }; });
  document.querySelector('#abrir-ajustes').onclick = () => { if (!ocupado) abrirAjustes(); };
  document.querySelector('#inicio-ajustes').onclick = () => encerrarInicio(abrirAjustes);
  document.querySelector('#inicio-funcoes').onclick = () => encerrarInicio(abrirFuncoes);
  document.querySelector('#inicio-pronto').onclick = () => encerrarInicio();
}
if (typeof module !== 'undefined') module.exports = { FUNCOES, entenderAjuste }; // só para o teste no Node
