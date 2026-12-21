import json
import time
from pathlib import Path

import pytest

from worker import claude, config, producao
from worker.animacao import Animacao
from worker.claude import Resposta

ROTEIRO = {"titulo": "MRU", "cenas": [{"fala": "Um carro anda em linha reta.", "visual": "carro"},
                                      {"fala": "A velocidade é constante.", "visual": "seta"}]}
CENA_OK = '''
class Animacao:
    def construct(self):
        with self.voiceover(text="Um carro anda em "
                                 "linha reta.") as t:
            pass
        with self.voiceover(text="A velocidade é constante.") as t:
            pass
'''


def test_falas_identicas_aceitam_quebra_de_linha(tmp_path):
    cena = tmp_path / "cena.py"
    cena.write_text(CENA_OK, encoding="utf-8")
    assert producao.falas_ausentes(cena, ROTEIRO) == []


def test_fala_alterada_e_detectada(tmp_path):
    cena = tmp_path / "cena.py"
    cena.write_text(CENA_OK.replace("constante", "variável"), encoding="utf-8")
    assert producao.falas_ausentes(cena, ROTEIRO) == ["A velocidade é constante."]


def test_preparar_copia_tema_fontes_voz_e_roteiro():
    anim = Animacao(id="mru", roteiro=ROTEIRO)
    d = producao.preparar(anim)
    assert (d / "tema/caderno.py").exists()
    assert (d / "tema/voz.py").exists()
    assert list((d / "fontes").glob("Kalam-*.ttf"))
    assert json.loads((d / "roteiro.json").read_text(encoding="utf-8")) == ROTEIRO


class ClaudeFalso:
    """Simula o Claude: em cada rodada escreve (ou não) a cena e a prévia."""

    def __init__(self, rodadas):
        self.rodadas = list(rodadas)
        self.chamadas = []

    def __call__(self, prompt, *, cwd, resume=None, **kw):
        self.chamadas.append({"prompt": prompt, "resume": resume, **kw})
        acao = self.rodadas.pop(0)
        if isinstance(acao, Exception):
            raise acao
        if acao == "ok":
            (cwd / "cena.py").write_text(CENA_OK, encoding="utf-8")
            previa = cwd / producao.PREVIA
            previa.parent.mkdir(parents=True, exist_ok=True)
            previa.write_bytes(b"mp4")
        return Resposta(texto="OK", session_id="sess-1", turnos=3, custo_usd=0.1, duracao_ms=1, usage={})


@pytest.fixture
def sem_ffprobe(monkeypatch):
    monkeypatch.setattr(producao, "duracao_s", lambda v: 120.0)


def preparar_anim(tmp_path, estado="roteiro_aprovado"):
    caminho = tmp_path / "mru.json"
    anim = Animacao(id="mru", topico="MRU", estado=estado, roteiro=ROTEIRO)
    anim.salvar(caminho)
    return anim, caminho


def renderizar_falso(d):
    final = d / producao.FINAL
    final.parent.mkdir(parents=True, exist_ok=True)
    final.write_bytes(b"mp4 final")
    return final


