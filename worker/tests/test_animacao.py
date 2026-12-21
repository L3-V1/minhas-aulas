import json

from worker.animacao import Animacao


def test_carrega_e_salva_preservando_campos(tmp_path):
    arq = tmp_path / "mru.json"
    arq.write_text(json.dumps({"id": "mru", "topico": "MRU", "estado": "pedida", "campo_futuro": 1}), encoding="utf-8")

    anim = Animacao.carregar(arq)
    assert anim.id == "mru"
    assert anim.comentarios == []
    anim.estado = "roteiro_em_revisao"
    anim.salvar(arq)

    dados = json.loads(arq.read_text(encoding="utf-8"))
    assert dados["estado"] == "roteiro_em_revisao"
    assert dados["campo_futuro"] == 1
    assert dados["atualizado_em"]
    assert not list(tmp_path.glob("*.tmp"))


def test_json_legivel_em_utf8(tmp_path):
    arq = tmp_path / "a.json"
    Animacao(id="a", topico="Movimento Retilíneo").salvar(arq)
    texto = arq.read_text(encoding="utf-8")
    assert "Retilíneo" in texto
    assert '\n  "topico"' in texto


def test_campos_da_fila_e_acionaveis(tmp_path):
    from worker.animacao import ACIONAVEIS, Animacao

    anim = Animacao(id="x", estado="pausada", estado_anterior="pedida", pausada_ate="2026-12-21T15:00:00-03:00")
    anim.salvar(tmp_path / "x.json")
    salvo = Animacao.carregar(tmp_path / "x.json")
    assert salvo.estado_anterior == "pedida" and salvo.pausada_ate.startswith("2026-12-21")
    assert salvo.extras == {}
    assert {"pedida", "roteiro_aprovado", "ajuste_pedido", "aprovada", "pausada"} == set(ACIONAVEIS)
