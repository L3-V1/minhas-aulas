"""Etapa Roteiro: tópico → falas e descrição visual de cada cena, validadas."""

from __future__ import annotations

import json
import re

from pydantic import BaseModel, Field, ValidationError, field_validator

from worker import claude, config
from worker.animacao import Animacao


class RoteiroInvalido(Exception):
    pass


class Cena(BaseModel):
    fala: str = Field(min_length=1, description="texto falado pela narração, em pt-BR")
    visual: str = Field(min_length=1, description="o que aparece na tela durante a fala")


class Roteiro(BaseModel):
    titulo: str = Field(min_length=1)
    cenas: list[Cena] = Field(min_length=1)

    @field_validator("cenas")
    @classmethod
    def duracao_plausivel(cls, cenas: list[Cena]) -> list[Cena]:
        segundos = _segundos(cenas)
        if not config.DURACAO_MIN_S <= segundos <= config.DURACAO_MAX_S:
            raise ValueError(
                f"duração estimada de {segundos:.0f}s fora de 60 a 180 s "
                f"({config.PALAVRAS_POR_MINUTO} palavras por minuto)"
            )
        return cenas

    def duracao_estimada_s(self) -> float:
        return _segundos(self.cenas)


def _segundos(cenas) -> float:
    palavras = sum(len(c.fala.split()) for c in cenas)
    return palavras / config.PALAVRAS_POR_MINUTO * 60


def claude_extrair(texto: str) -> dict:
    try:
        return claude.extrair_json(texto)
    except (ValueError, json.JSONDecodeError) as e:
        raise RoteiroInvalido(f"resposta sem JSON válido: {e}") from e


def validar(dados: dict) -> Roteiro:
    try:
        return Roteiro.model_validate(dados)
    except ValidationError as e:
        raise RoteiroInvalido(str(e)) from e


def montar_prompt(modelo: str, anim: Animacao) -> str:
    valores = {
        "topico": anim.topico,
        "objetivo": anim.objetivo,
        "publico": anim.publico,
        "duracao_alvo": anim.duracao_alvo or "2 min",
    }
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(valores.get(m.group(1), m.group(0))), modelo)


def gerar(anim: Animacao, chamar=claude.rodar) -> Roteiro:
    """Pede o Roteiro; se vier inválido, tenta uma vez mais mostrando o erro."""
    prompt = montar_prompt((config.PROMPTS / "roteiro.md").read_text(encoding="utf-8"), anim)
    erro = None
    for _ in range(2):
        texto_prompt = prompt if erro is None else (
            f"{prompt}\n\nSua resposta anterior foi inválida: {erro}\n"
            "Responda de novo apenas com o JSON corrigido."
        )
        r = chamar(texto_prompt, cwd=config.REPO, etapa="roteiro", animacao_id=anim.id)
        try:
            roteiro = validar(claude_extrair(r.texto))
        except RoteiroInvalido as e:
            erro = str(e)
            continue
        anim.roteiro = roteiro.model_dump()
        anim.estado = "roteiro_em_revisao"
        return roteiro
    raise RoteiroInvalido(erro)
