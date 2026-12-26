# Mudanças

## 1.2.1 (26/12/2026)

### Corrigido
- Chamado pelo nome, a resposta longa sobre uma notícia aparecia cortada na barra. Agora ela aparece inteira em cima da lista.

### Mudou
- Demonstração do README refeita, com o chamado pelo nome, as notícias e as abas do Chrome.

## 1.2.0 (26/12/2026)

### Novo
- Perguntas sobre notícias: "o que houve com a Nvidia?", "tem novidade do GTA 6?", "quem ganhou o jogo do Sport?". A IA responde em 2 ou 3 frases, só com as manchetes achadas, e diz a fonte e há quanto tempo saiu.
- Se as manchetes não responderem, ele diz isso e deixa a lista na tela.
- `voz/fiel.py`: confere cada frase da IA antes de ela aparecer. Número ou nome que não está nas matérias derruba a frase.
- "Me explica essa notícia", "e a segunda?", "quem publicou?" e "abre a terceira" usam a última lista, por até 10 minutos.
- `voz/medir.py --noticias`: mede da pergunta ao primeiro som, com a nuvem e com o PC.

### Mudou
- Ao perguntar, notícia com mais de 5 minutos é buscada na hora, e um site lento não segura a resposta por mais de 3 segundos. O painel continua a cada 30 minutos.
- Quando não dá para atualizar, a frase diz isso em vez de "Sem internet", que nem sempre era o motivo.

### Segurança
- O assunto passa pelo filtro de privacidade antes de ir ao Google Notícias. Se o filtro barrar ou não responder, ele avisa e não busca. Sem a pasta `voz` instalada, só os temas prontos funcionam.
- A IA lê a notícia sem a lista de ações e sem a conversa, e qualquer ação que ela sugerir é descartada. Nada da notícia fica na conversa.

## 1.1.0 (26/12/2026)

### Novo
- Chrome: abrir uma ou várias abas, pesquisar no Google, no YouTube e no Maps, e digitar no campo em que o cursor está. Com Enter, pede o ok.
- `cadastrar.bat`: acha os programas instalados e os cadastra, com a sua escolha.
- Aplicativos da Microsoft Store, como o Claude, já podem ser abertos.
- Sites do cadastro abrem no Chrome, se ele estiver cadastrado.
- O texto da resposta espera a voz começar, por até 1,5 s. Erro e pergunta de confirmação continuam na hora.
- As frases fixas mais comuns ficam prontas em disco e saem na hora, e a voz Faber já carrega ao abrir.
- Resposta longa da IA começa a ser falada numa vírgula, sem esperar a frase inteira.
- `voz/medir.py`: mede quanto a voz demora em cada etapa.
- Se a voz William não começar em 2,5 s, a resposta inteira sai pela Faber. O pedido seguinte tenta a William de novo, e só 2 demoras seguidas a deixam 1 minuto de fora.
- "Ultron, está aí?", "está me ouvindo?" e parecidas têm resposta na hora, sem IA.
- Só "Ultron": ele responde "Oi?" ou "Estou aqui." e ouve o pedido, sem perder o que você já começou a dizer.
- Aberto pelo Windows, começa só na bandeja. Aberto por você, continua mostrando a barra.
- Notícias por tema: Brasil, mundo, economia, tecnologia, ciência, esportes, jogos e Pernambuco. Qualquer outro assunto vem do Google Notícias.
- Ele lê as três primeiras manchetes em voz alta, e o painel mostra as principais do Brasil, do mundo, de tecnologia e de jogos.
- Chamado pelo nome, mostra notícias, compromissos e e-mails embaixo da barra, sem pegar o teclado.
- Depois da resposta, ouve 20 segundos sem o nome. O tempo muda nos Ajustes: 8, 20 ou 30.
- Oferece ligar o "Ouvindo sempre" uma vez. Nunca liga sozinho.

### Corrigido
- Em telas com menos de 960 pixels de altura, a última manchete não cobre mais os botões de baixo.

## 1.0.0 (25/12/2026)

Primeira versão completa do Ultron.

### O que tem
- Janela no topo e em tela cheia, com pedidos escritos ou falados.
- Ações no PC com lista fechada, confirmação por clique e trava de pânico.
- Conversa com modelo na nuvem ou no PC, com filtro de privacidade.
- Fala, microfone por botão e chamado pelo nome ("Ouvindo sempre").
- Agenda, lembretes, avisos, clima, notícias, rotinas e "bom dia".
- Gmail só para leitura, com resumo feito no PC.
- Correções, atalhos, preferências e estilo de fala.
- Segundo cérebro, escritório e dashboard dentro da janela.
- Gestos pela webcam, ainda experimentais.

### Novo desde a 0.1.0
- Painel de ajustes, conexões, lista do que ele sabe fazer e primeira abertura.
- Aviso quando a voz ou a tela caem, e modelos fora da placa com outro programa em tela cheia.
- `instalar.bat` e `desinstalar.bat`.

### Corrigido
- O microfone e o "Ouvindo sempre" não carregavam o Whisper quando as bibliotecas da NVIDIA estavam instaladas.

### Segurança
- O pânico também desliga a câmera, larga a leitura de e-mails e apaga a pergunta aberta.
- A resposta do modelo local que viu algo sensível não vai mais para a nuvem.
- Um convite malfeito na agenda não trava mais o Ultron.
