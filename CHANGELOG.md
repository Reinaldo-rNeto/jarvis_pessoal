# Mudanças

## 1.1.0 (em andamento)

### Novo
- Chrome: abrir uma ou várias abas, pesquisar no Google, no YouTube e no Maps, e digitar no campo em que o cursor está. Com Enter, pede o ok.
- `cadastrar.bat`: acha os programas instalados e os cadastra, com a sua escolha.
- Aplicativos da Microsoft Store, como o Claude, já podem ser abertos.
- Sites do cadastro abrem no Chrome, se ele estiver cadastrado.
- O texto da resposta espera a voz começar, por até 1,5 s. Erro e pergunta de confirmação continuam na hora.
- As frases fixas mais comuns ficam prontas em disco e saem na hora, e a voz Faber já carrega ao abrir.
- Resposta longa da IA começa a ser falada numa vírgula, sem esperar a frase inteira.
- `voz/medir.py`: mede quanto a voz demora em cada etapa.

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
