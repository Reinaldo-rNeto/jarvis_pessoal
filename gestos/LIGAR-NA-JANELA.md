# Ligar os gestos na janela do Ultron

O que falta em cada arquivo de `janela/` para a página de gestos abrir dentro do Ultron e os gestos valerem lá. Nada disto foi aplicado ainda: a pasta `janela/` não foi alterada.

**Testado em 24/12/2026** numa cópia do projeto, no Electron da própria janela, com câmera falsa e modo simulado: as trocas abaixo entraram exatamente como estão aqui, e os 222 testes da janela e o `npm run test:janela` passaram. **Falta testar** com a webcam e as mãos de verdade.

## Como fica

- A página vira a quarta área, em `ultron://gestos`, com botão no rodapé, sempre à vista na tela cheia. Na coluna da direita um quarto botão empurraria as notícias para cima do rodapé.
- A câmera só liga no clique, na página dos gestos, e só com o Ultron na tela cheia. Continua ligada ao trocar de área, com o aviso "Câmera ligada" sempre à vista.
- Sair da tela cheia desliga a câmera. É assim que ela fica desligada durante um jogo.

| Gesto | O que a janela faz |
|---|---|
| Passar a mão para o lado | Troca entre segundo cérebro, escritório e dashboard |
| Punho | Fecha a área e continua na tela cheia |
| Pinça para cima ou para baixo | `volume_aumentar` ou `volume_baixar` |
| Joia | `tirar_print` |
| Duas mãos abertas | Pânico: trava as ações. Destravar é só na bandeja |
| Pinça para o lado e pinça com as duas mãos | Só mexem no holograma, dentro da página |

## Antes de começar

1. Faça a medição guiada na página (`npm start`, em `gestos/`). Só vale ligar com 9 de 10 acertos por gesto e no máximo 1 pedido falso em 5 minutos.
2. Confira que ninguém está mexendo em `janela/`: `git status` limpo nessa pasta.
3. Rode `npm run baixar` em `gestos/`, se a pasta `vendor/` ainda não existir neste PC.

## As trocas

Em cada bloco, procure o primeiro trecho e troque pelo segundo. Cada trecho aparece uma única vez no arquivo.

### `janela/regras.js`

**1. Libera a página e os arquivos dos gestos, um por um.**

Procure:

```js
const DADOS = { cerebro: ['data.js', 'vivo.js'], escritorio: [], dashboard: ['dados.js'] };
```

Troque por:

```js
// gestos: lista fechada, sem pasta liberada. Arquivo novo na página entra aqui também.
const DADOS = { cerebro: ['data.js', 'vivo.js'], escritorio: [], dashboard: ['dados.js'], gestos: [
  ...['tela.css', 'tela.js', 'camera.js', 'detector.js', 'desenho.js', 'medidas.js', 'controle.js', 'gestos.js', 'mao.js', 'pedidos.js', 'calibracao.js', 'medicao.js', 'ponte.js', 'objetos.js', 'holograma.js'],
  ...['three.min.js', 'vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'hand_landmarker.task'].map((n) => 'vendor/' + n),
] };
```

**2. Impede que a regra geral de pastas valha para os gestos e acha o arquivo certo.**

Procure:

```js
!DADOS[u.hostname].includes(nome) && !PASTAS.test(nome)) return null;
```

Troque por:

```js
!DADOS[u.hostname].includes(nome) && (u.hostname === 'gestos' || !PASTAS.test(nome))) return null;
  if (u.hostname === 'gestos') return path.join(pastas.gestos, nome.startsWith('vendor/') ? '' : 'tela', nome);
```

**3. Reconhece a página dos gestos como área.**

Procure:

```js
(cerebro|escritorio|dashboard)\/index
```

Troque por:

```js
(cerebro|escritorio|dashboard|gestos)\/index
```

**4. Define a única permissão que passa a existir: câmera, só para os gestos.**

Procure:

```js
// Os dois únicos links que saem das áreas
```

Troque por:

```js
// A única permissão que existe na janela: câmera, sem microfone, e só para a página dos gestos.
const soCamera = (permissao, origem, tipos) => permissao === 'media' && /^ultron:\/\/gestos(\/|$)/.test(origem || '') && tipos?.length === 1 && tipos[0] === 'video';

// Os dois únicos links que saem das áreas
```

**5. Exporta a regra.**

Procure:

```js
paginaDeArea, linkLiberado, tipoDaImagem };
```

Troque por:

```js
paginaDeArea, soCamera, linkLiberado, tipoDaImagem };
```

### `janela/main.js`

**6. Importa a regra.**

Procure:

```js
paginaDeArea, linkLiberado, tipoDaImagem } = require('./regras');
```

Troque por:

```js
paginaDeArea, soCamera, linkLiberado, tipoDaImagem } = require('./regras');
```

**7. Deixa a tela mostrar a página dos gestos.**

Procure:

```js
ultron://dashboard obsidian:;
```

