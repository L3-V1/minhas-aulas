import json
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from worker import claude

SP = ZoneInfo("America/Sao_Paulo")


def test_interpreta_resposta_ok(fixture_texto):
    r = claude.interpretar(fixture_texto("claude_ok.json"))
    assert r.texto == "ok"
    assert r.session_id.startswith("7f23")
    assert r.turnos == 1
    assert r.custo_usd == pytest.approx(0.0224)


def test_limite_com_epoch(fixture_texto):
    with pytest.raises(claude.LimitePausado) as e:
        claude.interpretar(fixture_texto("claude_limite_epoch.json"))
    assert e.value.ate == datetime.fromtimestamp(1767225600).astimezone()


def test_limite_com_horario_resets(fixture_texto):
    agora = datetime(2026, 12, 21, 10, 0, tzinfo=SP)
    with pytest.raises(claude.LimitePausado) as e:
        claude.interpretar(fixture_texto("claude_limite_resets.json"), agora=agora)
    assert e.value.ate == datetime(2026, 12, 21, 15, 0, tzinfo=SP)


def test_horario_resets_que_ja_passou_vai_para_amanha():
    agora = datetime(2026, 12, 21, 16, 0, tzinfo=SP)
    ate = claude.horario_do_limite("5-hour limit reached ∙ resets 3:30pm (America/Sao_Paulo)", agora)
    assert ate == datetime(2026, 12, 22, 15, 30, tzinfo=SP)


def test_limite_em_saida_que_nao_e_json():
    with pytest.raises(claude.LimitePausado):
        claude.interpretar("Claude usage limit reached. Your limit will reset at 2am.")


def test_outro_erro_vira_erro_claude(fixture_texto):
    with pytest.raises(claude.ErroClaude, match="max turns"):
        claude.interpretar(fixture_texto("claude_erro.json"))


def test_extrai_json_de_bloco_markdown():
    texto = 'Aqui está:\n```json\n{"titulo": "x", "cenas": []}\n```\nAbraço'
    assert claude.extrair_json(texto) == {"titulo": "x", "cenas": []}


def test_extrai_json_solto():
    assert claude.extrair_json('Segue {"a": {"b": 1}} fim') == {"a": {"b": 1}}


def test_rodar_monta_comando_e_registra_consumo(monkeypatch, fixture_texto, tmp_path, dados_temporarios):
    chamadas = {}

    class Proc:
        returncode = 0
        stdout = fixture_texto("claude_ok.json")
        stderr = ""

    def falso_run(cmd, **kw):
        chamadas["cmd"] = cmd
        chamadas["cwd"] = kw["cwd"]
        return Proc()

    monkeypatch.setattr(claude.subprocess, "run", falso_run)
    r = claude.rodar("oi", cwd=tmp_path, etapa="roteiro", animacao_id="mru")

    cmd = chamadas["cmd"]
    assert cmd[:3] == ["claude", "-p", "oi"]
    assert cmd[cmd.index("--tools") + 1] == ""
    assert "--strict-mcp-config" in cmd
    assert r.texto == "ok"
    linha = json.loads((dados_temporarios / "consumo.jsonl").read_text().strip())
    assert linha["etapa"] == "roteiro" and linha["id"] == "mru" and linha["turnos"] == 1


def test_rodar_agentico_passa_ferramentas_e_resume(monkeypatch, fixture_texto, tmp_path):
    chamadas = {}

    class Proc:
        returncode = 0
        stdout = fixture_texto("claude_ok.json")
        stderr = ""

    monkeypatch.setattr(claude.subprocess, "run", lambda cmd, **kw: chamadas.setdefault("cmd", cmd) and Proc())
    claude.rodar(
        "faça", cwd=tmp_path, etapa="animar", animacao_id="mru",
        tools="Read,Write,Edit,Bash", allowed_tools="Read,Write", permission_mode="acceptEdits",
        max_turns=40, resume="sess",
    )
    cmd = chamadas["cmd"]
    assert cmd[cmd.index("--allowedTools") + 1] == "Read,Write"
    assert cmd[cmd.index("--resume") + 1] == "sess"
    assert cmd[cmd.index("--max-turns") + 1] == "40"


def test_executavel_vem_de_minhas_aulas_claude(monkeypatch, fixture_texto, tmp_path):
    chamadas = {}

    class Proc:
        returncode = 0
        stdout = fixture_texto("claude_ok.json")
        stderr = ""

    monkeypatch.setenv("MINHAS_AULAS_CLAUDE", "/tmp/claude-falso")
    monkeypatch.setattr(claude.subprocess, "run", lambda cmd, **kw: chamadas.setdefault("cmd", cmd) and Proc())
    claude.rodar("oi", cwd=tmp_path, etapa="roteiro", animacao_id="mru")
    assert chamadas["cmd"][0] == "/tmp/claude-falso"
