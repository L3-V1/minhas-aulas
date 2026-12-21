"""Leitura e gravação de conteudo/animacoes/<id>.json."""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field, fields
from datetime import datetime
from pathlib import Path
from typing import Any


# Estados em que o worker tem algo a fazer (`pausada` só depois de `pausada_ate`).
ACIONAVEIS = ("pedida", "roteiro_aprovado", "ajuste_pedido", "aprovada", "pausada")


def agora_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


@dataclass
class Animacao:
    id: str
    topico: str = ""
    objetivo: str = ""
    publico: str = ""
    duracao_alvo: str = ""
    estado: str = "pedida"
    roteiro: dict | None = None
    comentarios: list[dict] = field(default_factory=list)
    drive_id: str | None = None
    drive_link: str | None = None
    video_local: str | None = None
    sessao_claude: str | None = None
    tentativas: int = 0
    motivo_falha: str | None = None
    estado_anterior: str | None = None
    pausada_ate: str | None = None
    atualizado_em: str | None = None
    extras: dict[str, Any] = field(default_factory=dict, repr=False)

    @classmethod
    def carregar(cls, caminho: Path) -> "Animacao":
        return cls.de_dict(json.loads(Path(caminho).read_text(encoding="utf-8")))

    @classmethod
    def de_dict(cls, dados: dict) -> "Animacao":
        conhecidos = {f.name for f in fields(cls)} - {"extras"}
        return cls(
            **{k: v for k, v in dados.items() if k in conhecidos},
            extras={k: v for k, v in dados.items() if k not in conhecidos},
        )

    def para_dict(self) -> dict:
        dados = asdict(self)
        extras = dados.pop("extras")
        return {**dados, **extras}

    def salvar(self, caminho: Path) -> None:
        """Escrita atômica (tmp + rename), indentação 2, UTF-8."""
        caminho = Path(caminho)
        self.atualizado_em = agora_iso()
        tmp = caminho.with_suffix(caminho.suffix + ".tmp")
        tmp.write_text(json.dumps(self.para_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp, caminho)
