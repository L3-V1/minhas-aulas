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
