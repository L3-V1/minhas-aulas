import pytest

from worker import apostila
from worker.claude import Resposta
from worker.topico import Topico

BOA = "## O que é\n\nTexto com $v$.\n\n$$\nv = \\frac{\\Delta s}{\\Delta t}\n$$\n"


def resp(texto):
    return Resposta(texto=texto, session_id="s", turnos=1, custo_usd=0, duracao_ms=0, usage={})


def test_validacao():
    assert apostila.validar(BOA) == BOA
    assert apostila.validar("```markdown\n" + BOA + "```") == BOA
    for ruim, msg in (("", "vazia"), ("Texto solto", "##"), ("## T\n\n$$\nv\n", "\\$\\$")):
        with pytest.raises(apostila.ApostilaInvalida, match=msg):
            apostila.validar(ruim)


def test_prompt_tem_titulo_hierarquia_orientacao_e_exemplo(tmp_path, criar_topico):
    t = Topico.carregar(criar_topico(tmp_path), raiz=tmp_path / "trilhas")
    p = apostila.montar_prompt(t)
    for trecho in ("Velocidade média", "Quanto se anda", "Cinemática", "1ª série", "ônibus escolar",
                   "## O que é o MRU"):
        assert trecho in p
    assert "{{" not in p


def test_gerar_tenta_de_novo_e_grava_rascunho(tmp_path, criar_topico):
    arq = criar_topico(tmp_path)
    t = Topico.carregar(arq, raiz=tmp_path / "trilhas")
    prompts, chamadas = [], iter([resp("sem título"), resp(BOA)])

    def chamar(prompt, **kw):
        prompts.append((prompt, kw))
        return next(chamadas)

    apostila.gerar(t, chamar=chamar)
    assert len(prompts) == 2 and "inválid" in prompts[1][0]
    assert prompts[0][1]["etapa"] == "apostila" and prompts[0][1]["animacao_id"] == t.id
    assert prompts[0][1].get("tools", "") == ""
    salvo = Topico.carregar(arq, raiz=tmp_path / "trilhas")
    assert salvo.apostila == "rascunho" and salvo.corpo.strip() == BOA.strip()


def test_gerar_desiste_depois_de_duas(tmp_path, criar_topico):
    t = Topico.carregar(criar_topico(tmp_path), raiz=tmp_path / "trilhas")
    with pytest.raises(apostila.ApostilaInvalida):
        apostila.gerar(t, chamar=lambda prompt, **kw: resp(""))
