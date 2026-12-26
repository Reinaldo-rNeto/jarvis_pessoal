<div align="center">

<img src="janela/docs/capa.jpg" alt="Ultron: assistente pessoal para Windows, com o núcleo azul e a barra do topo" width="100%">

<br><br>

![Windows](https://img.shields.io/badge/Windows-11-6C72E8?style=for-the-badge)
![Electron](https://img.shields.io/badge/Electron-45-2B2E6B?style=for-the-badge&logo=electron&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12%20a%203.14-2B2E6B?style=for-the-badge&logo=python&logoColor=white)
![Versão](https://img.shields.io/badge/versão-1.2.1-2B2E6B?style=for-the-badge)

**Um assistente pessoal para Windows que ouve, responde e age no PC, sempre dentro de uma lista fechada.**<br>
O que é sensível fica no computador, e o que incomoda só acontece com o seu clique.

[Ver funcionando](#ver-funcionando) · [Telas](#telas) · [Instalar](#instalar) · [Como usar](#como-usar) · [Privacidade](#privacidade-e-segurança) · [Dúvidas](#perguntas-rápidas)

</div>

---

## Ver funcionando

<div align="center">
<img src="janela/docs/demo.webp" alt="O Ultron responde ao chamado, conta uma notícia, abre abas, vira tela cheia, pede confirmação, muda para o modo bruto e mostra o segundo cérebro e o dashboard" width="100%">
</div>

As imagens usam dados fictícios, e nenhuma ação foi executada.

## O que ele faz

<table>
<tr>
<td width="50%" valign="top">

### Atende por texto ou voz
Escreva na barra, clique no microfone ou ligue o "Ouvindo sempre" e diga "Ultron": ele responde sem abrir a interface.

</td>
<td width="50%" valign="top">

### Age no PC
Abre programas e pastas, mexe no som e roda as suas rotinas. No Chrome, abre abas, pesquisa e digita.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Cuida do seu dia
Junta agenda, lembretes, tempo e e-mails, avisa na hora marcada e responde perguntas sobre as notícias.

</td>
<td width="50%" valign="top">

### Mostra suas áreas
Notas, projetos e escritório em 3D abrem dentro da própria janela.

</td>
</tr>
</table>

## Telas

<table>
<tr>
<td width="50%"><img width="100%" src="janela/docs/tela-cheia.jpg" alt="Tela cheia com o núcleo azul no centro e painéis de vidro nas laterais"><br><sub>Tela cheia.</sub></td>
<td width="50%"><img width="100%" src="janela/docs/confirmacao.jpg" alt="Núcleo laranja com a pergunta Suspender o PC e os botões Cancelar e Confirmar"><br><sub>Confirmação antes do que incomoda.</sub></td>
</tr>
<tr>
<td width="50%"><img width="100%" src="janela/docs/ajustes.jpg" alt="Painel Ajustes com microfone, iniciar com o Windows, modo leve e Ouvindo sempre"><br><sub>Ajustes, sem editar arquivo.</sub></td>
<td width="50%"><img width="100%" src="janela/docs/segundo-cerebro.jpg" alt="Notas desenhadas como estrelas, com uma nota aberta no painel da direita"><br><sub>Segundo cérebro.</sub></td>
</tr>
<tr>
<td colspan="2"><img width="100%" src="janela/docs/noticias.jpg" alt="Barra no topo com a resposta sobre um festival fictício e as três notícias usadas, com fonte e hora"><br><sub>"Tem novidade do Festival Exemplo?": ele responde e mostra de onde tirou, sem pegar o teclado.</sub></td>
</tr>
</table>

## Instalar

1. Dê dois cliques em `instalar.bat`. Ele confere o que falta, diz o tamanho e só baixa com o seu ok.
2. Dê dois cliques em `janela\abrir.bat`. A barra aparece no topo.
3. Para ele abrir os seus programas, copie `janela\config.exemplo.json` como `config.json`, na mesma pasta, e dê dois cliques em `janela\cadastrar.bat`. Ele acha o que está instalado e pergunta o que incluir. Depois, abra o Ultron de novo.

Quer só ver o que falta, sem baixar nada?

```powershell
.\instalar.bat -SoConferir
```

Sem a voz, o download cai de mais de 3 GB para cerca de 170 MB:

```powershell
.\instalar.bat -SemVoz
```

> [!IMPORTANT]
> Ele começa no **modo simulado**: só diz o que faria. O modo real se liga no `janela\config.json`, como explica o [README da janela](janela/README.md#instalar-em-1-minuto).

Para remover, use o `desinstalar.bat`. Os seus dados só são apagados se você escrever APAGAR.

## Como usar

| Quero | Faço |
|---|---|
| Mostrar ou esconder | `Ctrl+Alt+U` |
| Ver tudo o que ele sabe fazer | "o que você sabe fazer?" |
| Abrir algo cadastrado | "abre o spotify" |
| Usar o Chrome | "abre as abas do gmail e do github", "pesquisa receita de bolo", "digita bom dia no chrome" |
| Saber das notícias | "quais as notícias?", "notícias de economia", "tem notícia sobre eclipse?" |
| Perguntar sobre uma notícia | "o que houve com a Nvidia?", "quem ganhou o jogo do Sport?", e depois "e a segunda?" ou "abre a terceira" |
| Começar o dia | "bom dia" |
| Anotar um lembrete | "me lembra de ligar pro banco amanhã às 15h" |
| Chamar pelo nome | ligo o "Ouvindo sempre" e digo "Ultron, vai chover?" |
| Parar tudo | `Ctrl+Alt+Backspace` |

A lista completa está no [README da janela](janela/README.md#como-usar).

## Privacidade e segurança

- **O som não sai do PC.** Ele fica na memória, vira texto aqui mesmo e some.
- **O que é sensível fica no PC.** Um filtro separa saúde, dinheiro, notas e os nomes que você listar: a resposta vem do modelo local, e a voz também. O filtro não pega todos os casos.
- **O resto da conversa usa a internet.** Com a chave configurada, o texto comum vai para a NVIDIA. A frase falada comum vai para a Microsoft. Notícia de um assunto que você citar é buscada no Google Notícias, depois de passar pelo filtro de privacidade.
- **E-mail, agenda e lembretes não vão para a IA da nuvem.** O Gmail é só leitura, e o resumo é feito no PC.
- **Só um caminho para agir.** Texto, voz, rotina e gesto pedem; `janela/acoes.js` confere, confirma e registra.
- **Voz e gesto podem cancelar, nunca confirmar.** Fechar programa, bloquear, suspender e apagar pedem o seu clique ou teclado.

## Perguntas rápidas

<details>
<summary><b>Precisa de placa de vídeo?</b></summary>
<br>
Não. Sem uma placa da NVIDIA, o instalador deixa de fora as bibliotecas dela, e a voz usa o processador, com um modelo menor. Fica mais lento.
</details>

<details>
<summary><b>Funciona sem internet?</b></summary>
<br>
Sim, depois de instalado: pedidos, voz e conversa rodam no PC. Clima, notícias, agenda e Gmail precisam de internet.
</details>

<details>
<summary><b>Posso usar em um produto?</b></summary>
<br>
Nem tudo permite. Veja a <a href="docs/LICENCAS.md">tabela de licenças</a>: a voz William, a chave grátis da NVIDIA e as bibliotecas GPL da voz pedem atenção.
</details>

<details>
<summary><b>O que mudou em cada versão?</b></summary>
<br>
Está no <a href="CHANGELOG.md">CHANGELOG.md</a>.
</details>

<details>
<summary><b>De onde veio este projeto?</b></summary>
<br>
Ele começou como "Jarvis Pessoal", com três módulos:<br><br>
<b>Núcleo:</b> <a href="https://github.com/open-jarvis/OpenJarvis">OpenJarvis</a> com Ollama local, Claude (Anthropic) como reserva e busca na web. Também previa acesso pelo celular, com <code>jarvis serve</code> e Tailscale.<br>
<b>Memória:</b> um vault do Obsidian com as <a href="https://github.com/kepano/obsidian-skills">obsidian-skills</a>, sincronizado por <a href="https://syncthing.net/">Syncthing</a>.<br>
<b>Holograma:</b> controle por gesto de mão no TouchDesigner, em protótipo.<br><br>
O Ultron não depende do OpenJarvis nem do TouchDesigner. O roteiro antigo continua em <a href="docs/plano.html"><code>docs/plano.html</code></a>, e o exemplo de configuração, em <code>config/</code>.
</details>

## Por dentro

Electron e JavaScript puro na janela, Python na voz, Ollama e Whisper no PC.

```
├── instalar.bat     confere e baixa o que falta
├── desinstalar.bat  remove o que foi baixado
├── instalador/      os scripts dos dois e o teste
├── janela/          a interface, as ações e a segurança
├── voz/             cérebro, fala, microfone e chamado pelo nome
├── integracoes/     Gmail e Spotify
├── gestos/          controle pela webcam, experimental
├── dashboard/       painel dos projetos
├── escritorio/      escritório em 3D
├── teste_ultron/    testes do detector do nome e os modelos do Whisper
└── docs/            personalidade, licenças e o plano antigo
```

---

<div align="center">

Feito por [Reinaldo Rodrigues](https://github.com/Reinaldo-rNeto), em Recife

</div>
