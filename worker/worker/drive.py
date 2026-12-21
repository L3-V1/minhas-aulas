"""Google Drive: OAuth de app desktop, pastas, upload, publicação e compartilhamento.

Escopo drive.file: o app só enxerga o que ele mesmo criou.
"""

from __future__ import annotations

import json
from pathlib import Path

from worker import config
from worker.animacao import Animacao

ESCOPOS = ["https://www.googleapis.com/auth/drive.file"]
PASTA = "application/vnd.google-apps.folder"
RAIZ, RASCUNHOS, PUBLICADAS = "Minhas Aulas", "Rascunhos", "Publicadas"


def credenciais():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow

    token = config.drive_token()
    cred = Credentials.from_authorized_user_file(str(token), ESCOPOS) if token.exists() else None
    if cred and cred.valid:
        return cred
    if cred and cred.expired and cred.refresh_token:
        try:
            cred.refresh(Request())
        except Exception:  # refresh token expirado (modo teste: 7 dias) ou revogado
            cred = None
    if not cred or not cred.valid:
        if not config.CLIENT_SECRET.exists():
            raise SystemExit(
                f"Falta {config.CLIENT_SECRET}. Siga o passo a passo do Drive no worker/README.md."
            )
        fluxo = InstalledAppFlow.from_client_secrets_file(str(config.CLIENT_SECRET), ESCOPOS)
        cred = fluxo.run_local_server(port=0)
    token.parent.mkdir(parents=True, exist_ok=True)
    token.write_text(cred.to_json(), encoding="utf-8")
    token.chmod(0o600)
    return cred


def servico():
    from googleapiclient.discovery import build

    return build("drive", "v3", credentials=credenciais(), cache_discovery=False)


def _existe(svc, pasta_id: str) -> bool:
    try:
        f = svc.files().get(fileId=pasta_id, fields="id,trashed").execute()
    except Exception:
        return False
    return not f.get("trashed")


def _criar_pasta(svc, nome: str, pai: str | None = None) -> str:
    corpo = {"name": nome, "mimeType": PASTA}
    if pai:
        corpo["parents"] = [pai]
    return svc.files().create(body=corpo, fields="id").execute()["id"]


def garantir_pastas(svc) -> dict:
    """IDs de 'Minhas Aulas', 'Rascunhos' e 'Publicadas', criando o que faltar; guardados em drive.json."""
    arq = config.drive_pastas()
    ids = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {}
    mudou = False
    if not ids.get("raiz") or not _existe(svc, ids["raiz"]):
        ids = {"raiz": _criar_pasta(svc, RAIZ)}
        mudou = True
    for chave, nome in (("rascunhos", RASCUNHOS), ("publicadas", PUBLICADAS)):
        if not ids.get(chave) or not _existe(svc, ids[chave]):
            ids[chave] = _criar_pasta(svc, nome, ids["raiz"])
            mudou = True
    if mudou:
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(json.dumps(ids, indent=2), encoding="utf-8")
    return ids


def enviar_video(anim: Animacao, video: Path, svc=None) -> None:
    """Primeiro envio cria o arquivo em Rascunhos; os seguintes viram nova revisão (mesmo link)."""
    from googleapiclient.http import MediaFileUpload

    svc = svc or servico()
    midia = MediaFileUpload(str(video), mimetype="video/mp4", resumable=True)
    titulo = (anim.roteiro or {}).get("titulo") or anim.topico or anim.id
    if anim.drive_id and _existe(svc, anim.drive_id):
        f = svc.files().update(fileId=anim.drive_id, media_body=midia, fields="id,webViewLink").execute()
    else:
        pastas = garantir_pastas(svc)
        corpo = {"name": f"{titulo}.mp4", "parents": [pastas["rascunhos"]]}
        f = svc.files().create(body=corpo, media_body=midia, fields="id,webViewLink").execute()
    anim.drive_id, anim.drive_link = f["id"], f["webViewLink"]


def publicar(anim: Animacao, svc=None) -> None:
    """Move para Publicadas e libera para qualquer pessoa com o link."""
    if anim.estado not in ("em_revisao", "aprovada", "produzindo"):
        raise SystemExit(f"estado '{anim.estado}': só dá para publicar uma Animação em revisão ou aprovada")
    if not anim.drive_id:
        raise SystemExit("a Animação ainda não foi enviada ao Drive")
    svc = svc or servico()
    pastas = garantir_pastas(svc)
    atual = svc.files().get(fileId=anim.drive_id, fields="parents").execute().get("parents", [])
    svc.files().update(
        fileId=anim.drive_id, addParents=pastas["publicadas"], removeParents=",".join(atual), fields="id"
    ).execute()
    svc.permissions().create(fileId=anim.drive_id, body={"type": "anyone", "role": "reader"}).execute()
    anim.estado = "publicada"


def compartilhar_rascunhos(email: str, svc=None) -> None:
    svc = svc or servico()
    pastas = garantir_pastas(svc)
    svc.permissions().create(
        fileId=pastas["rascunhos"], body={"type": "user", "role": "reader", "emailAddress": email},
        sendNotificationEmail=True,
    ).execute()
