"""Git do clone dedicado do worker: sincronizar, commitar e enviar sem perder edições humanas."""

from __future__ import annotations

import logging
import subprocess
from pathlib import Path
from typing import Callable

from worker import config

log = logging.getLogger(__name__)


class ErroGit(Exception):
    pass


def _git(repo: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess:
    proc = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    if check and proc.returncode != 0:
        raise ErroGit(f"git {' '.join(args)}: {(proc.stderr or proc.stdout).strip()[:500]}")
    return proc


def _identidade() -> list[str]:
    return ["-c", f"user.name={config.AUTOR_NOME}", "-c", f"user.email={config.AUTOR_EMAIL}"]


def sincronizar(repo: Path) -> None:
    """O clone é só do worker: a versão do remoto vence qualquer coisa local."""
    _git(repo, "fetch", "--quiet", "origin")
    _git(repo, "reset", "--quiet", "--hard", f"origin/{config.RAMO}")


def ultimo_commit(repo: Path, arq: Path) -> int | None:
    """Epoch do último commit que tocou o arquivo (None se nunca foi commitado)."""
    saida = _git(repo, "log", "-1", "--format=%ct", "--", str(arq)).stdout.strip()
    return int(saida) if saida else None


def em_head(repo: Path, arq: Path) -> str | None:
    """Conteúdo do arquivo no HEAD, ou None se ele não está lá."""
    rel = Path(arq).resolve().relative_to(Path(repo).resolve()).as_posix()
    proc = _git(repo, "show", f"HEAD:{rel}", check=False)
    return proc.stdout if proc.returncode == 0 else None


def commitar(repo: Path, arquivos: list[Path], mensagem: str) -> bool:
    """Commit com autor `worker`; devolve False se não havia nada a commitar."""
    _git(repo, "add", "--", *map(str, arquivos))
    if _git(repo, "diff", "--cached", "--quiet", check=False).returncode == 0:
        return False
    _git(repo, *_identidade(), "commit", "--quiet", "-m", mensagem)
    return True


def enviar(repo: Path, refazer: Callable[[], None]) -> None:
    """Push; se rejeitado, rebase; se o rebase conflitar, recomeça da versão remota e chama
    `refazer()`, que reaplica as mudanças do worker e commita de novo."""
    for tentativa in range(1, config.TENTATIVAS_PUSH + 1):
        push = _git(repo, "push", "--quiet", "origin", f"HEAD:{config.RAMO}", check=False)
        if push.returncode == 0:
            return
        log.info("push recusado (tentativa %d): %s", tentativa, push.stderr.strip()[:200])
        if _git(repo, *_identidade(), "pull", "--quiet", "--rebase", "origin", config.RAMO, check=False).returncode == 0:
            continue
        _git(repo, "rebase", "--abort", check=False)
        sincronizar(repo)
        log.info("conflito com edição remota: reaplicando as mudanças do worker")
        refazer()
    raise ErroGit(f"push recusado {config.TENTATIVAS_PUSH} vezes")
