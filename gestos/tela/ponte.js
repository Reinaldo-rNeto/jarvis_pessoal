/*
  Conversa com a janela do Ultron quando a página abre dentro dela (ultron://gestos). Aberta sozinha, não faz nada.

  Como usar:
    const ponte = criarPonte({ mostrar(sim), modo(bruto), desligar() });   // o que a janela pode pedir
    ponte.pronto(); ponte.gesto(evento); ponte.camera(ligada);             // o que a página conta

  Perguntas rápidas:
  - O que sai daqui? O nome do gesto, o sentido e se a câmera está ligada. Nunca imagem nem pontos da mão.
  - A página escolhe a ação no PC? Não. Ela só diz "volume para cima"; a janela decide o que isso faz.
  - A janela consegue ligar a câmera? Não, só desligar. Ligar é sempre no clique, nesta página.
  - Outro site pode se passar pela janela? Não. Só vale mensagem de ultron://app, vinda de quem abriu a página.
*/
const JANELA = 'ultron://app';
const SAEM = ['atencao', 'panico', 'fechar', 'print', 'trocar', 'volume']; // girar e zoom são do holograma desta página

export function criarPonte({ mostrar, modo, desligar }, aqui = globalThis) {
  const mandar = (m) => { if (aqui.parent !== aqui) aqui.parent.postMessage(m, JANELA); };
  if (aqui.parent !== aqui) {
    aqui.document.body.classList.add('embutido');
    aqui.document.querySelector('#aviso-pedidos').textContent = 'Área, volume, print e pânico vão para o Ultron, que segue as regras dele.';
    aqui.addEventListener('message', (e) => {
      if (e.source !== aqui.parent || e.origin !== JANELA) return;
      const { sb3d: tipo, texto } = e.data ?? {};
      if (tipo === 'mostrar') mostrar(true);
      if (tipo === 'pausar') mostrar(false);
      if (tipo === 'modo') modo(texto === 'bruto');
      if (tipo === 'desligar') desligar();
    });
    aqui.addEventListener('keydown', (e) => { if (e.key === 'Escape') mandar({ sb3d: 'fechar' }); });
  }
  return {
    pronto: () => mandar({ sb3d: 'pronto' }),
    camera: (ligada) => mandar({ sb3d: 'camera', ligada }),
    gesto({ tipo, sentido }) { if (SAEM.includes(tipo)) mandar({ sb3d: 'gesto', tipo, sentido }); },
  };
}
