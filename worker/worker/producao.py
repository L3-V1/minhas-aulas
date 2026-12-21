"""Etapas Animação e Ajuste: o Claude escreve e renderiza a cena; o worker confere e faz a versão final."""

from __future__ import annotations

import ast
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from worker import claude, config
from worker.animacao import Animacao, agora_iso

CENA = "cena.py"
CLASSE = "Animacao"
PREVIA = Path("media/videos/cena/480p15/Animacao.mp4")
FINAL = Path("media/videos/cena/1080p30/Animacao.mp4")


class FalhaProducao(Exception):
    pass


def ambiente() -> dict:
    """PATH com o venv do worker primeiro: `manim` e `uv run manim` usam as mesmas dependências."""
    env = dict(os.environ)
    bin_venv = str(Path(sys.executable).parent)
    tex = Path.home() / ".TinyTeX/bin/x86_64-linux"
    env["PATH"] = os.pathsep.join([bin_venv, str(tex), env.get("PATH", "")])
    env["UV_PROJECT"] = str(config.WORKER)
    env["MINHAS_AULAS_DADOS"] = str(config.DADOS)
    return env


def preparar(anim: Animacao) -> Path:
    """Diretório de trabalho com cópias do tema, das fontes, da voz e do Roteiro."""
    d = config.trabalho(anim.id)
    d.mkdir(parents=True, exist_ok=True)
    for nome in ("tema", "fontes"):
        shutil.copytree(config.WORKER / nome, d / nome, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns("__pycache__", "media"))
    shutil.copy2(config.WORKER / "worker" / "voz.py", d / "tema" / "voz.py")
    (d / "roteiro.json").write_text(json.dumps(anim.roteiro, ensure_ascii=False, indent=2), encoding="utf-8")
    return d


def falas_ausentes(cena_py: Path, roteiro: dict) -> list[str]:
    """Falas do Roteiro que não aparecem literalmente em cena.py (ignora diferenças de espaço)."""
    def norm(s: str) -> str:
        return " ".join(s.split())

    try:
        arvore = ast.parse(cena_py.read_text(encoding="utf-8"))
    except SyntaxError:
        return [c["fala"] for c in roteiro["cenas"]]
    textos = {norm(n.value) for n in ast.walk(arvore) if isinstance(n, ast.Constant) and isinstance(n.value, str)}
    return [c["fala"] for c in roteiro["cenas"] if norm(c["fala"]) not in textos]


def duracao_s(video: Path) -> float:
    saida = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
        capture_output=True, text=True, check=True,
    ).stdout
    return float(saida.strip())


def conferir_previa(d: Path, anim: Animacao) -> str | None:
    """Devolve o problema da prévia, ou None se ela está boa. A prévia é apagada antes de cada rodada."""
    previa = d / PREVIA
    if not previa.exists():
        return f"o vídeo {PREVIA} não foi gerado nesta rodada"
    if faltando := falas_ausentes(d / CENA, anim.roteiro):
        return "estas falas do Roteiro não estão idênticas em cena.py: " + " | ".join(faltando)
    seg = duracao_s(previa)
    if not config.DURACAO_MIN_S <= seg <= config.DURACAO_MAX_S:
        return f"a duração ficou em {seg:.0f}s; precisa estar entre 60 e 180 s"
    return None


def renderizar_final(d: Path) -> Path:
    """1080p30, rodado pelo worker para não gastar turnos do Claude."""
    log = d / "render-final.log"
    with log.open("w", encoding="utf-8") as f:
        proc = subprocess.run(
            ["manim", "-qh", "--fps", "30", CENA, CLASSE],
            cwd=d, env=ambiente(), stdout=f, stderr=subprocess.STDOUT, timeout=config.TIMEOUT_RENDER_S,
        )
    final = d / FINAL
    if proc.returncode != 0 or not final.exists():
        raise FalhaProducao(f"render final falhou (veja {log})")
    return final


def _rodada(prompt: str, d: Path, anim: Animacao, etapa: str, resume: str | None, chamar) -> str | None:
    """Uma chamada agêntica; devolve o session_id (ou o que havia)."""
    try:
        r = chamar(
            prompt, cwd=d, etapa=etapa, animacao_id=anim.id,
            tools=config.FERRAMENTAS_ANIMACAO, allowed_tools=config.PERMITIDAS_ANIMACAO,
            permission_mode="acceptEdits", max_turns=config.MAX_TURNOS_ANIMACAO,
            resume=resume, timeout=config.TIMEOUT_ANIMACAO_S, env=ambiente(),
        )
        (d / f"{etapa}.log").open("a", encoding="utf-8").write(f"[{agora_iso()}] {r.texto}\n")
        return r.session_id or resume
    except claude.ErroClaude as e:
        (d / f"{etapa}.log").open("a", encoding="utf-8").write(f"[{agora_iso()}] ERRO {e}\n")
        return e.session_id or resume


