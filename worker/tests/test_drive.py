import pytest
import json

from worker import config, drive
from worker.animacao import Animacao


class Exec:
    def __init__(self, valor):
        self.valor = valor

    def execute(self):
        return self.valor


class Files:
    def __init__(self, svc):
        self.svc = svc

    def get(self, fileId, fields):
        if fileId not in self.svc.arquivos:
            raise RuntimeError("404")
        return Exec(self.svc.arquivos[fileId])

    def create(self, body, fields, media_body=None):
        novo = f"id{len(self.svc.arquivos)}"
        self.svc.arquivos[novo] = {"id": novo, "trashed": False, "parents": body.get("parents", []),
                                   "name": body["name"], "webViewLink": f"https://drive/{novo}"}
        self.svc.log.append(("create", body["name"]))
        return Exec(self.svc.arquivos[novo])

    def update(self, fileId, fields, media_body=None, addParents=None, removeParents=None):
        f = self.svc.arquivos[fileId]
        if addParents:
            f["parents"] = [addParents]
        self.svc.log.append(("update", fileId))
        return Exec(f)


class Perms:
    def __init__(self, svc):
        self.svc = svc

    def create(self, fileId, body, **kw):
        self.svc.log.append(("perm", fileId, body["type"]))
        return Exec({})


class DriveFalso:
    def __init__(self):
        self.arquivos, self.log = {}, []

    def files(self):
        return Files(self)

    def permissions(self):
        return Perms(self)


def test_pastas_sao_criadas_uma_vez_e_guardadas():
    svc = DriveFalso()
    ids = drive.garantir_pastas(svc)
    assert set(ids) == {"raiz", "rascunhos", "publicadas"}
    assert json.loads(config.drive_pastas().read_text()) == ids
    drive.garantir_pastas(svc)
    assert [x for x in svc.log if x[0] == "create"].__len__() == 3


def test_envio_cria_depois_atualiza_e_publicar_move(tmp_path, monkeypatch):
    monkeypatch.setattr("googleapiclient.http.MediaFileUpload", lambda *a, **k: object())
    video = tmp_path / "v.mp4"
    video.write_bytes(b"x")
    svc = DriveFalso()
    anim = Animacao(id="mru", roteiro={"titulo": "MRU"})

    drive.enviar_video(anim, video, svc=svc)
    primeiro = anim.drive_id
    pastas = json.loads(config.drive_pastas().read_text())
    assert svc.arquivos[primeiro]["parents"] == [pastas["rascunhos"]]

    drive.enviar_video(anim, video, svc=svc)
    assert anim.drive_id == primeiro and svc.log[-1] == ("update", primeiro)

    anim.estado = "aprovada"
    drive.publicar(anim, svc=svc)
    assert svc.arquivos[primeiro]["parents"] == [pastas["publicadas"]]
    assert ("perm", primeiro, "anyone") in svc.log
    assert anim.estado == "publicada"


def test_publicar_recusa_animacao_nao_aprovada():
    anim = Animacao(id="mru", estado="roteiro_em_revisao", drive_id="d")
    with pytest.raises(SystemExit, match="aprovada"):
        drive.publicar(anim, svc=DriveFalso())
