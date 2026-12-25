/*
  Conexões: o que o Ultron usa de fora e como está cada uma. Só olha, não conecta nem desconecta nada.

  O que faz: criarConexoes() devolve
    ler()            [{ nome, estado, texto }], para o painel de ajustes. estado: 'ok', 'atencao' ou 'falta'
    avisoDoGmail()   a frase para a bandeja quando o login vence em até 2 dias ou já venceu; no máximo uma por dia. Senão, null
  Como testar:  npm test

  Perguntas rápidas:
  - Usa a internet? Não. O Gmail é conferido pelo que está no cofre deste PC.
  - A tela recebe o endereço da agenda ou o caminho do vault? Não. Só o nome, o estado e a frase.
  - Como ele sabe quando o Gmail vence? O Google diz na hora do login, quando há prazo (7 dias no modo Testing). Login antigo, feito
    antes desta versão, só mostra a data depois de renovar o acesso ou conectar de novo.
  - Como conecto? O Gmail, pelo terminal (integracoes/gmail.js). Agenda e vault, no config.json. A voz, pela instalação do README.
*/
'use strict';
const fs = require('node:fs');

const PERTO = 2 * 864e5; // ms antes do vencimento em que ele começa a avisar
const COMO = 'Na pasta integracoes, rode: node gmail.js conectar';

function criarConexoes({ config, gmail, vozPronta, existe = fs.existsSync, agora = Date.now, anotar = console.warn }) {
  let avisado = ''; // o dia do último aviso
  const dia = (quando) => { const d = new Date(quando), dois = (n) => String(n).padStart(2, '0'); return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`; };
  const item = (nome, estado, texto) => ({ nome, estado, texto });

  async function verGmail() {
    const { ligado, vencido, vence } = await gmail.situacao();
    if (vencido || (ligado && vence !== null && vence <= agora())) return item('Gmail', 'atencao', `O login venceu. ${COMO}`);
    if (!ligado) return item('Gmail', 'falta', 'Não conectado. O passo a passo está no README.');
    if (vence === null) return item('Gmail', 'ok', 'Conectado, só leitura.');
    if (vence - agora() <= PERTO) return item('Gmail', 'atencao', `O login vence em ${dia(vence)}. ${COMO}`);
    return item('Gmail', 'ok', `Conectado, só leitura. O login vence em ${dia(vence)}.`);
  }
  const doGmail = () => verGmail().catch((e) => { anotar('Não consegui conferir o Gmail:', e.message); return item('Gmail', 'atencao', 'Não consegui conferir o login.'); });

  return {
    async ler() {
      return [
        await doGmail(),
        config.agenda ? item('Google Agenda', 'ok', 'Ligada, só leitura.') : item('Google Agenda', 'falta', 'Falta o campo agenda no config.json.'),
        !config.vault ? item('Notas do vault', 'falta', 'Falta o campo vault no config.json.') : existe(config.vault) ? item('Notas do vault', 'ok', 'Lembretes e preferências.') : item('Notas do vault', 'atencao', 'Não achei a pasta do config.json.'),
        !config.voz ? item('Voz', 'falta', 'Desligada no config.json.') : vozPronta() ? item('Voz', 'ok', 'Fala, ouve e responde.') : item('Voz', 'atencao', 'Ainda abrindo, ou falta instalar.'),
      ];
    },
    async avisoDoGmail() {
      const hoje = dia(agora());
      if (avisado === hoje) return null;
      const g = await gmail.situacao().catch(() => null);
      if (!g || (!g.vencido && !(g.ligado && g.vence !== null && g.vence - agora() <= PERTO))) return null;
      avisado = hoje;
      return `Gmail: ${(await doGmail()).texto}`;
    },
  };
}

module.exports = { criarConexoes };
