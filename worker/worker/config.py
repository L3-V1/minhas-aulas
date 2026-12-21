"""Caminhos e limites do worker. Saídas pesadas ficam fora do repositório."""

import os
from pathlib import Path

WORKER = Path(__file__).resolve().parents[1]
REPO = WORKER.parent
TEMA = WORKER / "tema"
FONTES = WORKER / "fontes"
PROMPTS = WORKER / "prompts"

DADOS = Path(os.environ.get("MINHAS_AULAS_DADOS", Path.home() / ".local/share/minhas-aulas"))
CLIENT_SECRET = Path(
    os.environ.get("MINHAS_AULAS_CLIENT_SECRET", Path.home() / ".config/minhas-aulas/client_secret.json")
)

# Os caminhos abaixo dependem de DADOS, que os testes trocam: use as funções.
def trabalho(animacao_id: str) -> Path:
    return DADOS / "trabalho" / animacao_id


def voz_cache() -> Path:
    return DADOS / "voz-cache"


def vozes() -> Path:
    return DADOS / "vozes"


def consumo() -> Path:
    return DADOS / "consumo.jsonl"


def drive_token() -> Path:
    return DADOS / "drive-token.json"


def drive_pastas() -> Path:
    return DADOS / "drive.json"


def repo_fila() -> Path:
    """Clone dedicado do worker (o checkout de desenvolvimento não é tocado)."""
    return Path(os.environ.get("MINHAS_AULAS_REPO", DADOS / "repo"))


def trava() -> Path:
    return DADOS / "worker.lock"


def pausa() -> Path:
    return DADOS / "pausa.json"


VOZ_PADRAO = "pt_BR-faber-medium"
PALAVRAS_POR_MINUTO = 150

# Duração da Animação, em segundos, com tolerância de 10%.
DURACAO_MIN_S = 60 * 0.9
DURACAO_MAX_S = 180 * 1.1

# Etapa Animação
MAX_TURNOS_ANIMACAO = 40
TIMEOUT_ANIMACAO_S = 25 * 60
RODADAS_ANIMACAO = 2
TIMEOUT_ROTEIRO_S = 5 * 60
TIMEOUT_RENDER_S = 30 * 60

FERRAMENTAS_ANIMACAO = "Read,Write,Edit,Bash,Glob,Grep"
PERMITIDAS_ANIMACAO = "Read,Write,Edit,Glob,Grep,Bash(manim:*),Bash(uv run manim:*),Bash(ls:*),Bash(ffprobe:*),Bash(ffmpeg:*)"

CODIGO_PAUSADO = 75  # EX_TEMPFAIL

# Fila
RAMO = "main"
AUTOR_NOME = "worker"
AUTOR_EMAIL = "worker@minhas-aulas.invalid"
PAUSA_SEM_HORARIO_S = 60 * 60
TENTATIVAS_PUSH = 3
