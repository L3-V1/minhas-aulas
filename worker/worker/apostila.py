"""Etapa Apostila: Tópico com `apostila: pedida` → corpo em Markdown com LaTeX, `apostila: rascunho`."""

from __future__ import annotations

import re

from worker import claude, config
from worker.topico import Topico

EXEMPLO = "conteudo/trilhas/1-serie/cinematica/mru.md"


class ApostilaInvalida(Exception):
    pass


def validar(texto: str) -> str:
    """Validação leve; devolve o Markdown sem cercas de código em volta."""
    texto = (texto or "").strip()
    if m := re.fullmatch(r"```(?:markdown|md)?\n(.*?)\n?```", texto, re.S):
        texto = m.group(1).strip()
    if not texto:
        raise ApostilaInvalida("a resposta veio vazia")
    if not texto.startswith("##"):
        raise ApostilaInvalida("a Apostila precisa começar por um título ## (sem texto antes)")
    if texto.count("$$") % 2:
        raise ApostilaInvalida("há um $$ sem par: cada fórmula em bloco abre e fecha com $$")
    return texto + "\n"


def _exemplo() -> str:
    arq = config.REPO / EXEMPLO
    if not arq.exists():
        return "(sem exemplo disponível)"
    corpo = Topico.carregar(arq, raiz=config.REPO / "conteudo/trilhas").corpo
    # A figura SVG do exemplo não serve de modelo (a regra é não usar HTML).
    return re.sub(r"<figure.*?</figure>\n*", "", corpo, flags=re.S).strip()


def montar_prompt(topico: Topico) -> str:
    valores = {
        "trilha": topico.trilha,
        "modulo": topico.modulo,
        "titulo": topico.titulo,
        "resumo": topico.dados.get("resumo", ""),
        "orientacao": topico.dados.get("orientacao_apostila") or "nenhuma",
        "exemplo": _exemplo(),
    }
    modelo = (config.PROMPTS / "apostila.md").read_text(encoding="utf-8")
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(valores.get(m.group(1), m.group(0))), modelo)


def gerar(topico: Topico, chamar=claude.rodar) -> str:
    """Pede a Apostila; se vier inválida, tenta uma vez mais mostrando o erro. Grava o Tópico."""
    prompt = montar_prompt(topico)
    erro = None
    for _ in range(2):
        texto_prompt = prompt if erro is None else (
            f"{prompt}\n\nSua resposta anterior foi inválida: {erro}\n"
            "Responda de novo apenas com o Markdown corrigido."
        )
        r = chamar(texto_prompt, cwd=config.REPO, etapa="apostila", animacao_id=topico.id)
        try:
            corpo = validar(r.texto)
        except ApostilaInvalida as e:
            erro = str(e)
            continue
        topico.corpo = corpo
        topico.apostila = "rascunho"
        topico.salvar()
        return corpo
    raise ApostilaInvalida(erro)
