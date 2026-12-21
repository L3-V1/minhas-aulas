"""Chamada ao `claude -p` (assinatura), parse da saída JSON e detecção do limite de uso."""

from __future__ import annotations

import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from worker import config


class ErroClaude(Exception):
    def __init__(self, mensagem: str, session_id: str | None = None):
        super().__init__(mensagem)
        self.session_id = session_id


class LimitePausado(Exception):
    """O limite da assinatura foi atingido: não é falha, é espera."""

    def __init__(self, ate: datetime | None, mensagem: str):
        super().__init__(mensagem)
        self.ate = ate
        self.mensagem = mensagem

    def __str__(self) -> str:
        quando = self.ate.strftime("%d/%m %H:%M") if self.ate else "horário desconhecido"
        return f"pausado até {quando} ({self.mensagem})"


@dataclass
class Resposta:
    texto: str
    session_id: str | None
    turnos: int
    custo_usd: float
    duracao_ms: int
    usage: dict = field(default_factory=dict)


_LIMITE = re.compile(r"usage limit|limit reached|hit your limit|limit will reset|resets? (at )?\d", re.I)
_EPOCH = re.compile(r"\|(\d{10})\b")
_RESETS = re.compile(
    r"resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*\(([^)]+)\))?", re.I
)


def eh_limite(texto: str) -> bool:
    return bool(_LIMITE.search(texto or ""))


def horario_do_limite(texto: str, agora: datetime | None = None) -> datetime | None:
    """Extrai quando o limite acaba: epoch após '|' ou 'resets 3pm (Fuso)'."""
    if m := _EPOCH.search(texto):
        return datetime.fromtimestamp(int(m.group(1))).astimezone()
    if m := _RESETS.search(texto):
        hora, minuto, ampm, fuso = int(m.group(1)), int(m.group(2) or 0), (m.group(3) or "").lower(), m.group(4)
        if ampm == "pm" and hora != 12:
            hora += 12
        elif ampm == "am" and hora == 12:
            hora = 0
        tz = None
        if fuso:
            try:
                tz = ZoneInfo(fuso.strip())
            except (ZoneInfoNotFoundError, ValueError):
                tz = None
        agora = agora or datetime.now().astimezone()
        agora = agora.astimezone(tz) if tz else agora
        ate = agora.replace(hour=hora, minute=minuto, second=0, microsecond=0)
        if ate <= agora:
            ate += timedelta(days=1)
        return ate
    return None


def interpretar(saida: str, agora: datetime | None = None) -> Resposta:
    try:
        dados = json.loads(saida)
    except json.JSONDecodeError:
        if eh_limite(saida):
            raise LimitePausado(horario_do_limite(saida, agora), saida.strip()[:200])
        raise ErroClaude(f"saída do claude não é JSON: {saida.strip()[:500]}")

    texto = dados.get("result") or ""
    if dados.get("is_error"):
        if eh_limite(texto) or dados.get("api_error_status") == 429:
            raise LimitePausado(horario_do_limite(texto, agora), texto[:200])
        raise ErroClaude(f"{dados.get('subtype')}: {texto[:500] or 'erro sem mensagem'}", dados.get("session_id"))
    return Resposta(
        texto=texto,
        session_id=dados.get("session_id"),
        turnos=dados.get("num_turns", 0),
        custo_usd=dados.get("total_cost_usd", 0.0),
        duracao_ms=dados.get("duration_ms", 0),
        usage=dados.get("usage") or {},
    )


def extrair_json(texto: str):
    """Pega o JSON de um bloco ```json``` ou do primeiro '{' ao último '}'."""
    if m := re.search(r"```(?:json)?\s*(\{.*?\})\s*```", texto, re.S):
        return json.loads(m.group(1))
    inicio, fim = texto.find("{"), texto.rfind("}")
    if inicio == -1 or fim <= inicio:
        raise ValueError("nenhum objeto JSON na resposta")
    return json.loads(texto[inicio : fim + 1])


def registrar_consumo(etapa: str, animacao_id: str, r: Resposta) -> None:
    u = r.usage
    linha = {
        "em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "etapa": etapa,
        "id": animacao_id,
        "turnos": r.turnos,
        "tokens_entrada": u.get("input_tokens", 0),
        "tokens_cache_criados": u.get("cache_creation_input_tokens", 0),
        "tokens_cache_lidos": u.get("cache_read_input_tokens", 0),
        "tokens_saida": u.get("output_tokens", 0),
        "custo_equivalente_usd": round(r.custo_usd, 4),
        "duracao_s": round(r.duracao_ms / 1000, 1),
    }
    arq = config.consumo()
    arq.parent.mkdir(parents=True, exist_ok=True)
    with arq.open("a", encoding="utf-8") as f:
        f.write(json.dumps(linha, ensure_ascii=False) + "\n")


def rodar(
    prompt: str,
    cwd: Path,
    *,
    etapa: str,
    animacao_id: str,
    tools: str = "",
    allowed_tools: str | None = None,
    permission_mode: str | None = None,
    max_turns: int | None = None,
    resume: str | None = None,
    timeout: int = config.TIMEOUT_ROTEIRO_S,
    env: dict | None = None,
) -> Resposta:
    """Roda `claude -p`. `tools=""` desliga as ferramentas (bem mais barato para só gerar texto).

    Plugins, MCP e skills do usuário ficam de fora para o contexto ser pequeno e previsível.
    O executável pode ser trocado por MINHAS_AULAS_CLAUDE (ex.: um script que simula o limite).
    """
    cmd = [
        os.environ.get("MINHAS_AULAS_CLAUDE", "claude"), "-p", prompt,
        "--output-format", "json",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--setting-sources", "project",
        "--tools", tools,
    ]
    if allowed_tools:
        cmd += ["--allowedTools", allowed_tools]
    if permission_mode:
        cmd += ["--permission-mode", permission_mode]
    if max_turns:
        cmd += ["--max-turns", str(max_turns)]
    if resume:
        cmd += ["--resume", resume]
    try:
        proc = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as e:
        raise ErroClaude(f"claude -p passou de {timeout}s") from e
    saida = proc.stdout.strip() or proc.stderr.strip()
    try:
        r = interpretar(saida)
    except ErroClaude as e:
        # Mesmo com erro, uma saída JSON tem consumo; registra o que der.
        try:
            dados = json.loads(saida)
            registrar_consumo(etapa + "-erro", animacao_id, Resposta(
                texto="", session_id=dados.get("session_id"), turnos=dados.get("num_turns", 0),
                custo_usd=dados.get("total_cost_usd", 0.0), duracao_ms=dados.get("duration_ms", 0),
                usage=dados.get("usage") or {},
            ))
        except (json.JSONDecodeError, AttributeError):
            pass
        raise e
    registrar_consumo(etapa, animacao_id, r)
    return r
