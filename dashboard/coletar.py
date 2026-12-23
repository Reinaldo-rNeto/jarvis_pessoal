"""Dashboard do Ultron: coletor de dados (só biblioteca padrão do Python).

O que faz:
  Procura os projetos com git nas suas pastas, lê o histórico de cada um, junta com as notas e as
  sessões do vault e grava dados.js. A página só desenha: por isso o dashboard abre na hora.

Como usar (na pasta dashboard):
  python coletar.py               coleta uma vez
  python coletar.py --observar    fica rodando e atualiza sozinho quando algo muda (Ctrl+C sai)
  Sem terminal: dois cliques em atualizar.bat

Perguntas rápidas:
  - Ele muda alguma coisa nos projetos? Não. Só lê (git log, git status, git ls-tree) e nunca usa a rede.
  - O que vai para dados.js? Números, mensagens de commit curtas, sessões e próximos passos. Nunca código nem
    o texto das notas. Mesmo assim é pessoal: dados.js e config.json ficam fora do git.
  - Onde configuro as pastas? Em config.json (copie de config.exemplo.json).
  - Preciso ligar o --observar? Com o Ultron aberto, não: ele liga. O arquivo .vivo mostra que já há um rodando.
  - Por que a segunda vez é rápida? O histórico já lido fica em .cache.json e só é relido se houver commit novo.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
from pathlib import Path
from urllib.parse import quote

AQUI = Path(__file__).resolve().parent
# Pastas que nunca têm projeto seu dentro: pular deixa a busca rápida
PULAR = {"node_modules", ".venv", "venv", "dist", "build", "__pycache__", ".git", ".obsidian", "vendor", "target",
         "site-packages", ".next", "android", "ios", "AppData", "Claude outputs"}
# Arquivos gerados ou de terceiros não contam como linha escrita
GERADO = re.compile(r"(^|/)(vendor|node_modules|dist|build|target|coverage)/|(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|"
                    r"\.min\.(js|css)|\.map|\.svg|\.csv|\.ipynb|\.lock)$", re.I)
LING = {".py": "Python", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript", ".ts": "TypeScript", ".tsx": "TypeScript",
        ".css": "CSS", ".scss": "CSS", ".html": "HTML", ".sql": "SQL", ".md": "Documentação", ".bat": "Scripts", ".ps1": "Scripts",
        ".sh": "Scripts", ".vbs": "Scripts", ".java": "Java", ".kt": "Kotlin", ".rs": "Rust", ".yml": "Configuração", ".yaml": "Configuração",
        ".json": "Configuração", ".toml": "Configuração"}
SEM_JANELA = {"creationflags": 0x08000000} if os.name == "nt" else {}  # no Windows, não pisca janela preta


def git(pasta: Path, *args: str) -> str:
    """Roda um comando git de leitura. Erro ou demora viram texto vazio: um projeto ruim não derruba o resto."""
    try:
        r = subprocess.run(["git", "--no-optional-locks", "-c", "core.quotepath=off", "-C", str(pasta), *args], capture_output=True, timeout=120, **SEM_JANELA)
        return r.stdout.decode("utf-8", "replace") if r.returncode == 0 else ""
    except (OSError, subprocess.TimeoutExpired):
        return ""


def norm(s: str) -> str:
    """Minúsculas, sem acento e sem pontuação: serve para comparar nomes."""
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def ler(p: Path) -> str:
    try:
        return p.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


# ---- Projetos -----------------------------------------------------------------------------------

def achar_repos(raizes: list[str], prof: int, ignorar: set[str]) -> list[Path]:
    """Pastas com .git, sem entrar em repositório dentro de repositório."""
    achados: dict[str, Path] = {}

    def descer(p: Path, n: int) -> None:
        if (p / ".git").exists():
            achados.setdefault(str(p.resolve()).lower(), p)
            return
        if n <= 0:
            return
        try:
            filhos = [f for f in os.scandir(p) if f.is_dir(follow_symlinks=False)]
        except OSError:
            return
        for f in filhos:
            if f.name not in PULAR and f.name not in ignorar and not f.name.startswith("."):
                descer(Path(f.path), n - 1)

    for r in raizes:
        if Path(r).is_dir():
            descer(Path(r), prof)
    return sorted(achados.values(), key=lambda p: p.name.lower())


def tipo_do_commit(msg: str) -> str:
    """Conventional commits: feat, fix, docs... Fora do padrão vira 'outro'."""
    m = re.match(r"(feat|fix|docs|refactor|chore|test|style|perf|build|ci)(\([^)]*\))?!?:", msg.lower())
    return m.group(1) if m else "outro"


def historico(pasta: Path) -> list:
    """Commits como [segundos, tipo, linhas novas, linhas removidas, mensagem]."""
    saida = []
    for bloco in git(pasta, "log", "--no-merges", "-n", "1500", "--numstat", "--format=%x1e%ct%x1f%s").split("\x1e")[1:]:
        topo, _, resto = bloco.partition("\n")
        quando, _, msg = topo.partition("\x1f")
        mais = menos = 0
        for linha in resto.splitlines():
            c = linha.split("\t")
            if len(c) == 3 and c[0].isdigit() and c[1].isdigit() and not GERADO.search(c[2]):
                mais += int(c[0])
                menos += int(c[1])
        saida.append([int(quando), tipo_do_commit(msg), mais, menos, msg[:110]])
    return saida


def arquivos(pasta: Path) -> dict:
    """Quantidade de arquivos, tamanho por linguagem e sinais de organização, direto do último commit."""
    ling: dict[str, int] = {}
    nomes = []
    for linha in git(pasta, "ls-tree", "-r", "-l", "HEAD").splitlines():
        meta, _, nome = linha.partition("\t")
        nomes.append(nome)
        tam = meta.split()[-1]
        tipo = LING.get(Path(nome).suffix.lower())
        if tipo and tam.isdigit() and not GERADO.search(nome):
            ling[tipo] = ling.get(tipo, 0) + int(tam)
    baixo = [n.lower() for n in nomes]
    return {"arquivos": len(nomes), "ling": ling,
            "readme": any(re.match(r"readme(\.\w+)?$", n) for n in baixo),
            "testes": sum(1 for n in baixo if re.search(r"(^|/)(test_[^/]+|[^/]+[._](test|spec)\.\w+|[^/]+_test\.\w+)$", n)),
            "licenca": any(re.match(r"licen[cs]e", n) for n in baixo), "gitignore": ".gitignore" in baixo}


def ler_repo(pasta: Path, cache: dict) -> dict:
    head = git(pasta, "rev-parse", "HEAD").strip()
    chave = str(pasta).lower()
    base = cache.get(chave)
    if not base or base.get("head") != head:
        base = {"head": head, "commits": historico(pasta) if head else [], **(arquivos(pasta) if head else {"arquivos": 0, "ling": {}})}
        cache[chave] = base
    p = {k: v for k, v in base.items() if k != "head"}
    p["id"] = pasta.name
    p["nome"] = re.sub(r"\s+", " ", re.sub(r"^projeto[ _-]+", "", pasta.name, flags=re.I).replace("_", " ")).strip() or pasta.name
    if norm(p["nome"]) in {"backend", "frontend", "api", "app", "site", "web", "server", "servidor"}:  # nome genérico: junta o da pasta de cima
        p["nome"] = re.sub(r"^projeto[ _-]+", "", pasta.parent.name, flags=re.I).replace("_", " ") + " " + p["nome"]
    p["pendentes"] = len(git(pasta, "status", "--porcelain").splitlines())
    remoto = git(pasta, "remote", "get-url", "origin").strip()
    p["remoto"] = bool(remoto)
    m = re.match(r"(?:https://(?:[^@/]*@)?|git@)github\.com[/:]([\w.-]+/[\w.-]+?)(?:\.git)?/?$", remoto)
    p["github"] = f"https://github.com/{m.group(1)}" if m else None  # sem usuário nem senha que estejam no endereço
    p["enviar"] = len(git(pasta, "log", "--oneline", "@{upstream}..HEAD").splitlines()) if remoto else 0
    return p


# ---- Vault: notas dos projetos e sessões -----------------------------------------------------------

def limpar(t: str) -> str:
    """Tira a marcação do Obsidian: [[Nota|texto]] vira texto."""
    t = re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]", r"\2", t)
    return re.sub(r"\s+", " ", re.sub(r"\[\[([^\]]+)\]\]", r"\1", t).replace("`", "").replace("**", "")).strip()


def curto(t: str) -> str:
    """Título de nota costuma ter subtítulo: fica só o nome, que é o que cabe na aba."""
    return re.split(r"\s+[—–|]\s+|\s+\(|:\s", t)[0].strip() or t


def ler_notas(vault: Path) -> list[dict]:
    notas = []
    for arq in sorted((vault / "projetos").rglob("*.md")):
        if arq.stem.lower() == "index" or arq.name.startswith("_"):
            continue
        t = ler(arq)
        titulo = re.search(r'^title:\s*"?([^"\n]+)"?', t, re.M)
        status = re.search(r'^status:\s*"?([^"\n]+)"?', t, re.M)
        prox = re.search(r"^#+\s*Pr[óo]ximos?\s+passos?[^\n]*\n+(.+?)(?=\n#|\Z)", t, re.M | re.S | re.I)
        linha = next((x for x in prox.group(1).splitlines() if x.strip()), "") if prox else ""
        rel = arq.relative_to(vault).with_suffix("").as_posix()
        notas.append({"arq": arq.stem, "titulo": limpar(titulo.group(1)) if titulo else arq.stem, "texto": t, "fundo": len(arq.relative_to(vault).parts),
                      "status": limpar(status.group(1))[:90] if status else None, "proximo": limpar(re.sub(r"^\s*[-*\d.]+\s+(\[[ x]\]\s*)?", "", linha))[:260] or None,
                      "feitas": len(re.findall(r"^\s*[-*] \[x\]", t, re.M | re.I)), "abertas": len(re.findall(r"^\s*[-*] \[ \]", t, re.M)),
                      "obsidian": f"obsidian://open?vault={quote(vault.name, safe='')}&file={quote(rel, safe='')}"})
    return notas


def nota_do_projeto(p: dict, notas: list[dict]) -> dict | None:
    """Liga a pasta à nota: vale mais quem cita a pasta na linha 'Pasta:', depois o nome parecido."""
    alvo, melhor, pontos = set(norm(p["nome"]).split()) - {"de", "do", "da", "projeto"}, None, 0.0
    for n in notas:
        nome = set(norm(n["arq"]).split())
        s = 3.0 * len(alvo & nome) / max(1, len(alvo)) - 0.4 * (n["fundo"] - 2) - 0.05 * len(nome)
        if re.search(rf"^.*pasta.*{re.escape(p['id'])}\b", n["texto"], re.M | re.I):
            s += 3
        elif p["id"] in n["texto"]:
            s += 0.5
        if s > pontos:
            melhor, pontos = n, s
    return melhor if pontos >= 1.6 else None


def ler_sessoes(vault: Path) -> list[dict]:
    """Linhas do memory.md: data · [[Projeto]]: o que foi feito · próximo: ..."""
    saida = []
    for linha in ler(vault / "memory.md").splitlines():
        m = re.match(r"-\s*(\d{4}-\d{2}-\d{2})\s*·\s*(.+)", linha)
        if not m:
            continue
        corpo, _, prox = re.sub(r"·\s*pr[óo]ximo:\s*", "\x1f", m.group(2), count=1, flags=re.I).partition("\x1f")
        dono = re.match(r"\[\[([^\]|]+)[^\]]*\]\]|([^:·]{2,60}?)(?=\s*[:(·])", corpo)
        nome = limpar((dono.group(1) or dono.group(2)) if dono else "")
        texto = limpar(corpo[dono.end():] if dono else corpo).lstrip(" :·")
        saida.append({"d": m.group(1), "nome": nome, "texto": texto[:260], "proximo": limpar(prox)[:260]})
    return saida


# ---- Juntar e gravar -------------------------------------------------------------------------------------

def coletar(cfg: dict, cache: dict) -> dict:
    vault = Path(cfg.get("vault") or "")
    tem = bool(cfg.get("vault")) and vault.is_dir()
    notas, sessoes = (ler_notas(vault), ler_sessoes(vault)) if tem else ([], [])
    apelidos = cfg.get("apelidos") or {}
    projetos, usadas = [], set()
    for pasta in achar_repos(cfg.get("raizes") or [], int(cfg.get("profundidade", 4)), set(cfg.get("ignorar") or [])):
        p = ler_repo(pasta, cache)
        n = nota_do_projeto(p, notas)
        if n:
            usadas.add(n["arq"])
            p.update({k: n[k] for k in ("status", "proximo", "feitas", "abertas", "obsidian")}, nota=n["arq"], nome=curto(n["titulo"]))
        projetos.append(p)
    # Assunto que só existe no vault (canal, setup...) também vira dashboard
    for n in notas:
        if n["arq"] not in usadas and n["fundo"] == 2:
            projetos.append({"id": n["arq"], "nome": curto(n["titulo"]), "nota": n["arq"], "commits": [], "ling": {}, "arquivos": 0, "pendentes": 0, "semcodigo": True,
                             **{k: n[k] for k in ("status", "proximo", "feitas", "abertas", "obsidian")}})
    for p in projetos:
        p["nome"] = (cfg.get("nomes") or {}).get(p["id"], p["nome"])  # nome escolhido por você em config.json
        p["apelidos"] = sorted({norm(x) for x in [p["id"], p["nome"], p.get("nota") or "", re.sub(r"^projeto[ _-]+", "", p["id"], flags=re.I), *apelidos.get(p["id"], [])] if norm(x)})
    # Dono de cada sessão
    por_nome = {a: p["id"] for p in reversed(projetos) for a in p["apelidos"]}
    for s in sessoes:
        s["p"] = por_nome.get(norm(s["nome"]))
        if not s["p"]:
            s["p"] = next((i for a, i in por_nome.items() if len(a) > 4 and norm(s["nome"]).startswith(a)), None)
    return {"gerado": int(time.time() * 1000), "projetos": projetos, "sessoes": sessoes}


def gravar(caminho: Path, texto: str) -> None:
    """Grava ao lado e troca de uma vez: a página nunca lê um arquivo pela metade."""
    tmp = caminho.with_suffix(".tmp")
    tmp.write_text(texto, encoding="utf-8")
    for i in range(10):
        try:
            os.replace(tmp, caminho)
            return
        except PermissionError:  # o navegador está lendo neste instante
            time.sleep(0.1 * (i + 1))
    raise PermissionError(f"não consegui trocar {caminho.name}")


def assinatura(cfg: dict, repos: list[Path]) -> tuple:
    """Muda quando há commit, arquivo preparado, nota ou sessão nova. Conferir isto é quase de graça."""
    alvos = [p / ".git" / x for p in repos for x in ("logs/HEAD", "index", "FETCH_HEAD")]
    v = Path(cfg.get("vault") or "")
    if cfg.get("vault"):
        alvos += [v / "memory.md", *(v / "projetos").rglob("*.md")]
    r = []
    for a in alvos:
        try:
            r.append(a.stat().st_mtime_ns)
        except OSError:
            r.append(0)
    return tuple(r)


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Coleta os dados do dashboard do Ultron.")
    ap.add_argument("--config", type=Path, default=AQUI / "config.json")
    ap.add_argument("--saida", type=Path, default=AQUI)
    ap.add_argument("--observar", action="store_true", help="fica rodando e atualiza quando algo muda")
    ap.add_argument("--intervalo", type=float, default=15.0)
    a = ap.parse_args()
    if not a.config.is_file():
        print(f"Falta o {a.config.name}. Copie config.exemplo.json com esse nome e ajuste as pastas.", file=sys.stderr)
        return 1
    try:
        cfg = json.loads(a.config.read_text(encoding="utf-8-sig"))
    except ValueError as e:
        print(f"{a.config.name} tem um erro de escrita: {e}", file=sys.stderr)
        return 1
    arq_cache = a.saida / ".cache.json"
    try:
        cache = json.loads(arq_cache.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        cache = {}

    def rodada() -> None:
        t = time.time()
        d = coletar(cfg, cache)
        gravar(a.saida / "dados.js", "window.DASH = " + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n")
        gravar(arq_cache, json.dumps(cache, ensure_ascii=False))
        print(f"{time.strftime('%H:%M:%S')} {sum(1 for p in d['projetos'] if not p.get('semcodigo'))} projetos com código, {len(d['projetos'])} assuntos, "
              f"{sum(len(p['commits']) for p in d['projetos'])} commits, {len(d['sessoes'])} sessões em {time.time() - t:.1f} s", flush=True)

    rodada()
    ultima, repos, busca = None, [], 0.0
    while a.observar:
        if time.time() - busca > 600:  # de dez em dez minutos procura projeto novo
            repos, busca = achar_repos(cfg.get("raizes") or [], int(cfg.get("profundidade", 4)), set(cfg.get("ignorar") or [])), time.time()
        agora = assinatura(cfg, repos)
        if ultima is not None and agora != ultima:
            try:
                rodada()
            except Exception as e:  # noqa: BLE001 - o observador não pode morrer por uma rodada ruim
                print(f"coletor: {e}", file=sys.stderr, flush=True)
            agora = assinatura(cfg, repos)
        ultima = agora
        try:
            (a.saida / ".vivo").touch()  # sinal para o Ultron não ligar um segundo coletor
        except OSError:
            pass  # sem o sinal, o pior caso são dois coletores gravando a mesma coisa
        time.sleep(a.intervalo)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)
