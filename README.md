# Jarvis Pessoal

Assistente de IA pessoal, local-first, com três módulos:

- **Núcleo** — [OpenJarvis](https://github.com/open-jarvis/OpenJarvis) (Stanford, Apache 2.0) rodando com Ollama local + Claude (Anthropic) como fallback automático para raciocínio pesado, e `web_search` nativo pra buscar informação que não está guardada localmente.
- **Memória** — vault do Obsidian, com a skill [obsidian-skills](https://github.com/kepano/obsidian-skills) instalada no Jarvis pra ler/escrever notas. Sincronizado entre dois notebooks via [Syncthing](https://syncthing.net/) (sem depender de nuvem de terceiro).
- **Holograma** — interface de controle por gesto de mão em TouchDesigner (rastreamento de mão + sistema de partículas), inspirada em interfaces tipo Homem de Ferro. Ainda em fase de protótipo.

Também dá pra acessar o núcleo pelo celular, via `jarvis serve` (servidor compatível com clientes OpenAI) + Tailscale.

## Janela do Ultron

A interface do assistente no Windows, com barra no topo, tela cheia e pedidos escritos, fica em [`janela/`](janela/README.md).

## Plano completo

O roteiro detalhado (arquitetura, fases, comandos reais, decisões em aberto) fica em [`docs/plano.html`](docs/plano.html) — atualizado conforme o projeto avança.

## Dispositivos

| Notebook | Papel | Vault |
|---|---|---|
| DESKTOP-F9ONJ98 | principal | `C:\Users\kingo\Documents\Reynas` |
| DESKTOP-BCUP0AC | secundário | `C:\Users\Reynas\Documents\Reynas` |

Sincronizados via Syncthing, pasta `Memoria Parcial Jarvis` (id `inwiy-nvknh`).

## Segurança

Nenhuma chave de API, senha ou token fica neste repositório — tudo isso é configurado como variável de ambiente local em cada máquina (ver `config/config.toml.example`). O conteúdo do vault (notas pessoais) também não é versionado aqui; ele é sincronizado separadamente pelo Syncthing.

## Status

- [x] Sincronização do vault entre os dois notebooks (Syncthing)
- [ ] Núcleo instalado (OpenJarvis + Ollama)
- [ ] Claude como engine de fallback + web_search
- [ ] Skill do Obsidian instalada
- [ ] Acesso pelo celular (jarvis serve + Tailscale)
- [ ] Voz (opcional)
- [ ] Protótipo de holograma por gesto (TouchDesigner)
- [ ] Integração holograma + núcleo