def _produzir(anim: Animacao, caminho: Path, d: Path, etapa: str, prompt: str, resume: str | None,
              chamar, renderizar, enviar) -> None:
    anim.estado = "produzindo"
    anim.salvar(caminho)
    problema = None
    for rodada in range(1, config.RODADAS_ANIMACAO + 1):
        anim.tentativas += 1
        texto = prompt if problema is None else (
            f"Continue o trabalho. Problema encontrado pelo worker: {problema}. "
            "Corrija cena.py e renderize de novo em -ql."
        )
        (d / PREVIA).unlink(missing_ok=True)
        sessao = _rodada(texto, d, anim, etapa, resume, chamar)
        if sessao:
            anim.sessao_claude = resume = sessao
        anim.salvar(caminho)
        problema = conferir_previa(d, anim)
        if problema is None:
            break
    if problema:
        anim.estado = "falhou"
        anim.motivo_falha = f"{etapa}: {problema}"
        anim.salvar(caminho)
        raise FalhaProducao(anim.motivo_falha)

    try:
        final = renderizar(d)
    except FalhaProducao as e:
        anim.estado, anim.motivo_falha = "falhou", str(e)
        anim.salvar(caminho)
        raise
    anim.video_local = str(final)
    anim.motivo_falha = None
    anim.salvar(caminho)
    enviar(anim, final)
    anim.estado = "em_revisao"
    anim.salvar(caminho)


def _enviar_drive(anim: Animacao, video: Path) -> None:
    from worker import drive

    drive.enviar_video(anim, video)


def animar(anim: Animacao, caminho: Path, chamar=claude.rodar, renderizar=renderizar_final,
           enviar=_enviar_drive) -> None:
    if anim.estado not in ("roteiro_aprovado", "produzindo", "falhou"):
        raise FalhaProducao(f"estado '{anim.estado}': aprove o Roteiro (estado roteiro_aprovado) antes de animar")
    if not anim.roteiro:
        raise FalhaProducao("a Animação não tem Roteiro")
    d = preparar(anim)
    prompt = (config.PROMPTS / "animacao.md").read_text(encoding="utf-8")
    _produzir(anim, caminho, d, "animar", prompt, None, chamar, renderizar, enviar)


def ajustar(anim: Animacao, caminho: Path, comentario: str | None = None, chamar=claude.rodar,
            renderizar=renderizar_final, enviar=_enviar_drive) -> None:
    """Com `comentario`, anexa e ajusta (CLI); sem ele, usa o último de `comentarios` (fila)."""
    if anim.estado not in ("em_revisao", "ajuste_pedido", "produzindo", "falhou"):
        raise FalhaProducao(f"estado '{anim.estado}': só dá para ajustar uma Animação em revisão")
    d = config.trabalho(anim.id)
    if not (d / CENA).exists():
        raise FalhaProducao(f"não achei {d / CENA}; rode animar antes")
    if comentario is not None:
        anim.comentarios.append({"texto": comentario, "em": agora_iso()})
    elif anim.comentarios and anim.comentarios[-1].get("texto", "").strip():
        comentario = anim.comentarios[-1]["texto"]
    else:
        raise FalhaProducao("pedido de ajuste sem comentário em 'comentarios'")
    modelo = (config.PROMPTS / "ajuste.md").read_text(encoding="utf-8")
    prompt = modelo.replace("{{comentario}}", comentario)
    _produzir(anim, caminho, d, "ajustar", prompt, anim.sessao_claude,
              _com_sessao_nova_se_expirada(chamar), renderizar, enviar)


def _com_sessao_nova_se_expirada(chamar):
    """Se o --resume falhar (sessão expirada), começa uma sessão nova; o prompt já manda ler cena.py."""
    def envolvida(prompt, *, resume=None, **kw):
        try:
            return chamar(prompt, resume=resume, **kw)
        except claude.ErroClaude as e:
            if resume and "session" in str(e).lower():
                return chamar(prompt, resume=None, **kw)
            raise
    return envolvida
