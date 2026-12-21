"""Voz local (Piper) para o manim-voiceover.

Arquivo autocontido: é copiado para o diretório de trabalho de cada Animação (tema/voz.py).
O cache do SpeechService usa o hash do texto + configuração; fica em <dados>/voz-cache/.
"""

from __future__ import annotations

import os
import subprocess
import tempfile
import wave
from pathlib import Path

from manim_voiceover.helper import remove_bookmarks
from manim_voiceover.services.base import SpeechService, initialize_speech_service

DADOS = Path(os.environ.get("MINHAS_AULAS_DADOS", Path.home() / ".local/share/minhas-aulas"))
VOZ_PADRAO = "pt_BR-faber-medium"

_vozes: dict = {}


def _carregar(modelo: Path):
    from piper_tts import PiperVoice

    if modelo not in _vozes:
        _vozes[modelo] = PiperVoice.load(modelo)
    return _vozes[modelo]


def sintetizar_wav(texto: str, destino: Path, modelo: Path, velocidade: float = 1.0) -> None:
    from piper_tts import SynthesisConfig

    voz = _carregar(modelo)
    with wave.open(str(destino), "wb") as wav:
        voz.synthesize_wav(texto, wav, syn_config=SynthesisConfig(length_scale=1 / velocidade))


class PiperService(SpeechService):
    def __init__(self, voz: str = VOZ_PADRAO, velocidade: float = 1.0, **kwargs):
        kwargs.setdefault("cache_dir", str(DADOS / "voz-cache"))
        Path(kwargs["cache_dir"]).mkdir(parents=True, exist_ok=True)
        initialize_speech_service(self, kwargs)
        self.voz = voz
        self.velocidade = velocidade
        self.modelo = DADOS / "vozes" / f"{voz}.onnx"
        if not self.modelo.exists():
            raise FileNotFoundError(f"voz do Piper não encontrada: {self.modelo} (veja worker/README.md)")

    def generate_from_text(self, text, cache_dir=None, path=None, **kwargs):
        cache_dir = Path(cache_dir or self.cache_dir)
        texto = remove_bookmarks(text)
        dados_entrada = {"input_text": texto, "service": "piper", "voz": self.voz, "velocidade": self.velocidade}
        if (em_cache := self.get_cached_result(dados_entrada, cache_dir)) is not None:
            return em_cache

        audio = str(path) if path else self.get_audio_basename(dados_entrada) + ".mp3"
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "fala.wav"
            sintetizar_wav(texto, wav, self.modelo, self.velocidade)
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-b:a", "128k", str(cache_dir / audio)],
                check=True,
            )
        return {"input_text": text, "input_data": dados_entrada, "original_audio": audio}
