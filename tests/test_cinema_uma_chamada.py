"""Animação v3 (spec 47f §9): código das cenas por IA forte (rt-planejar) -> IA da casa sem 'pensar' -> gerador determinístico.
Uma chamada por modelo, sem continuação nem correção."""
from types import SimpleNamespace

from app import cinema

TEMPOS = [(0.0, 4.0), (4.0, 8.0)]
CFG = SimpleNamespace(llm_modelo="rt-geral", llm_base="http://x", llm_key="k")
BOM = "SHOTS.push({start:0,end:4,draw(){}});\nSHOTS.push({start:4,end:8,draw(){}});"
CORTADO = "SHOTS.push({start:0,end:4,draw(){"


def _prepara(monkeypatch, respostas: dict, valido=True):
    chamadas = []

    def falso_chat(modelo, prompt, cfg, json_obj, max_tokens=6000, temperatura=.7):
        chamadas.append(modelo)
        r = respostas[modelo]
        if isinstance(r, Exception):
            raise r
        return r

    monkeypatch.setattr(cinema, "_chat", falso_chat)
    monkeypatch.setattr(cinema, "_plano_para_llm", lambda p, t: "plano")
    monkeypatch.setattr(cinema, "shots_deterministico", lambda p, t: "RESERVA")
    monkeypatch.setattr(cinema, "validar_codigo", lambda cod, pasta: {"ok": cod == "RESERVA" or valido, "erros": [] if valido else ["SyntaxError"]})
    return chamadas


def test_ia_forte_primeiro(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, {"rt-planejar": BOM, "rt-geral": BOM})
    assert cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)[1] == "rt-planejar" and chamadas == ["rt-planejar"]


def test_forte_cortado_vai_pra_casa(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, {"rt-planejar": CORTADO, "rt-geral": BOM})
    assert cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)[1] == "rt-geral" and chamadas == ["rt-planejar", "rt-geral"]


def test_tudo_falha_usa_reserva_com_uma_chamada_cada(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, {"rt-planejar": TimeoutError("x"), "rt-geral": CORTADO})
    assert cinema.gerar_shots({}, TEMPOS, tmp_path, CFG) == ("RESERVA", "deterministico") and chamadas == ["rt-planejar", "rt-geral"]


def test_erro_de_validacao_nao_tenta_corrigir(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, {"rt-planejar": BOM, "rt-geral": BOM}, valido=False)
    assert cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)[1] == "deterministico" and len(chamadas) == 2


def test_casa_sempre_sem_pensar(monkeypatch):
    enviados = []

    class R:
        def raise_for_status(self): pass
        def json(self): return {"choices": [{"message": {"content": "ok"}}]}

    monkeypatch.setattr(cinema.httpx, "post", lambda url, headers, json, timeout: enviados.append(json) or R())
    for m in ("rt-geral", "qwen-abliterated", "rt-planejar"):
        cinema._chat(m, "p", CFG, False)
    assert [("chat_template_kwargs" in j) for j in enviados] == [True, True, False]  # o rt-geral (Qwen) pensava 12 mil tokens e não respondia


def test_codigo_da_ia_isolado_do_kit():
    # a IA (Claude) declarou 'const PAL', que já existe no kit: SyntaxError. Escopo próprio resolve.
    js = cinema.codigo_filme("const SHOTS = []; const PAL = 1; SHOTS.push({start:0,end:1,draw(){}});")
    assert "const SHOTS = (() => {" in js and "return SHOTS;" in js
