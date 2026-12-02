"""Animação v3: a IA escreve o código UMA vez; cortado ou com erro vai direto pro gerador determinístico (spec 47f §9)."""
from types import SimpleNamespace

from app import cinema

TEMPOS = [(0.0, 4.0), (4.0, 8.0)]
CFG = SimpleNamespace(llm_modelo="rt-geral")
BOM = "SHOTS.push({start:0,end:4,draw(){}});\nSHOTS.push({start:4,end:8,draw(){}});"


def _prepara(monkeypatch, resposta, valido=True):
    chamadas = []

    def falso_chat(modelo, prompt, cfg, json_obj, max_tokens=6000, temperatura=.7):
        chamadas.append(max_tokens)
        return resposta

    monkeypatch.setattr(cinema, "_chat", falso_chat)
    monkeypatch.setattr(cinema, "_plano_para_llm", lambda p, t: "plano")
    monkeypatch.setattr(cinema, "shots_deterministico", lambda p, t: "RESERVA")
    monkeypatch.setattr(cinema, "validar_codigo", lambda cod, pasta: {"ok": cod == "RESERVA" or valido, "erros": [] if valido else ["SyntaxError"]})
    return chamadas


def test_codigo_bom_usa_a_ia(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, BOM)
    cod, origem = cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)
    assert origem == "qwen1" and chamadas == [cinema.MAX_TOKENS_CODIGO] and cinema.MAX_TOKENS_CODIGO <= 12000


def test_codigo_cortado_vai_direto_pra_reserva(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, "SHOTS.push({start:0,end:4,draw(){")
    cod, origem = cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)
    assert (cod, origem) == ("RESERVA", "deterministico") and len(chamadas) == 1  # sem pedir continuação


def test_codigo_com_erro_nao_tenta_de_novo(monkeypatch, tmp_path):
    chamadas = _prepara(monkeypatch, BOM, valido=False)
    cod, origem = cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)
    assert origem == "deterministico" and len(chamadas) == 1  # antes eram até 3 tentativas + continuações


def test_ia_fora_do_ar_usa_reserva(monkeypatch, tmp_path):
    _prepara(monkeypatch, BOM)
    monkeypatch.setattr(cinema, "_chat", lambda *a, **k: (_ for _ in ()).throw(TimeoutError("lento")))
    assert cinema.gerar_shots({}, TEMPOS, tmp_path, CFG)[1] == "deterministico"
