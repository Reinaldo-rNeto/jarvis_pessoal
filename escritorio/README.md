# Escritório do Ultron

Um escritório 3D só para olhar. O chefe distribui pedidos, a equipe trabalha e, na folga, cada um vive a própria vida.

![Escritório](../docs/img/escritorio-sala.png)

| De perto | Prédio inteiro |
|---|---|
| ![Equipe trabalhando](../docs/img/escritorio-perto.png) | ![Prédio](../docs/img/escritorio-predio.png) |

## Como abrir

Dois cliques em `index.html` (sem servidor e sem internet), ou pelo Ultron: cartão "Escritório", tecla `E`, ou "mostra o escritório".

| Ação | O que acontece |
|---|---|
| Arrastar, roda do mouse | Gira e aproxima |
| Clicar em alguém | Mostra a ficha e a câmera acompanha |
| `P` | Prédio ou escritório |
| `T` | Chama pro trabalho ou dá folga |
| `Esc` | Volta |

## Como funciona a vida deles

Ninguém segue roteiro. Cada um tem cinco vontades que sobem com o tempo, um humor e uma opinião sobre cada colega. Quando fica livre, dá nota para tudo o que é possível naquele momento e sorteia entre as melhores opções. Amizades, brigas e o placar dos jogos nascem disso e ficam guardados no navegador.

O trabalho é **simulado**: nada do Claude é lido ou executado, e nada gasta token. Para mudar a equipe, os gostos ou os tempos, edite `js/config.js`.

Testes: `node tests/test_vida.js`. Para ver outra hora do dia: `index.html?hora=21`.

Three.js r147 (licença MIT) em `vendor/three/`.
