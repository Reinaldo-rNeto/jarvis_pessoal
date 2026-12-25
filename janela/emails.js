/*
  E-mails do Gmail para a janela, só leitura.

  O que faz: criarEmails() devolve ler(tipo, nome, vale), que confere o pedido da tela, chama o integracoes/gmail.js e
  entrega só o que o painel mostra. tipo: 'importantes', 'hoje' ou 'de' (com o nome da pessoa).
  Devolve { emails: [{ nome, remetente, assunto, frase, resumido }], mais, aviso }, { erro: frase }, ou null quando o
  pedido é inválido ou deixou de valer no meio: outro pedido, parar() (o pânico) ou "vale" respondendo false (o Ultron escondido).
  Como testar:  npm test

  Perguntas rápidas:
  - Como conecto a conta? Pelo terminal, uma vez: node gmail.js conectar, na pasta integracoes.
  - A tela recebe o login ou o e-mail inteiro? Não. Só os campos acima, e "frase" é o resumo ou o começo do e-mail.
  - Para onde vai o texto? Só para o Ollama deste PC. Nada é gravado, nem no registro de ações.
  - Dá para responder ou apagar por aqui? Não. A permissão da conta é só de leitura.
*/
'use strict';
const { criarGmail } = require('../integracoes/gmail');

const nomeCerto = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 120 && !/\p{C}/u.test(v);

// gmail e anotar vêm de fora só para o teste
function criarEmails({ gmail = criarGmail(), anotar = console.warn } = {}) {
  let ultimo = 0; // só o último pedido vale
  return {
    parar() { ultimo++; }, // larga a leitura em andamento
    async ler(tipo, nome, aindaQuero) {
      const este = ++ultimo, vale = () => este === ultimo && aindaQuero();
      if (!['importantes', 'hoje', 'de'].includes(tipo) || (tipo === 'de' && !nomeCerto(nome))) return null;
      try {
        const r = await gmail.buscar(tipo, nome, vale);
        if (!r || !vale()) return null;
        const emails = r.emails.map(({ nome: quem, remetente, assunto, frase, resumido }) => ({ nome: quem, remetente, assunto, frase, resumido }));
        return { emails, mais: r.mais, aviso: r.aviso };
      } catch (e) {
        if (!vale()) return null;
        if (e.conectar) return { erro: 'Falta conectar o Gmail. Veja o README.' };
        anotar('Falha ao ler o Gmail:', e.aviso || e.message); // o motivo fica no terminal; a barra só comporta uma frase curta
        return { erro: 'Não consegui ler o Gmail agora.' };
      }
    },
  };
}

module.exports = { criarEmails };
