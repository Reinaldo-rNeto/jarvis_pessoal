/*
  Teste com a janela de verdade. Como rodar, na pasta janela, com o Ultron fechado:  npm run test:janela
  A janela aparece e some sozinha por alguns segundos. Não mexa no mouse nem no teclado até acabar.
  Usa uma pasta de dados temporária. Para guardar imagens: defina ULTRON_FOTOS com uma pasta.
*/
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, globalShortcut } = require('electron');
const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-teste-'));
app.setPath('userData', dados);
const { mudar, alternar, ver } = require('../main');
const { medidas } = require('../regras');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
function confere(nome, ok, extra = '') { if (!ok) falhas++; console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome} ${extra}`); }
async function foto(win, nome) {
  if (process.env.ULTRON_FOTOS) fs.writeFileSync(path.join(process.env.ULTRON_FOTOS, nome + '.png'), (await win.webContents.capturePage()).toPNG());
}

app.whenReady().then(async () => {
  try {
    await espera(2500);
    const { win, config } = ver(), js = (c) => win.webContents.executeJavaScript(c), quadros = () => js('+document.body.dataset.quadros');
    confere('abre como barra, visível', ver().estado === 'barra' && win.isVisible());
    confere('barra não tem o foco', !win.isFocused());
    confere('sempre por cima', win.isAlwaysOnTop());
    confere('atalho registrado', globalShortcut.isRegistered(config.atalho), config.atalho);
    const a = await quadros(); await espera(1000); const b = await quadros();
    confere('barra desenha', b - a > 20, `${b - a} quadros em 1 s`);
    await foto(win, 'barra');

    alternar(); await espera(500);
    const c = await quadros(); await espera(1500); const d = await quadros();
    confere('escondido some', !win.isVisible());
    confere('escondido não desenha', d === c, `${d - c} quadros em 1,5 s`);

    alternar(); await espera(500);
    confere('volta sem pegar o foco', win.isVisible() && !win.isFocused());
    await js("document.querySelector('#cmd').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))"); await espera(400);
    confere('clicar no campo libera o teclado', win.isFocusable());
    await js("document.querySelector('#trocar').click()"); await espera(700);
    const t = require('electron').screen.getDisplayMatching(win.getBounds()).bounds, g = win.getBounds();
    confere('tela cheia cobre o monitor', JSON.stringify(t) === JSON.stringify(g), JSON.stringify(g));
    await foto(win, 'cheia');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await espera(500);
    confere('Esc volta para a barra', ver().estado === 'barra' && win.getBounds().height < 200 && !win.isFocusable());

    // Cada monitor pode ter uma escala diferente: a tela cheia precisa caber certinho em todos
    for (const m of require('electron').screen.getAllDisplays()) {
      win.setBounds(medidas('barra', m)); await espera(200);
      mudar('cheia'); await espera(400);
      const r = win.getBounds();
      confere(`tela cheia no monitor de escala ${m.scaleFactor}`, JSON.stringify(r) === JSON.stringify(m.bounds), JSON.stringify(r));
      mudar('barra'); await espera(200);
    }

    confere('tela sem Node', await js("typeof require==='undefined'&&typeof process==='undefined'"));
    confere('ponte só com o mínimo', (await js('Object.keys(window.ultron).join()')) === 'estado,teclado,aoMudar');
    confere('sem internet', await js("fetch('https://example.com').then(()=>false,()=>true)"));
    confere('microfone negado', await js("navigator.mediaDevices.getUserMedia({audio:true}).then(()=>false,()=>true)"));
    mudar('invalido'); confere('estado inválido é ignorado', ver().estado === 'barra');
  } catch (e) { falhas++; console.error(e); }
  console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo');
  app.saindo = true;
  app.exit(falhas ? 1 : 0);
});
