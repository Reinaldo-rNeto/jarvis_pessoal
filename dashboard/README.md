# Dashboard do Ultron

Um painel pronto sobre qualquer projeto, sobre tudo junto ou sobre um tema. Você pede e ele abre na hora.

![Visão geral](../docs/img/dashboard-visao.png)

| Relatório | Saúde dos projetos |
|---|---|
| ![Relatório](../docs/img/dashboard-relatorio.png) | ![Saúde](../docs/img/dashboard-saude.png) |

As imagens usam os dados fictícios de `exemplo/`.

## Começar

1. Copie `config.exemplo.json` com o nome `config.json` e ponha as suas pastas.
2. Dois cliques em `atualizar.bat` (ou `python coletar.py`).
3. Abra `index.html`, ou peça ao Ultron.

Com a [janela do Ultron](../janela/README.md) aberta, os números se atualizam sozinhos. Sem ela: `python coletar.py --observar`.

## O que pedir ao Ultron

| Pedido | Abre |
|---|---|
| "dashboard" | Todos os projetos |
| "dashboard do missões" | Um projeto, pelo nome ou apelido |
| "dashboard da semana", "do mês", "do trimestre" | 7, 30 ou 90 dias |
| "relatório do second brain" | Direto na página de relatório |
| "dashboard sobre segurança" | Tudo o que cita o tema, em todos os projetos |
| "dashboard disso que estamos fazendo" | O projeto mexido por último |
| com ele aberto: "e o aba glass?" | Troca de assunto |

## Indicadores padrão

Commits, dias ativos, linhas novas, maior sequência de dias e sessões no vault, sempre contra o período anterior. Mais: ritmo da semana, próximo passo anotado, saúde do projeto (README, testes, licença, cópia no GitHub, tudo commitado, commits no padrão), para onde foi o esforço e em que horas você produz.

## Privacidade

`dados.js`, `config.json` e `.cache.json` ficam fora do git. O coletor só lê, não usa a internet e nunca grava código nem o texto das notas.

Testes: `node tests/test_calculo.js`.
