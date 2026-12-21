"""Teste de fumaça do tema: uv run manim -ql tema/teste_fumaca.py Fumaca"""

from tema.caderno import *


class Fumaca(CadernoScene):
    def construct(self):
        ola = texto("Olá", tamanho=72)
        eq = formula(r"s = s_0 + v t").next_to(ola, DOWN, buff=0.8)
        with self.voiceover(text="Olá! Este é o caderno das animações.") as tracker:
            self.play(Write(titulo("Teste de fumaça")), FadeIn(ola), run_time=tracker.duration / 2)
            self.play(FadeIn(destacar(eq)), Write(eq), run_time=tracker.duration / 2)
