"""Tema de caderno de laboratório para as Animações (mesmas cores e fontes do site).

Uso numa cena:

    from tema.caderno import *

    class Animacao(CadernoScene):
        def construct(self):
            with self.voiceover(text="...") as tracker:
                self.play(Write(titulo("MRU")), run_time=tracker.duration)
"""

import json
from pathlib import Path

import manimpango
from manim import *  # noqa: F401,F403  (a cena importa tudo daqui)
from manim import (
    DOWN, LEFT, UP, BackgroundRectangle, Line, MathTex, SurroundingRectangle, Tex, Text, VGroup, config,
)
from manim_voiceover import VoiceoverScene

try:  # no diretório de trabalho, voz.py é copiado para tema/
    from tema.voz import PiperService
except ImportError:  # dentro do repositório
    from worker.voz import PiperService

_AQUI = Path(__file__).resolve().parent
_TOKENS = json.loads((_AQUI / "tokens.json").read_text(encoding="utf-8"))

PAPEL = _TOKENS["cores"]["papel"]
QUADRICULADO = _TOKENS["cores"]["quadriculado"]
TINTA = _TOKENS["cores"]["tinta"]
VERMELHO = _TOKENS["cores"]["vermelho"]
MARCA_TEXTO = _TOKENS["cores"]["marca_texto"]
FITA = _TOKENS["cores"]["fita"]
FONTE = _TOKENS["fontes"]["manuscrita"]

LADO_QUADRADINHO = 0.5  # unidades do Manim (o quadro tem ~14,2 × 8)
MARGEM_X = -config.frame_width / 2 + 5 * LADO_QUADRADINHO  # linha de margem vermelha, como no site

for _ttf in sorted((_AQUI.parent / "fontes").glob("*.ttf")):
    manimpango.register_font(str(_ttf))

# Padrões: tudo em tinta azul, fórmulas com o pacote do Manim.
Text.set_default(font=FONTE, color=TINTA)
MathTex.set_default(color=TINTA)
Tex.set_default(color=TINTA)


def quadriculado() -> VGroup:
    w, h = config.frame_width, config.frame_height
    linhas = VGroup()
    x = -w / 2
    while x <= w / 2 + 1e-6:
        linhas.add(Line([x, -h / 2, 0], [x, h / 2, 0], stroke_width=1.2, color=QUADRICULADO))
        x += LADO_QUADRADINHO
    y = -h / 2
    while y <= h / 2 + 1e-6:
        linhas.add(Line([-w / 2, y, 0], [w / 2, y, 0], stroke_width=1.2, color=QUADRICULADO))
        y += LADO_QUADRADINHO
    margem = Line([MARGEM_X, -h / 2, 0], [MARGEM_X, h / 2, 0], stroke_width=2, color=VERMELHO, stroke_opacity=0.6)
    return VGroup(linhas, margem)


def texto(conteudo: str, tamanho: float = 36, **kw) -> Text:
    return Text(conteudo, font_size=tamanho, **kw)


def formula(*partes: str, tamanho: float = 48, **kw) -> MathTex:
    return MathTex(*partes, font_size=tamanho, **kw)


def titulo(conteudo: str) -> VGroup:
    """Título manuscrito no alto, sublinhado em vermelho."""
    t = Text(conteudo, font_size=56, weight="BOLD").to_edge(UP, buff=0.5)
    traco = Line(t.get_corner(DOWN + LEFT), t.get_corner(DOWN + LEFT) + [t.width, 0, 0],
                 color=VERMELHO, stroke_width=4).shift(DOWN * 0.12)
    return VGroup(t, traco)


def destacar(mobj, cor: str = MARCA_TEXTO) -> BackgroundRectangle:
    """Retângulo de marca-texto atrás do objeto. Use: self.play(FadeIn(destacar(x)))."""
    ret = BackgroundRectangle(mobj, color=cor, fill_opacity=0.8, buff=0.08)
    ret.set_z_index(mobj.z_index - 1)
    return ret


def circular(mobj, cor: str = VERMELHO) -> SurroundingRectangle:
    """Contorno vermelho, como uma correção de professor."""
    return SurroundingRectangle(mobj, color=cor, buff=0.15, corner_radius=0.15)


class CadernoScene(VoiceoverScene):
    """Cena com fundo de caderno e a voz Piper em pt-BR já configurada."""

    def setup(self):
        super().setup()
        self.camera.background_color = PAPEL
        self.add(quadriculado().set_z_index(-10))
        self.set_speech_service(PiperService())