def test_animar_caminho_feliz(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    enviados = []
    falso = ClaudeFalso(["ok"])
    producao.animar(anim, caminho, chamar=falso, renderizar=renderizar_falso,
                    enviar=lambda a, v: enviados.append(v))

    salvo = Animacao.carregar(caminho)
    assert salvo.estado == "em_revisao"
    assert salvo.sessao_claude == "sess-1"
    assert salvo.video_local.endswith("1080p30/Animacao.mp4")
    assert len(enviados) == 1
    c = falso.chamadas[0]
    assert c["permission_mode"] == "acceptEdits" and c["max_turns"] == 40
    assert "Bash(manim:*)" in c["allowed_tools"]
    assert ".TinyTeX" in c["env"]["PATH"] and c["env"]["UV_PROJECT"] == str(config.WORKER)


def test_animar_segunda_rodada_retoma_sessao_com_o_problema(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    falso = ClaudeFalso(["nada", "ok"])
    producao.animar(anim, caminho, chamar=falso, renderizar=renderizar_falso, enviar=lambda a, v: None)
    assert falso.chamadas[1]["resume"] == "sess-1"
    assert "não foi gerado" in falso.chamadas[1]["prompt"]
    assert Animacao.carregar(caminho).tentativas == 2


def test_animar_falha_depois_de_duas_rodadas(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    with pytest.raises(producao.FalhaProducao):
        producao.animar(anim, caminho, chamar=ClaudeFalso(["nada", "nada"]), renderizar=renderizar_falso,
                        enviar=lambda a, v: None)
    salvo = Animacao.carregar(caminho)
    assert salvo.estado == "falhou" and "não foi gerado" in salvo.motivo_falha


def test_animar_exige_roteiro_aprovado(tmp_path):
    anim, caminho = preparar_anim(tmp_path, estado="roteiro_em_revisao")
    with pytest.raises(producao.FalhaProducao, match="aprove"):
        producao.animar(anim, caminho, chamar=ClaudeFalso([]))


def test_limite_propaga_sem_marcar_falha(tmp_path):
    anim, caminho = preparar_anim(tmp_path)
    falso = ClaudeFalso([claude.LimitePausado(None, "usage limit")])
    with pytest.raises(claude.LimitePausado):
        producao.animar(anim, caminho, chamar=falso, renderizar=renderizar_falso, enviar=lambda a, v: None)
    assert Animacao.carregar(caminho).estado != "falhou"


def test_ajustar_retoma_sessao_e_registra_comentario(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    producao.animar(anim, caminho, chamar=ClaudeFalso(["ok"]), renderizar=renderizar_falso,
                    enviar=lambda a, v: None)
    time.sleep(0.01)
    falso = ClaudeFalso(["ok"])
    producao.ajustar(anim, caminho, "gráfico maior", chamar=falso, renderizar=renderizar_falso,
                     enviar=lambda a, v: None)
    salvo = Animacao.carregar(caminho)
    assert salvo.estado == "em_revisao"
    assert salvo.comentarios[0]["texto"] == "gráfico maior"
    assert salvo.roteiro == ROTEIRO
    assert falso.chamadas[0]["resume"] == "sess-1"
    assert "gráfico maior" in falso.chamadas[0]["prompt"]


def test_ajustar_comeca_sessao_nova_se_a_antiga_expirou(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    producao.animar(anim, caminho, chamar=ClaudeFalso(["ok"]), renderizar=renderizar_falso,
                    enviar=lambda a, v: None)
    falso = ClaudeFalso([claude.ErroClaude("No conversation found with session ID: sess-1"), "ok"])
    producao.ajustar(anim, caminho, "x", chamar=falso, renderizar=renderizar_falso, enviar=lambda a, v: None)
    assert [c["resume"] for c in falso.chamadas] == ["sess-1", None]


def test_ajustar_a_partir_de_ajuste_pedido_usa_o_ultimo_comentario(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    producao.animar(anim, caminho, chamar=ClaudeFalso(["ok"]), renderizar=renderizar_falso,
                    enviar=lambda a, v: None)
    anim.comentarios.append({"texto": "antigo", "em": "x"})
    anim.comentarios.append({"texto": "seta mais grossa", "em": "y"})
    anim.estado = "ajuste_pedido"
    falso = ClaudeFalso(["ok"])
    producao.ajustar(anim, caminho, chamar=falso, renderizar=renderizar_falso, enviar=lambda a, v: None)
    salvo = Animacao.carregar(caminho)
    assert salvo.estado == "em_revisao"
    assert len(salvo.comentarios) == 2
    assert "seta mais grossa" in falso.chamadas[0]["prompt"]


def test_ajustar_sem_comentario_falha(tmp_path, sem_ffprobe):
    anim, caminho = preparar_anim(tmp_path)
    producao.animar(anim, caminho, chamar=ClaudeFalso(["ok"]), renderizar=renderizar_falso,
                    enviar=lambda a, v: None)
    anim.estado = "ajuste_pedido"
    with pytest.raises(producao.FalhaProducao, match="comentário"):
        producao.ajustar(anim, caminho, chamar=ClaudeFalso([]))
