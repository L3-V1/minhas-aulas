import json

from worker import __main__ as cli
from worker import claude


def test_limite_imprime_pausado_e_sai_com_75(tmp_path, monkeypatch, fixture_texto, capsys):
    arq = tmp_path / "mru.json"
    arq.write_text(json.dumps({"id": "mru", "topico": "MRU", "estado": "pedida"}), encoding="utf-8")

    class Proc:
        returncode = 1
        stdout = fixture_texto("claude_limite_epoch.json")
        stderr = ""

    monkeypatch.setattr(claude.subprocess, "run", lambda cmd, **kw: Proc())
    codigo = cli.main(["roteiro", str(arq)])

    assert codigo == 75
    assert "pausado até" in capsys.readouterr().out
    assert json.loads(arq.read_text())["estado"] == "pedida"


def test_roteiro_grava_estado(tmp_path, monkeypatch, capsys):
    arq = tmp_path / "mru.json"
    arq.write_text(json.dumps({"id": "mru", "topico": "MRU", "estado": "pedida"}), encoding="utf-8")
    fala = " ".join(["palavra"] * 200)
    resposta = {"type": "result", "is_error": False, "num_turns": 1, "session_id": "s", "total_cost_usd": 0.01,
                "duration_ms": 5, "usage": {},
                "result": json.dumps({"titulo": "MRU", "cenas": [{"fala": fala, "visual": "v"}]})}

    class Proc:
        returncode = 0
        stdout = json.dumps(resposta)
        stderr = ""

    monkeypatch.setattr(claude.subprocess, "run", lambda cmd, **kw: Proc())
    assert cli.main(["roteiro", str(arq)]) == 0
    assert json.loads(arq.read_text())["estado"] == "roteiro_em_revisao"


def test_publicar_aceita_aprovada(tmp_path, monkeypatch, capsys):
    from worker import drive

    arq = tmp_path / "mru.json"
    arq.write_text(json.dumps({"id": "mru", "estado": "aprovada", "drive_id": "d"}), encoding="utf-8")
    monkeypatch.setattr(drive, "publicar", lambda anim: setattr(anim, "estado", "publicada"))
    assert cli.main(["publicar", str(arq)]) == 0
    assert json.loads(arq.read_text())["estado"] == "publicada"
