import pytest

from worker import roteiro
from worker.animacao import Animacao
from worker.claude import Resposta

FALA_60S = " ".join(["palavra"] * 160)


def resp(texto):
    return Resposta(texto=texto, session_id="s", turnos=1, custo_usd=0, duracao_ms=0, usage={})


def roteiro_json(fala=FALA_60S):
    return '{"titulo": "MRU", "cenas": [{"fala": "%s", "visual": "um carro"}]}' % fala


def test_valida_roteiro_ok():
    r = roteiro.validar(roteiro.claude_extrair(roteiro_json()))
    assert r.titulo == "MRU"
    assert 60 <= r.duracao_estimada_s() <= 70


def test_roteiro_curto_demais_e_invalido():
    with pytest.raises(roteiro.RoteiroInvalido, match="duração"):
        roteiro.validar(roteiro.claude_extrair(roteiro_json("curto demais")))


def test_preenche_placeholders():
    anim = Animacao(id="mru", topico="MRU", objetivo="entender", publico="1ª série", duracao_alvo="2 min")
    texto = roteiro.montar_prompt("T={{topico}} O={{objetivo}} P={{publico}} D={{duracao_alvo}}", anim)
    assert texto == "T=MRU O=entender P=1ª série D=2 min"


def test_gerar_tenta_de_novo_com_o_erro():
    prompts = []
    respostas = iter([resp("sem json nenhum"), resp(roteiro_json())])

    def chamar(prompt, **kw):
        prompts.append(prompt)
        return next(respostas)

    anim = Animacao(id="mru", topico="MRU", estado="pedida")
    roteiro.gerar(anim, chamar=chamar)
    assert anim.estado == "roteiro_em_revisao"
    assert anim.roteiro["titulo"] == "MRU"
    assert len(prompts) == 2 and "inválid" in prompts[1]


def test_gerar_desiste_depois_de_duas_tentativas():
    anim = Animacao(id="mru", topico="MRU", estado="pedida")
    with pytest.raises(roteiro.RoteiroInvalido):
        roteiro.gerar(anim, chamar=lambda prompt, **kw: resp("nada"))
