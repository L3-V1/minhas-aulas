"""Leitura e gravação de um Tópico (conteudo/trilhas/<trilha>/<modulo>/<topico>.md).

O frontmatter não é reescrito pelo YAML: só a linha `apostila:` é trocada, para não mexer
em aspas, comentários e ordem dos campos que o Professor (ou o painel) escreveu.
"""

from __future__ import annotations

import os
import re
from pathlib import Path

import yaml

_SEPARADOR = re.compile(r"\A---\n(.*?\n)---\n", re.S)
_LINHA_APOSTILA = re.compile(r"^apostila:.*$", re.M)


def _frontmatter(arq: Path) -> dict:
    if not arq.exists():
        return {}
    m = _SEPARADOR.match(arq.read_text(encoding="utf-8"))
    return (yaml.safe_load(m.group(1)) or {}) if m else {}


class Topico:
    def __init__(self, caminho: Path, raiz: Path, frontmatter: str, corpo: str):
        self.caminho = Path(caminho)
        self.raiz = Path(raiz)
        self._frontmatter = frontmatter
        self.dados: dict = yaml.safe_load(frontmatter) or {}
        self.corpo = corpo
        self.apostila: str | None = self.dados.get("apostila")

    @classmethod
    def carregar(cls, caminho: Path, raiz: Path) -> "Topico":
        texto = Path(caminho).read_text(encoding="utf-8")
        m = _SEPARADOR.match(texto)
        if not m:
            raise ValueError(f"{caminho}: sem frontmatter entre '---'")
        return cls(caminho, raiz, m.group(1), texto[m.end():])

    @property
    def id(self) -> str:
        return self.caminho.relative_to(self.raiz).with_suffix("").as_posix()

    @property
    def titulo(self) -> str:
        return self.dados.get("titulo", "")

    @property
    def modulo(self) -> str:
        return _frontmatter(self.caminho.parent / "modulo.md").get("titulo", "")

    @property
    def trilha(self) -> str:
        return _frontmatter(self.caminho.parent.parent / "trilha.md").get("titulo", "")

    def salvar(self) -> None:
        """Escrita atômica (tmp + rename), como Animacao.salvar."""
        fm = self._frontmatter
        if self.apostila != self.dados.get("apostila"):
            if not _LINHA_APOSTILA.search(fm):
                raise ValueError(f"{self.caminho}: frontmatter sem a linha 'apostila:'")
            fm = _LINHA_APOSTILA.sub(f"apostila: {self.apostila}", fm, count=1)
        tmp = self.caminho.with_suffix(self.caminho.suffix + ".tmp")
        corpo = self.corpo.lstrip("\n")
        tmp.write_text(f"---\n{fm}---\n\n{corpo}" if corpo else f"---\n{fm}---\n", encoding="utf-8")
        os.replace(tmp, self.caminho)
        self._frontmatter = fm
        self.dados = yaml.safe_load(fm) or {}
