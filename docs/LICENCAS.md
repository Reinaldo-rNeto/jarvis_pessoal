# Licenças do que o Ultron usa

Conferido em 25/12/2026, nos pacotes instalados e nas páginas dos modelos. Isto é um levantamento, não um parecer jurídico.

**Resumo:** para uso pessoal, tudo certo. Para vender ou distribuir um pacote pronto, há três pontos de atenção: a voz William, a nuvem de teste da NVIDIA e as bibliotecas GPL da voz.

## Programas e bibliotecas

| O quê | Para quê | Licença | Uso comercial |
|---|---|---|---|
| Electron | Janela | MIT | Sim |
| Three.js | Escritório e gestos | MIT | Sim |
| MediaPipe 0.10.35 e modelo de mãos | Gestos | Apache 2.0 | Sim |
| httpx, numpy, scipy, soundfile | Voz | BSD | Sim |
| sounddevice, faster-whisper, CTranslate2, ONNX Runtime | Voz | MIT | Sim |
| PyAV | Voz | BSD | Sim; o FFmpeg que vem junto tem licença própria |
| edge-tts | Falar com a voz William | LGPL 3.0 | Sim, a biblioteca. O serviço, ver abaixo |
| piper-tts | Falar com a voz Faber | GPL 3.0 | Sim, mas quem distribuir junto segue a GPL |
| praat-parselmouth | Efeito da voz | GPL 3.0 | Sim, mas quem distribuir junto segue a GPL |
| cuBLAS, cuDNN e NVRTC | Voz na placa de vídeo | Proprietária da NVIDIA | Uso, sim. Para redistribuir, ler os termos da NVIDIA |
| Efeito adaptado do OpenUltron | Voz | Apache 2.0 | Sim, com crédito (está em `voz/fala.py`) |

As demais dependências da voz são MIT, BSD, Apache 2.0, MPL 2.0 ou PSF, e todas permitem uso comercial.

## Vozes e modelos

| O quê | Onde roda | Licença | Uso comercial |
|---|---|---|---|
| Voz William | Serviço da Microsoft | Sem licença própria para este uso | **Não contar com isso.** Não achei permissão escrita |
| Voz Faber | Neste PC | Gravações CC0; voz de base CC BY 4.0 | Sim, com crédito |
| Whisper small e large-v3-turbo | Neste PC | MIT | Sim |
| Qwen 3.5 4B | Neste PC, no Ollama | Apache 2.0 | Sim |
| Nemotron 3.5 Lightning | Nuvem da NVIDIA | OpenMDW 1.1 | O modelo, sim. **A chave grátis, não:** é só para teste |

**Crédito da voz Faber:** treinada a partir da voz de Cori Samuel, do conjunto [Hi-Fi Multi-Speaker English TTS](https://www.openslr.org/109/) (CC BY 4.0). O Piper trocou essa base no fim de 2026; cópias antigas da Faber vinham de uma base sem uso comercial. A que o instalador baixa hoje é a nova.

## O projeto pode usar Apache 2.0?

Sim, para o código deste repositório: ele não traz as bibliotecas GPL junto, só diz quais baixar, e a Apache 2.0 é compatível com a GPL 3.0. Já um instalador único com a voz embutida teria de ser distribuído pelas regras da GPL 3.0. Quem quiser evitar isso precisa trocar o `piper-tts` e o `praat-parselmouth`.

A licença ainda não foi escolhida, por isso não há arquivo `LICENSE`.

## Fontes

- [Voz Faber](https://huggingface.co/rhasspy/piper-voices/blob/main/pt/pt_BR/faber/medium/MODEL_CARD) e [uso comercial das vozes do Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md)
- [Whisper large-v3-turbo](https://huggingface.co/deepdml/faster-whisper-large-v3-turbo-ct2) e [Qwen 3.5](https://ollama.com/library/qwen3.5:4b)
- [Nemotron 3.5 Lightning](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-NVFP4) e [termos de teste da NVIDIA](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf)
- [Termos do CUDA](https://docs.nvidia.com/cuda/eula/index.html)
- [Dúvida sobre uso comercial do edge-tts, no fórum da Microsoft](https://learn.microsoft.com/en-us/answers/questions/2088770/are-opensource-edge-tts-free-for-commercial-use)
