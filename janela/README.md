<div align="center">

<img src="docs/capa.jpg" alt="Ultron: a janela do assistente no Windows, com o núcleo azul e a barra do topo" width="100%">

<br><br>

![Windows](https://img.shields.io/badge/Windows-11-6C72E8?style=for-the-badge)
![Electron](https://img.shields.io/badge/Electron-45-2B2E6B?style=for-the-badge&logo=electron&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-sem%20framework-2B2E6B?style=for-the-badge&logo=javascript&logoColor=white)
![Versão](https://img.shields.io/badge/versão-1.2.1-2B2E6B?style=for-the-badge)

**Um assistente que desce do topo da tela, atende o pedido e some.**<br>
Abre programas, controla o som e mostra suas notas e projetos, sem tirar o teclado de quem está digitando.

[Ver funcionando](#ver-funcionando) · [Telas](#telas) · [Instalar](#instalar-em-1-minuto) · [Como usar](#como-usar) · [Segurança](#segurança) · [Dúvidas](#perguntas-rápidas)

</div>

---

## Ver funcionando

<div align="center">
<img src="docs/demo.webp" alt="O Ultron responde ao chamado, conta uma notícia, abre abas, vira tela cheia, pede confirmação, muda para o modo bruto e mostra o segundo cérebro e o dashboard" width="100%">
</div>

As imagens desta página usam dados fictícios, e nenhuma ação foi executada. "Simulado" é o modo em que ele só diz o que faria.

## O que ele faz

<table>
<tr>
<td width="50%" valign="top">

### Aparece sem atrapalhar
A barra surge por cima de tudo e não pega o teclado. `Ctrl+Alt+U` mostra e esconde.

</td>
<td width="50%" valign="top">

### Atende por texto ou voz
Abre programas, pastas e abas do Chrome, pesquisa, digita, ajusta o volume, controla a música e tira print.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Pergunta antes do que incomoda
Fechar programa, bloquear a tela e suspender o PC só acontecem com o seu ok, em até 15 segundos.

</td>
<td width="50%" valign="top">

### Reúne suas áreas
Segundo cérebro, escritório e dashboard ficam carregados e abrem dentro da própria janela. Suas notas e projetos se atualizam sozinhos.

</td>
</tr>
</table>

## Telas

<table>
<tr>
<td width="50%"><img width="100%" src="docs/tela-cheia.jpg" alt="Tela cheia com o núcleo azul no centro e painéis de vidro nas laterais"><br><sub>Tela cheia, com agenda, lembretes, clima e notícias.</sub></td>
<td width="50%"><img width="100%" src="docs/confirmacao.jpg" alt="Núcleo laranja com a pergunta Suspender o PC e os botões Cancelar e Confirmar"><br><sub>Confirmação, com os segundos contando.</sub></td>
</tr>
<tr>
<td width="50%"><img width="100%" src="docs/segundo-cerebro.jpg" alt="Notas desenhadas como estrelas, com uma nota aberta no painel da direita"><br><sub>Segundo cérebro: procurou uma nota e a trouxe para o centro.</sub></td>
<td width="50%"><img width="100%" src="docs/escritorio.jpg" alt="Escritório em 3D visto de cima, com mesas e personagens"><br><sub>Escritório.</sub></td>
</tr>
<tr>
<td width="50%"><img width="100%" src="docs/ajustes.jpg" alt="Painel Ajustes com microfone, iniciar com o Windows, modo leve e Ouvindo sempre"><br><sub>Ajustes, sem editar arquivo.</sub></td>
<td width="50%"><img width="100%" src="docs/funcoes.jpg" alt="Painel O que sei fazer, com exemplos de pedidos"><br><sub>O que você sabe fazer? Clique num exemplo para usar.</sub></td>
</tr>
<tr>
<td colspan="2"><img width="100%" src="docs/aviso.jpg" alt="Núcleo laranja com o lembrete Ligar pro banco e os botões Feito e Adiar 10 min"><br><sub>Aviso de um lembrete na hora marcada.</sub></td>
</tr>
<tr>
<td colspan="2"><img width="100%" src="docs/noticias.jpg" alt="Barra no topo com a resposta sobre um festival fictício e as três notícias usadas, com fonte e hora"><br><sub>"Tem novidade do Festival Exemplo?": ele responde e mostra de onde tirou, sem pegar o teclado.</sub></td>
</tr>
</table>

## Instalar em 1 minuto

1. Na pasta do projeto, dê dois cliques em `instalar.bat`. Ele confere o que falta, diz o tamanho e só baixa com o seu ok.
2. Dê dois cliques em `janela\abrir.bat`. A barra aparece no topo.

O download completo passa de 3 GB, quase tudo da voz. Para instalar só a janela e os gestos, cerca de 170 MB:

```powershell
.\instalar.bat -SemVoz
```

Para remover, use o `desinstalar.bat`: ele pergunta antes e só apaga os seus dados se você escrever APAGAR.

Para cadastrar seus programas, na pasta `janela`: copie o modelo e dê dois cliques em `cadastrar.bat`. Ele acha o que está instalado, mostra a lista e pergunta o que incluir. Depois, abra o Ultron de novo:

```powershell
Copy-Item config.exemplo.json config.json
.\cadastrar.bat
```

Pastas, sites e rotinas entram à mão, no `config.json`.

> [!IMPORTANT]
> Ele começa no **modo simulado**. Para valer de verdade, troque para `"modoReal": true` no `config.json`, sem aspas no `true`.

## Como usar

| Quero | Faço |
|---|---|
| Mostrar ou esconder | `Ctrl+Alt+U`, ou clique no ícone perto do relógio |
| Abrir algo cadastrado | "abre o spotify" |
| Abrir abas no Chrome | "abre uma aba do youtube", "abre as abas do gmail e do github", "nova aba", "abre globo ponto com" |
| Pesquisar | "pesquisa receita de bolo", "pesquisa lo-fi no youtube", "procura farmácia no maps" |
| Digitar no Chrome | clico no campo e digo "digita bom dia, pessoal"; com "e aperta enter" no fim, ele pede o meu ok |
| Fechar um programa | "fecha o spotify", e confirmo |
| Mexer no som | "volume em 40", "aumenta o volume", "tira o som" |
| Controlar a música | "pausa", "próxima música" |
| Tirar um print | "tira um print" (vai para Imagens, pasta Ultron) |
| Bloquear ou suspender | "bloqueia a tela", "suspende o pc", e confirmo |
| Achar uma nota | "procura docker no segundo cérebro" |
| Ver meus projetos | "dashboard da semana" |
| Saber como está o PC | "como está meu PC?" |
| Saber do tempo | "como está o tempo?", "vai chover?" |
| Ver as notícias | "quais as notícias?"; ele lê as três primeiras, e clicar na manchete abre a matéria no navegador |
| Notícias de um tema | "notícias de economia", "o que aconteceu no mundo hoje?", "notícias de Pernambuco" |
| Notícias de outro assunto | "tem notícia sobre eclipse?", "notícias do Sport" |
| Perguntar sobre uma notícia | "o que houve com a Nvidia?", "tem novidade do GTA 6?", "quem ganhou o jogo do Sport?" |
| Continuar o assunto | "me explica essa notícia", "e a segunda?", "quem publicou?", "abre a terceira", por até 10 minutos |
| Saber meus compromissos | "o que tenho hoje?" |
| Ler meus e-mails | "tenho e-mail importante?", "e-mails de hoje", "e-mails da Maria"; mostra até 5 na tela cheia e lê o resumo em voz alta |
| Anotar um lembrete | "me lembra de ligar pro banco amanhã às 15h", "me lembra em 20 minutos de tirar o bolo" |
| Ver meus lembretes | "quais meus lembretes?" |
| Guardar uma preferência | "lembra que eu prefiro café sem açúcar" |
| Ver o que ele sabe de mim | "o que você sabe sobre mim?" |
| Apagar uma preferência | "esquece isso", "esquece o café", e confirmo |
| Chamar pelo nome | ligo o **Ouvindo sempre** e digo "Ultron" em qualquer ponto da frase |
| Saber se ele está aí | "Ultron, está aí?" ou só "Ultron" |
| Calar com a voz | "Ultron, para" |
| Avisar que ele errou o nome | "não te chamei", "te chamei e você não ouviu" |
| Corrigir o que ele ouviu errado | "não falei doquer, falei Docker", ou clique no lápis e conserte no campo |
| Voltar uma correção | "desfaz a última correção", ou Editar e Apagar em "o que você aprendeu?" |
| Ligar uma frase minha a um pedido | "quando eu disser hora do jogo, faz abre o Spotify" |
| Voltar um atalho | "desfaz o último atalho", "apaga o atalho hora do jogo", ou Editar e Apagar em "quais são os meus atalhos?" |
| Mudar o jeito de ele responder | "fala mais curto", "explica mais", "fala mais simples" ou "sem ironia"; vale um por vez |
| Voltar ao jeito de antes | "volta ao normal", ou Tirar em "o que você sabe sobre mim?" |
| Responder a um aviso | A barra desce sozinha: "Feito" ou "Adiar 10 min" no lembrete, "Ok" no compromisso |
| Começar o dia | "bom dia", "boa tarde" ou "boa noite": abre a tela cheia e resume compromissos, lembretes e tempo |
| Fazer várias coisas de uma vez | A frase de uma rotina sua, como "modo código" |
| Trocar o visual | "ativa o modo bruto", "modo normal" |
| Parar tudo | `Ctrl+Alt+Backspace` |

Na tela cheia, `C`, `E` e `D` abrem segundo cérebro, escritório e dashboard. `Esc` cancela ou volta.

## Segurança

- **Lista fechada.** Só roda o que está em `acoes.js`. O pedido leva o nome de algo já cadastrado, nunca um caminho ou comando.
- **No Chrome, só o que você pede.** Abrir aba, pesquisar e digitar não estão na lista da IA: um texto de fora não consegue usá-los. Endereço novo só em `https`. Ele digita só com o Chrome na frente, para se outra janela aparecer, e o Enter sempre pede o seu ok. Não digita em senha por conta própria, mas escreve no campo em que o cursor estiver: confira antes.
- **Tela sem poder.** Ela roda isolada e só pede. As áreas nem isso conseguem.
- **Telas sem internet.** As páginas não acessam rede, microfone nem câmera e não baixam arquivos. Para fora, só abrem nota no Obsidian, página do GitHub e a matéria de uma manchete.
- **Uma exceção, fora das telas.** Para o clima, as notícias, a agenda e os e-mails, o processo principal consulta sites de uma lista fechada: Open-Meteo, Agência Brasil, G1, ge, BBC News Brasil, Tecnoblog, IGN Brasil e Google Notícias. Se você ligar a agenda ou o Gmail, também o Google. O Open-Meteo recebe as coordenadas da cidade, e todos veem o seu IP. Notas e medidas do PC não saem.
- **Notícia de um assunto é uma pesquisa.** Fora dos temas prontos, as palavras do assunto vão para o Google Notícias. Pedido com "meu" ou "minha" não vira pesquisa, e o assunto passa antes pelo filtro de privacidade da pasta `voz`: se ele barrar, ou não responder, nada é buscado. A lista de um assunto só usa a voz deste PC. A resposta a uma pergunta segue a regra da conversa: a nuvem e a voz William, se a pergunta passar no filtro. O assunto não fica gravado.
- **Notícia não dá ordem.** A IA recebe só a pergunta e as manchetes achadas, sem a lista de ações. Se uma manchete mandar abrir algo e a IA obedecer, o pedido é descartado. Nada da notícia fica na conversa, então o pedido seguinte funciona normalmente. A página da matéria nunca é baixada.
- **Agenda só para leitura.** O endereço secreto do Google fica no `config.json` e não chega à tela, que recebe só título e horário dos eventos de hoje. Um convite de outra pessoa entra como texto simples, e uma repetição com listas enormes é ignorada, para não travar o Ultron.
- **E-mail só para leitura.** Só quando você pede e com o Ultron à vista. A permissão da conta não deixa enviar, apagar nem marcar como lido. O texto vai do Google para este PC, o resumo é feito aqui, pelo Ollama, e a voz é a do PC, sem internet. O login fica cifrado e não chega à tela. Nada do e-mail é gravado, e link vira "[link]".
- **Lembretes numa nota só.** Ele mexe só em `pessoal/Lembretes.md`, dentro do seu vault: acrescenta linhas, marca a caixa no "Feito" e troca o horário no "Adiar". O resto da nota fica como está.
- **Preferências só quando você pede.** Ficam em `pessoal/Preferências do Ultron.md`, no vault. Ele nunca deduz nada, e apagar pede o seu ok. O que parece senha, chave, documento, dado bancário ou de saúde é recusado, mas o filtro não pega todos os casos. A versão anterior da nota fica em `%APPDATA%\Ultron` até a próxima mudança, inclusive com o que você apagou.
- **Correções só neste PC.** Ficam em `%APPDATA%\Ultron\correcoes.json`: a palavra errada, a certa e quantas vezes você corrigiu. Nenhum áudio. A lista não vai para o cérebro de IA; o pedido já corrigido segue o caminho normal, com o filtro de privacidade.
- **Atalho não pula etapa.** Ele guarda só duas frases, no mesmo arquivo das correções. O pedido ligado a ele passa pela mesma conferência, com confirmação, modo simulado e pânico.
- **Estilo de fala é uma lista fechada.** Só o nome do estilo fica guardado, no mesmo arquivo. A IA recebe uma instrução fixa, nunca a sua frase. Ele muda só as respostas do cérebro: confirmações, pânico e filtro de privacidade continuam iguais.
- **Modo simulado.** Lembretes, preferências, correções, atalhos e estilo de fala são as únicas ações que valem nele, porque só mexem nessas duas notas e no arquivo de correções. A trava de pânico segura todas.
- **Rotina só com o que é livre.** Fechar programa, bloquear e suspender não entram em rotina, porque pedem o seu ok. O pânico interrompe no meio.
- **Trava de pânico.** `Ctrl+Alt+Backspace` para todas as ações, cala a voz, fecha o microfone, desliga a câmera dos gestos, larga a leitura de e-mails e apaga a pergunta aberta. Só o menu do ícone destrava. Sem esse atalho livre, o modo real não liga.
- **Registro mínimo.** Guarda data, ação e resultado por 30 dias, só neste PC e sem o texto do pedido.

- **Ajustes sem poder extra.** O painel não liga o modo real nem mostra endereços e caminhos. As escolhas ficam em `%APPDATA%\Ultron\ajustes.json`, e com o pânico ligado nada muda.

O `config.json` tem os caminhos do seu PC e fica fora do git.

## Perguntas rápidas

<details>
<summary><b>Onde mudo os ajustes?</b></summary>
<br>
No botão <b>Ajustes</b> da tela cheia, no menu do ícone perto do relógio ou pedindo "ajustes". Dá para escolher o microfone, iniciar com o Windows, ligar o modo leve e o <b>Ouvindo sempre</b>, e quanto ele ouve depois de responder. Aberto pelo Windows, ele começa só no ícone perto do relógio. O painel também mostra o modo real, os atalhos e as conexões.<br><br><b>Modo leve:</b> desenha com menos quadros e sem desfoque. A voz e as ações continuam iguais. Também vale "liga o modo leve" e "desliga o modo leve".<br><br><b>Microfone novo não aparece?</b> Feche e abra o Ultron. Se o escolhido não estiver ligado, vale o padrão do Windows.<br><br><b>Mudou a pasta do projeto de lugar?</b> Ligue de novo o "Iniciar com o Windows".
</details>

<details>
<summary><b>O login do Gmail vence?</b></summary>
<br>
Só se o seu app no Google tiver prazo, como no modo Testing. Nesse caso, a data aparece em <b>Conexões</b>, no painel de ajustes, e um aviso sai uma vez por dia a partir de 2 dias antes. Para renovar, rode <code>node gmail.js conectar</code> na pasta <code>integracoes</code>.
</details>

<details>
<summary><b>O que posso pedir?</b></summary>
<br>
Pergunte "o que você sabe fazer?". A lista abre na tela cheia, e clicar em um exemplo só o coloca no campo: nada roda sem o seu Enter. Ela também aparece na primeira abertura.
</details>

<details>
<summary><b>Ele me ouve?</b></summary>
<br>
De dois jeitos: pelo botão do microfone ou, se você ligar o <b>Ouvindo sempre</b>, pelo nome (veja a próxima pergunta).<br><br><b>Pelo botão:</b> clique nele, na barra ou na tela cheia. Espere o <b>Pode falar.</b> e fale: ele percebe quando você termina, e outro clique também encerra. O limite é de 30 segundos. <code>Esc</code>, esconder o Ultron ou o pânico fecham o microfone e jogam o som fora.<br><br>O som fica na memória e vira texto neste PC. O texto segue como um pedido escrito, com a mesma confirmação e o mesmo filtro de privacidade. Se ele não tiver certeza do que ouviu, o texto fica no campo até você apertar Enter. Dizer "sim" não confirma uma ação.
</details>

<details>
<summary><b>Como chamo pelo nome?</b></summary>
<br>
Ligue o <b>Ouvindo sempre</b> no botão da orelha, na tela cheia, no menu do ícone perto do relógio ou pedindo "liga o ouvindo sempre". Ele começa desligado e guarda a sua escolha. Um ponto vermelho no microfone da barra e no ícone mostra que está ouvindo.<br><br>Diga "Ultron" em qualquer ponto da frase: "Ultron, abre o Spotify" ou "preciso fazer uma planilha, Ultron". Ele aparece, espera você terminar e atende. Se disser só "Ultron", ele responde "Oi?" ou "Estou aqui." e ouve o pedido. Notícias, compromissos e e-mails aparecem embaixo da barra, sem pegar o teclado. Depois da resposta, ouve mais 20 segundos sem o nome; nos Ajustes, dá para trocar por 8 ou 30. Enquanto ele fala, só vale "Ultron, para".<br><br>O som fica só na memória, no máximo 30 segundos, e nunca vai para o disco nem para a internet. Quando você chama, o texto do pedido e o que foi dito logo antes seguem o caminho de um pedido escrito, com o filtro de privacidade. Isso pode incluir a fala de quem estiver por perto.<br><br>Com outro programa em tela cheia, como um jogo, ele pausa e devolve a memória da placa. O pânico desliga, e só você liga de novo.
</details>

<details>
<summary><b>Ele não ouviu o nome, ou veio sem eu chamar. E agora?</b></summary>
<br>
Diga <b>te chamei e você não ouviu</b> ou <b>não te chamei</b>. Ele soma os erros do dia, sem guardar som nem texto, em <code>chamados.json</code>, na pasta de dados do Ultron. Esses números mostram quando vale trocar o detector do nome, que fica em <code>voz/nome.py</code>. Um vídeo que diga "Ultron" também pode chamá-lo: abrir programa, volume e música não pedem confirmação; fechar, bloquear, suspender e apagar pedem o seu clique.
</details>

<details>
<summary><b>Ele ouviu errado. Como ensino?</b></summary>
<br>
Diga ou escreva <b>não falei doquer, falei Docker</b>, ou clique no lápis, que aparece depois do primeiro pedido falado. Ele troca a palavra e refaz o pedido; o que o pedido errado já fez não é desfeito. A palavra certa vira dica para o microfone na hora, e na segunda correção igual ele passa a trocar sozinho.<br><br>Se ele trocar onde não devia, corrija ao contrário. Palavras pequenas, como "o" e "de", valem só para aquele pedido. Cada notebook aprende separado.
</details>

<details>
<summary><b>Como crio um atalho com as minhas palavras?</b></summary>
<br>
Diga ou escreva <b>quando eu disser hora do jogo, faz abre o Spotify</b>. Se ele acabou de entender errado, basta <b>não era isso, quando eu disser isso, faz abre o Spotify</b>: "isso" é o último pedido falado. Ensinar não executa nada; o atalho vale da próxima vez.<br><br>Só funciona com a frase inteira e com um pedido que ele já conhece, como os da tabela acima. Pergunta para o cérebro de IA, programa sem cadastro e outro atalho são recusados. Cada notebook aprende separado.
</details>

<details>
<summary><b>Como ligo a voz?</b></summary>
<br>
Rode o <code>instalar.bat</code>, na pasta do projeto: ele instala os pacotes, as vozes e os modelos que faltarem. O Ultron liga e encerra a voz sozinho, por um canal direto, sem abrir porta no PC. O que a janela não entende vai para o cérebro, e a ação que ele sugerir passa pela mesma conferência e confirmação. <code>Esc</code> ou um pedido novo o calam. Para desligar, use <code>"voz": false</code> no <code>config.json</code>.
</details>

<details>
<summary><b>Pesa no PC?</b></summary>
<br>
Num notebook com 16 GB e RTX 4050, usou cerca de 500 MB de memória na barra e 1,1 GB na tela cheia, com um quarto da placa de vídeo. Escondido, não usa a placa.<br><br>Com um jogo ou outro programa em tela cheia, ele tira os modelos da placa de vídeo e desliga a câmera dos gestos. Se você pedir algo no meio, o modelo volta para responder e sai depois de uns 30 segundos sem uso. Isso depende da voz ligada.<br><br>Para medir no seu PC, abra o Ultron e rode <code>npm run medir</code> em outro terminal: em 30 segundos, ele mostra a memória e o processador de cada parte.
</details>

<details>
<summary><b>E se uma parte dele cair?</b></summary>
<br>
A voz, os coletores e a tela se religam sozinhos, e um aviso aparece perto do relógio. Se a mesma parte continuar falhando, ele não fica repetindo o aviso. Se a tela parar duas vezes em 1 minuto, ele pede para você fechar e abrir de novo.
</details>

<details>
<summary><b>Por que os gestos aparecem como experimentais?</b></summary>
<br>
Porque o acerto ainda não foi medido com uma webcam de verdade. Um gesto pode disparar sem querer e mudar o volume, tirar um print, trocar ou fechar uma área ou acionar o pânico. Nenhum gesto confirma uma ação.
</details>

<details>
<summary><b>Os números do painel "Este PC" são de verdade?</b></summary>
<br>
Sim, medidos a cada 3 segundos com a tela cheia aberta, e só neste PC. Os da placa de vídeo dependem do driver da NVIDIA; sem ele, aparece um traço no lugar.
</details>

<details>
<summary><b>De onde vêm o clima e as notícias?</b></summary>
<br>
O clima vem do <a href="https://open-meteo.com">Open-Meteo</a>, sem chave nem conta. As notícias vêm do RSS gratuito dos sites, também sem chave:<br><br><b>Brasil:</b> Agência Brasil e G1.<br><b>Mundo:</b> G1 e BBC News Brasil.<br><b>Economia:</b> G1 e Agência Brasil.<br><b>Tecnologia:</b> Tecnoblog e G1.<br><b>Ciência e Pernambuco:</b> G1.<br><b>Esportes:</b> ge.<br><b>Jogos:</b> IGN Brasil.<br><b>Outro assunto:</b> Google Notícias, só os últimos 7 dias.<br><br>O painel mostra uma manchete de Brasil, mundo, tecnologia e jogos, e se renova a cada 30 minutos, só com o Ultron à vista. Tema e assunto são buscados só quando você pede: o que tem mais de 5 minutos é buscado na hora, e um site lento não segura a resposta por mais de 3 segundos. Num pedido de lista, ele lê as manchetes como os sites escreveram, sem IA. Sem internet, fica o último dado, com a hora dele.
</details>

<details>
<summary><b>Ele responde perguntas sobre as notícias?</b></summary>
<br>
Sim. Em "o que houve com a Nvidia?", ele mostra as manchetes, e a IA responde em 2 ou 3 frases, dizendo a fonte e há quanto tempo saiu. Ela só usa o título, o resumo do RSS, a fonte e o horário. O Google Notícias não traz resumo, então ali a resposta sai só dos títulos. Se eles não bastarem, ele diz <b>As notícias que achei não explicam isso</b>, e a lista fica na tela.<br><br>Cada frase é conferida antes de aparecer: a que traz número ou nome que não está nas matérias é cortada. A conferência não pega tudo. Uma ligação errada entre dois fatos das manchetes pode passar, mais com o modelo do PC do que com o da nuvem.<br><br>Ele só busca se o assunto parecer público, como uma empresa, um time ou um lugar. "O que houve com você?" continua sendo conversa. Se ele não buscar algo que devia, diga "notícias sobre" e o assunto.<br><br>O filtro erra para o lado seguro: palavras como "banco", "juros" ou "Real" contam como dinheiro, e ele avisa que não buscou.
</details>

<details>
<summary><b>Não moro em Recife. Como troco a cidade?</b></summary>
<br>
No campo <code>clima</code> do <code>config.json</code>, com o nome, a latitude e a longitude. No Google Maps, clique com o botão direito na cidade para ver os dois números.
</details>

<details>
<summary><b>Como ligo a minha agenda do Google?</b></summary>
<br>
No computador, abra as configurações do <a href="https://calendar.google.com">Google Agenda</a>, clique na sua agenda e desça até "Integrar agenda". Copie o "Endereço secreto no formato iCal" para o campo <code>agenda</code> do <code>config.json</code> e abra o Ultron de novo. Quem tem esse endereço lê a sua agenda, então não o compartilhe; se vazar, use "Redefinir" na mesma página. Conta de empresa pode não oferecer essa opção.
</details>

<details>
<summary><b>Mudei um compromisso e ele não apareceu. Por quê?</b></summary>
<br>
O Ultron lê a agenda a cada 10 minutos, e o Google pode demorar mais para atualizar esse endereço.
</details>

<details>
<summary><b>Como ligo os lembretes?</b></summary>
<br>
No campo <code>vault</code> do <code>config.json</code>, ponha a pasta do seu vault do Obsidian, que precisa ter uma pasta <code>pessoal</code>, e abra o Ultron de novo. Para concluir um lembrete, clique em "Feito" quando ele avisar ou marque a caixa dele na nota <code>Lembretes</code>.
</details>

<details>
<summary><b>Como ligo o meu Gmail?</b></summary>
<br>
Uma vez só, pelo terminal, na pasta <code>integracoes</code>: <code>node gmail.js conectar "C:\caminho\do\arquivo.json"</code>. O começo do <code>gmail.js</code> explica como conseguir esse arquivo no Google. Depois é só pedir, sem reabrir o Ultron. Se ele disser que falta conectar, o login venceu: rode <code>node gmail.js conectar</code>, sem o arquivo. Para o resumo, o Ollama precisa estar aberto com o <code>qwen3.5:4b</code>; sem ele, aparece o começo de cada e-mail e a voz lê o assunto.
</details>

<details>
<summary><b>Ele me avisa na hora do lembrete?</b></summary>
<br>
Sim, com o Ultron aberto, mesmo escondido. A barra desce sem pegar o teclado e fica até você responder; compromisso da agenda avisa 10 minutos antes. O aviso não tem som. Se o PC estava desligado, o lembrete aparece quando o Ultron abrir. Esconder a barra cala o aviso, mas o lembrete continua aberto.
</details>

<details>
<summary><b>Que horas fica se eu não disser?</b></summary>
<br>
Só com o dia, 9h. Só com a hora, hoje, ou amanhã se já passou. "Às 3" é 15h, a menos que você diga "da manhã". A resposta sempre repete o dia e a hora.
</details>

<details>
<summary><b>As preferências já mudam o jeito de ele responder?</b></summary>
<br>
Ainda não. A lista ainda não é enviada ao cérebro de IA. Para corrigir uma preferência, edite a nota <code>Preferências do Ultron</code> no Obsidian: cada linha que começa com "- " é uma.
</details>

<details>
<summary><b>Qual a diferença entre "me lembra" e "lembra que"?</b></summary>
<br>
"Me lembra de pagar o boleto amanhã" é lembrete, com aviso na hora. "Lembra que eu prefiro café" é preferência. Se a frase tem dia ou hora, vale como lembrete, a não ser que diga "prefiro", "gosto" ou parecido.
</details>

<details>
<summary><b>Como crio uma rotina?</b></summary>
<br>
No campo <code>rotinas</code> do <code>config.json</code>, com um nome, as frases que a chamam e até 10 passos; o <code>config.exemplo.json</code> tem uma pronta. Depois, abra o Ultron de novo. Os passos podem ser <code>abrir_programa</code>, <code>abrir_pasta</code> e <code>abrir_site</code> (com o que já está cadastrado), <code>volume_definir</code> (com <code>nivel</code>), <code>volume_aumentar</code>, <code>volume_baixar</code>, <code>volume_silenciar</code>, <code>midia_tocar</code>, <code>midia_pausar</code>, <code>midia_proxima</code>, <code>midia_anterior</code> e <code>tirar_print</code>. Se um passo falhar, os outros seguem e ele diz qual foi.
</details>

<details>
<summary><b>O "bom dia" pode abrir meus programas?</b></summary>
<br>
Pode. Crie uma rotina com a frase "bom dia": o resumo e os passos acontecem juntos.
</details>

<details>
<summary><b>Fechar um programa pode perder trabalho?</b></summary>
<br>
Ele faz o mesmo que clicar no X, então o programa pode perguntar se você quer salvar. Nunca encerra à força.
</details>

<details>
<summary><b>Por que não abre um aplicativo da Microsoft Store?</b></summary>
<br>
Agora abre. Rode o <code>cadastrar.bat</code>: ele descobre o código do aplicativo e o põe no <code>config.json</code>, no campo <code>aplicativo</code>. Para fechar, alguns não funcionam, como a Calculadora, porque o Windows os desenha dentro de outra janela.
</details>

<details>
<summary><b>Ele digitou no lugar errado, ou não digitou. Por quê?</b></summary>
<br>
Ele escreve no campo do Chrome em que o cursor está. Clique no campo primeiro e depois peça, de preferência pela voz: assim o Chrome continua na frente. Com várias janelas do Chrome, vale a última que você usou. Se o Windows não deixar trazer o Chrome para a frente, ele avisa e não digita nada.
</details>

<details>
<summary><b>O segundo cérebro não apareceu. E agora?</b></summary>
<br>
Ele é outro projeto. A pasta <code>Projeto_SecondBrain3D</code> precisa estar ao lado deste projeto, ou no campo <code>segundoCerebro</code> do <code>config.json</code>.
</details>

<details>
<summary><b>Os dados do segundo cérebro e do dashboard se atualizam sozinhos?</b></summary>
<br>
Sim, enquanto o Ultron estiver aberto. Ele liga os coletores em Python, só se não houver um rodando, e os encerra ao sair. Para desligar, use <code>"observadores": false</code> no <code>config.json</code>. O dashboard precisa do próprio <code>config.json</code>, explicado no <a href="../dashboard/README.md">README dele</a>.
</details>

<details>
<summary><b>O atalho já está em uso. Dá para trocar?</b></summary>
<br>
Sim, nos campos <code>atalho</code> e <code>atalhoPanico</code> do <code>config.json</code>.
</details>

## Por dentro

Electron, JavaScript puro, WebGL no núcleo e PowerShell para volume, mídia e janelas.

```
janela/
├── main.js          janela, atalhos, bandeja e bloqueios
├── preload.js       a ponte entre a tela e o processo principal
├── acoes.js         lista de ações, rotinas, confirmação e trava
├── cadastrar.js     acha os programas instalados e os põe no config.json
├── executores.js    o que mexe de verdade no PC
├── saude.js         mede processador, memória, placa de vídeo e disco
├── noticias_clima.js  busca o clima e as manchetes
├── agenda.js        lê os compromissos de hoje no Google Agenda
├── emails.js        entrega à tela os e-mails lidos pelo integracoes/gmail.js
├── lembretes.js     lê e grava a nota de lembretes do vault
├── preferencias.js  lê e grava a nota de preferências do vault
├── correcoes.js     guarda as palavras que ele ouviu errado, os atalhos e o estilo de fala
├── avisos.js        decide a hora de avisar de lembretes e compromissos
├── observadores.js  mantém os dados das áreas atualizados
├── quedas.js        avisa quando a voz ou a tela param
├── medir.js         mede o peso do Ultron aberto
├── voz.js           liga o cérebro, a fala e o microfone, da pasta voz
├── chamados.js      conta os chamados pelo nome e os erros, sem guardar o que foi dito
├── acompanhar.py    encerra os coletores junto com o Ultron
├── regras.js        tamanhos, configuração e arquivos permitidos
├── tela/            a página: núcleo, vidro, áreas e pedidos
└── tests/           testes das regras e da janela de verdade
```

```powershell
npm test
npm run test:janela
npm run medir
```

O segundo abre a janela por cerca de 2 minutos e meio. Não use o PC até ele terminar. O terceiro mede o Ultron já aberto.

---

<div align="center">

Feito por [Reinaldo Rodrigues](https://github.com/Reinaldo-rNeto), em Recife

</div>