Troque por:

```js
ultron://dashboard ultron://gestos obsidian:;
```

**8. CSP própria: WebAssembly e leitura dos próprios arquivos, sem internet.**

Procure:

```js
let win = null, bandeja = null,
```

Troque por:

```js
// Os gestos precisam de WebAssembly e de ler o modelo de mãos, que também é arquivo deles. Internet, não.
const CSP_GESTOS = CSP_AREA.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");

let win = null, bandeja = null,
```

**9. Deixa a página ler os próprios arquivos com fetch, que é como o MediaPipe carrega o modelo.**

Procure:

```js
privileges: { standard: true, secure: true }
```

Troque por:

```js
privileges: { standard: true, secure: true, supportFetchAPI: true }
```

**10. Entrega a CSP certa.**

Procure:

```js
daTela ? CSP : CSP_AREA);
```

Troque por:

```js
daTela ? CSP : pedido.url.startsWith('ultron://gestos/') ? CSP_GESTOS : CSP_AREA);
```

**11. Diz onde fica a pasta.**

Procure:

```js
      dashboard: path.join(__dirname, '..', 'dashboard'),
```

Troque por:

```js
      dashboard: path.join(__dirname, '..', 'dashboard'),
      gestos: path.join(__dirname, '..', 'gestos'),
```

**12. Libera a câmera só para os gestos e só na tela cheia. O resto continua negado.**

Procure:

```js
    s.setPermissionRequestHandler((_w, _p, responder) => responder(false)); // microfone, câmera, local: tudo negado
    s.setPermissionCheckHandler(() => false);
```

Troque por:

```js
    // Microfone, local e o resto: negados. Câmera: só a página dos gestos, e só na tela cheia.
    s.setPermissionRequestHandler((_w, p, responder, d) => responder(estado === 'cheia' && soCamera(p, d.requestingUrl, d.mediaTypes)));
    s.setPermissionCheckHandler((_w, p, origem, d) => estado === 'cheia' && soCamera(p, origem, [d.mediaType]));
```

**13. Recebe o pânico das duas mãos. Só trava; destravar continua na bandeja.**

Procure:

```js
ipcMain.handle('acao', pedirAcao);
```

Troque por:

```js
ipcMain.on('panico', (e) => { if (confiavel(e)) panico(); }); // só trava. Não existe pedido de destravar
ipcMain.handle('acao', pedirAcao);
```

### `janela/preload.js`

**14. Abre o pedido de pânico. Atualize também o número de itens no comentário do topo.**

Procure:

```js
  teclado: () =>
```

Troque por:

```js
  panico: () => ipcRenderer.send('panico'), // trava as ações; destravar é só na bandeja
  teclado: () =>
```

### `janela/tela/areas.js`

**15. Cadastra a área.**

Procure:

```js
};
const PRAZO = 20000;
```

Troque por:

```js
  gestos: { rotulo: 'Gestos', falta: 'Não encontrei os gestos. Na pasta gestos, rode npm run baixar.', fala: ['Os gestos estão na tela. A câmera só liga no seu clique.', 'Ligue a câmera e mande com a mão.'] },
};
const PRAZO = 20000;
```

**16. Repassa a câmera para a página dos gestos.**

Procure:

```js
f.tabIndex = -1;
  f.setAttribute(
```

Troque por:

```js
f.tabIndex = -1;
  if (k === 'gestos') f.allow = 'camera'; // sem isso o navegador nega, mesmo com o main.js deixando
  f.setAttribute(
```

**17. Desliga a câmera ao sair da tela cheia. É o que a mantém desligada durante um jogo.**

Procure:

```js
  if (nome !== 'cheia') {
```

Troque por:

```js
  if (nome !== 'cheia' && AREAS.gestos.pronta) manda('gestos', 'desligar');
  if (nome !== 'cheia') {
```

**18. Traduz cada gesto. A página nunca escolhe o nome da ação.**

Procure:

```js
// Mensagens das páginas.
```

Troque por:

```js
// Gestos da página ultron://gestos. A lista é esta: nada que peça confirmação, e nenhum gesto responde a uma pergunta.
const ORDEM = ['cerebro', 'escritorio', 'dashboard'];
function fazerGesto(tipo, sentido) {
  if (tipo === 'panico') { window.ultron.panico(); return; }
  if (janela !== 'cheia' || pendente) return; // com uma pergunta aberta, só o pânico vale
  const lado = sentido > 0 ? 1 : -1, i = ORDEM.indexOf(area);
  if (tipo === 'trocar') alternarArea(ORDEM[i < 0 ? (lado > 0 ? 0 : ORDEM.length - 1) : (i + lado + ORDEM.length) % ORDEM.length]);
  if (tipo === 'fechar') { veioDaBarra = false; fecharArea(); } // fica na tela cheia, senão a câmera desligaria
  const acao = tipo === 'volume' ? (lado > 0 ? 'volume_aumentar' : 'volume_baixar') : tipo === 'print' ? 'tirar_print' : null;
  // O volume manda vários passos seguidos: só fala quando não deu certo
  if (acao) window.ultron.acao(acao, {}).then((r) => { if (r.resultado !== 'feita' || tipo === 'print') falar(r.texto); }).catch(() => {});
}

// Mensagens das páginas.
```

**19. Escuta os gestos e o aviso da câmera, mesmo com outra área na frente.**

Procure:

```js
  if (area !== k) return;
```

Troque por:

```js
  if (k === 'gestos' && m === 'camera') document.querySelector('#camera').hidden = e.data.ligada !== true;
  if (k === 'gestos' && m === 'gesto') fazerGesto(e.data.tipo, e.data.sentido);
  if (area !== k) return;
```

**20. Carrega por último.**

Procure:

```js
setTimeout(carregarArea, 2500, 'escritorio');
```

Troque por:

```js
setTimeout(carregarArea, 2500, 'escritorio');
setTimeout(carregarArea, 4000, 'gestos');
```

**21. Aceita área sem botão na coluna da direita: a situação dos gestos aparece ao parar o mouse no botão do rodapé.**

Procure:

```js
const situacao = (k, texto) => { document.querySelector(`.dir [data-area=${k}] small`).textContent = texto; };
```

Troque por:

```js
const situacao = (k, texto) => { const s = document.querySelector(`.dir [data-area=${k}] small`); if (s) s.textContent = texto; else document.querySelector(`.pe [data-area=${k}]`).title = texto; };
```

### `janela/tela/index.html`

**22. Aviso de câmera ligada, visível em qualquer área.**

Procure:

```html
<div class="fala" aria-live="polite">
```

Troque por:

```html
<p id="camera" role="status" hidden>Câmera ligada</p>
<div class="fala" aria-live="polite">
```

**23. Botão no rodapé. Na coluna da direita não cabe um quarto botão.**

Procure:

```html
  <button type="button" data-area="dashboard">Dashboard</button>
```

Troque por:

```html
  <button type="button" data-area="dashboard">Dashboard</button>
  <button type="button" data-area="gestos">Gestos</button>
```

### `janela/tela/tela.css`

**24. Visual do aviso, por cima das áreas.**

Procure:

```css
.area.aberta {
```

Troque por:

```css
#camera { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 6; margin: 0; padding: 6px 16px; border-radius: 99px; font-weight: 600; color: #fff; background: #a32638; }
#camera[hidden] { display: none; }
.area.aberta {
```

**25. Deixa o botão dos gestos sempre à vista no rodapé. Os das outras áreas continuam só com uma área aberta.**

Procure:

```css
.pe [data-area], .na-area
```

Troque por:

```css
.pe [data-area]:not([data-area='gestos']), .na-area
```

### `janela/tests/janela_real.js`

**26. Põe o pânico na lista fechada da ponte que o teste confere.**

Procure:

```js
=== 'estado,teclado,acao,
```

Troque por:

```js
=== 'estado,panico,teclado,acao,
```

## Como testar, em 5 passos

1. Em `janela/`, rode `npm test` e depois `npm start`.
2. Abra em tela cheia, clique em **Gestos** e ligue a câmera. O aviso vermelho aparece no topo.
3. Abra a mão parada e passe para o lado: abre uma área, e o aviso continua. Punho fecha.
4. Clique em **Ver na barra**: a luz da webcam precisa apagar.
5. Volte, ligue a câmera e mostre as duas mãos abertas por 1 segundo: a bandeja mostra "ações travadas". Destrave por lá e também na página.

O `npm run test:janela` abre a janela de verdade, com o Ultron fechado, e leva uns 2 minutos e meio. Passou na cópia com estas trocas. Rode de novo antes do commit.

## Segurança

- **Permissão:** só `ultron://gestos` recebe a câmera, sem microfone, e só na tela cheia. As outras áreas e a tela principal continuam com tudo negado.
- **Arquivos:** lista fechada. A página não lê `servidor.js`, testes nem o resto da pasta.
- **Internet:** bloqueada pela CSP e pelo `onBeforeRequest`, que não muda.
- **Pedidos:** a página manda só o nome do gesto e o sentido. Quem escolhe a ação é o `areas.js`, com lista fixa. Nada ali pede confirmação, e gesto não responde a uma pergunta aberta.
- **Pânico:** existe pedido de travar, não de destravar.

## Limites conhecidos

- Os gestos não valem com o Ultron na barra. É de propósito, por causa dos jogos e da privacidade.
- Ainda não dá para abrir os gestos por voz ou texto. Isso fica no `entender.js`, fora desta ligação.
- A calibração vale por endereço: a feita em `127.0.0.1:8130` não passa para a janela. Calibre de novo lá dentro.
- O botão "Copiar resultado" não funciona dentro da janela, porque a área de transferência continua negada. Faça a medição pelo navegador.
