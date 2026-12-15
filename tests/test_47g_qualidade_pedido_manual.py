"""Spec 47g: qualidade (Padrão/Alta), modelos de legenda, enquadramento, pedido livre e modo manual. Sem rede."""
import json
import os
import time
from types import SimpleNamespace

import pytest

os.environ["VIRALIZAI_SEM_APP"] = "1"

from app import estilo  # noqa: E402
from app.motor import analise, montar, pedido  # noqa: E402

PAL = [{"word": "isso", "start": 0.2, "end": 0.5}, {"word": "aqui", "start": 0.5, "end": 0.9}, {"word": "é", "start": 0.9, "end": 1.0},
       {"word": "dinheiro", "start": 1.0, "end": 1.6}, {"word": "de", "start": 1.6, "end": 1.8}, {"word": "verdade!", "start": 1.8, "end": 2.4}]


# ------------------------------------------------------------ legenda e montagem
def test_ass_padrao_continua_igual_ao_de_sempre():
    # o padrão (karaokê, título em cima, 720p) não pode mudar: é o que o cliente já conhece
    a = estilo.ass(PAL, 3.0, "Gancho forte", "tiktok", "@eu")
    b = estilo.ass(PAL, 3.0, "Gancho forte", "tiktok", "@eu", modelo="karaoke", posicao="cima", hd=False)
    assert a == b and "PlayResX: 720" in a and "ScaledBorderAndShadow" not in a


@pytest.mark.parametrize("modelo", list(estilo.MODELOS_LEGENDA))
def test_todos_os_modelos_de_legenda_geram_ass(modelo):
    a = estilo.ass(PAL, 3.0, "Gancho", "reels", modelo=modelo, posicao="baixo", hd=True)
    assert "[Events]" in a and "Dialogue:" in a and "ScaledBorderAndShadow: yes" in a


def test_sem_legenda_so_tem_gancho():
    a = estilo.ass(PAL, 3.0, "Gancho", "tiktok", legenda=False)
    assert "dinheiro" not in a.lower() and "Gancho" in a


def test_qualidade_e_layout():
    assert montar.qualidade_de(None) == "padrao" and montar.qualidade_de({"qualidade": "4k"}) == "padrao"
    assert montar.qualidade_de({"qualidade": "alta"}) == "alta"
    assert montar.layout_de({"tipo": "rosto"}, {}) == "rosto"
    assert montar.layout_de({"tipo": "rosto"}, {"enquadramento": "desfocado"}) == "desfocado"
    assert montar.layout_de({"tipo": "blur"}, {"enquadramento": "manual", "recorte_x": 0.25}) == "x0.250"
    assert montar.layout_de({"tipo": "blur"}, {"enquadramento": "manual", "recorte_x": 9}) == "x1.000"
    assert montar.layout_de({"tipo": "blur"}, {"enquadramento": "manual", "recorte_x": "x"}) == "blur"


# ------------------------------------------------------------ pedido livre
class _Resp:
    def __init__(self, conteudo):
        self.c = conteudo

    def raise_for_status(self):
        pass

    def json(self):
        return {"choices": [{"message": {"content": self.c}}]}


class _Cliente:
    def __init__(self, respostas):
        self.respostas, self.modelos = respostas, []

    def post(self, url, headers, json, timeout):
        self.modelos.append(json["model"])
        r = self.respostas[json["model"]]
        if isinstance(r, Exception):
            raise r
        return _Resp(r)


CFG = SimpleNamespace(llm_planejador="rt-planejar", llm_modelo="rt-geral", llm_base="http://x", llm_key="k")
SEGS = [{"start": float(i * 10), "end": float(i * 10 + 9), "text": f"frase {i}"} for i in range(30)]


def test_pedido_filtra_inventado_fraco_e_sobreposto():
    cortes = [{"inicio": 10, "fim": 60, "aderencia": 90, "motivo": "fala de dinheiro"},
              {"inicio": 40, "fim": 90, "aderencia": 80, "motivo": "sobrepõe"},       # sobrepõe o melhor
              {"inicio": 100, "fim": 150, "aderencia": 30, "motivo": "fraco"},         # aderência < 50
              {"inicio": 900, "fim": 950, "aderencia": 95, "motivo": "inventado"},     # fora da transcrição
              {"inicio": 200, "fim": 250, "aderencia": 70, "motivo": "ok"}]
    cli = _Cliente({"rt-planejar": json.dumps({"cortes": cortes})})
    r = pedido.encontrar(SEGS, "dinheiro", 3, 30, 60, CFG, cli)
    assert [(c["inicio"], c["fim"]) for c in r] == [(10, 60), (200, 250)] and cli.modelos == ["rt-planejar"]


def test_pedido_ia_forte_falha_usa_a_da_casa_sem_pensar():
    cli = _Cliente({"rt-planejar": TimeoutError("x"), "rt-geral": '{"cortes": [{"inicio": 0, "fim": 40, "aderencia": 70}]}'})
    r = pedido.encontrar(SEGS, "x", 3, 30, 60, CFG, cli)
    assert len(r) == 1 and cli.modelos == ["rt-planejar", "rt-geral"]


def test_pedido_nada_atende_vem_vazio():
    cli = _Cliente({"rt-planejar": '{"cortes": []}'})
    assert pedido.encontrar(SEGS, "dragões", 3, 30, 60, CFG, cli) == []


def test_pedido_live_longa_em_janelas():
    longos = [{"start": float(i), "end": float(i) + 1, "text": "x" * 500} for i in range(200)]
    assert len(pedido._janelas(longos)) >= 3


def test_modelos_de_pedido_padrao():
    m = pedido.modelos()
    assert 4 <= len(m) <= 10 and all(x["nome"] and x["texto"] for x in m)


def test_julgar_pedido_sem_transcricao_devolve_none(tmp_path, monkeypatch):
    monkeypatch.setattr(analise, "transcrever_tudo", lambda s, pasta, avisar: False)
    assert analise.julgar_pedido({"ctx": {}}, tmp_path, "reels", 3, "dinheiro", CFG, lambda *a: None) is None


def test_julgar_pedido_usa_cache(tmp_path, monkeypatch):
    import hashlib
    chave = hashlib.sha1("reels|dinheiro".encode()).hexdigest()[:12]
    (tmp_path / f"julgados_pedido_{chave}.json").write_text("[]", encoding="utf-8")
    monkeypatch.setattr(analise, "transcrever_tudo", lambda *a: pytest.fail("não devia transcrever de novo"))
    assert analise.julgar_pedido({"ctx": {}}, tmp_path, "reels", 3, " Dinheiro ", CFG, lambda *a: None) == []


# ------------------------------------------------------------ API
@pytest.fixture()
def cli(tmp_path):
    from fastapi.testclient import TestClient
    from app.config import Config
    from app.main import criar_app
    cfg = Config(dados=str(tmp_path), dev=True, admin_key="adm", cakto_segredo="seg",
                 planos_por_produto={"p-corte": "corte"}, checkouts={"corte": "https://pay.cakto.com.br/x"})
    app = criar_app(cfg, iniciar_fila=False)
    return TestClient(app), app.state.db, tmp_path


def _conta_paga(c, email="ana@t.com"):
    assert c.post("/api/cadastro", json={"nome": "Ana", "email": email, "senha": "senha-forte-1", "whatsapp": "62999990000", "aceite": True}).status_code == 200
    ev = {"secret": "seg", "event": "purchase_approved", "data": {"id": "v-" + email, "customer": {"email": email}, "product": {"id": "p-corte"}}}
    assert c.post("/api/cakto", json=ev).json()["plano"] == "corte"


def _fonte_preparada(db, pasta, uid, chave="yt_abc", dur=600.0):
    from app import fila
    db.exec("INSERT INTO fontes(chave,url,titulo,duracao,criado) VALUES(?,?,?,?,?)", (chave, "https://youtu.be/abc", "Vídeo", dur, time.time()))
    p = analise.pasta_fonte(str(pasta), chave)
    p.mkdir(parents=True, exist_ok=True)
    (p / "sinais.json").write_text(json.dumps({"ctx": {"duracao": dur}, "url": "https://youtu.be/abc"}), encoding="utf-8")
    fila.criar(db, uid, "preparar", {"url": "https://youtu.be/abc"}, 5, chave)
    db.exec("UPDATE trabalhos SET estado='pronto' WHERE tipo='preparar'")
    return chave


def test_estilo_kit_de_marca_salva_e_valida(cli):
    c, db, _ = cli
    _conta_paga(c)
    r = c.post("/api/estilo", json={"qualidade": "alta", "modelo_legenda": "caixa", "posicao_titulo": "baixo", "enquadramento": "nada-a-ver"})
    assert r.status_code == 200, r.text
    e = r.json()["estilo"]
    assert e["qualidade"] == "alta" and e["modelo_legenda"] == "caixa" and e["posicao_titulo"] == "baixo" and e["enquadramento"] == "auto"


def test_estilo_idioma_da_legenda(cli):
    # spec 103: cliente de fora escolhe en/es; valor fora da lista é ignorado
    c, db, _ = cli
    _conta_paga(c)
    assert c.get("/api/conta").json()["estilo"]["idioma"] == "pt"
    assert c.post("/api/estilo", json={"idioma": "en"}).json()["estilo"]["idioma"] == "en"
    assert c.post("/api/estilo", json={"idioma": "klingon"}).json()["estilo"]["idioma"] == "en"


def test_traducao_para_o_idioma_do_cliente(monkeypatch, tmp_path):
    from app.motor import traduz
    pedidos = []

    def falso(textos, lingua, cfg, destino="pt"):
        pedidos.append((lingua, destino))
        return [f"[{destino}] {t}" for t in textos]
    monkeypatch.setattr(traduz, "_pedir", falso)
    pal = [{"start": 0.0, "end": 0.4, "word": "Olá"}, {"start": 0.4, "end": 1.0, "word": "pessoal."}]
    assert traduz.para_idioma(pal, "pt", "pt", None, tmp_path) == pal          # mesma língua: não traduz
    out = traduz.para_idioma(pal, "pt", "en", None, tmp_path)
    assert out[0]["word"] == "[en]" and pedidos[-1] == ("pt", "en") and out[-1]["end"] == 1.0
    assert (tmp_path).glob("en_*.json")
    assert traduz.para_pt([{"start": 0, "end": 1, "word": "Hi."}], "en", None, tmp_path)[0]["word"] == "[pt]"
    assert traduz.texto("O MELHOR CORTE", "es", None) == "[es] O MELHOR CORTE" and traduz.texto("X", "pt", None) == "X"


def test_modelos_de_pedido_na_api(cli):
    c, db, _ = cli
    _conta_paga(c)
    assert len(c.get("/api/cortes/modelos").json()["modelos"]) >= 4


def test_manual_validacoes_e_cota(cli):
    from app import fila
    c, db, pasta = cli
    _conta_paga(c)
    uid = db.um("SELECT id FROM usuarios WHERE email='ana@t.com'")["id"]
    chave = _fonte_preparada(db, pasta, uid)
    g = lambda **b: c.post("/api/manual/gerar", json={"chave": chave, **b})  # noqa: E731
    assert g(trechos=[]).status_code == 422
    assert g(trechos=[[10, 30], [20, 40]]).status_code == 422          # sobrepõe
    assert g(trechos=[[10, 12]]).status_code == 422                    # menos de 5 s
    assert g(trechos=[[0, 200]]).status_code == 422                    # mais de 3 min
    assert c.post("/api/manual/gerar", json={"chave": "yt_de_outro", "trechos": [[0, 30]]}).status_code == 404
    antes = fila.uso_mes(db, uid)["cortes"]
    r = g(trechos=[[40, 60], [10, 25]], qualidade="alta", modelo_legenda="palavra")
    assert r.status_code == 200, r.text
    t = db.um("SELECT * FROM trabalhos WHERE id=?", (r.json()["id"],))
    ent = json.loads(t["entrada"])
    assert t["tipo"] == "manual" and ent["trechos"] == [[10.0, 25.0], [40.0, 60.0]] and ent["perfil"]["qualidade"] == "alta"
    assert fila.uso_mes(db, uid)["cortes"] == antes + 1
    db.exec("UPDATE trabalhos SET estado='pronto' WHERE id=?", (t["id"],))
    r2 = g(trechos=[[12, 30]], de=t["id"])                            # ajuste de um corte pronto: não gasta
    assert r2.status_code == 200 and json.loads(db.um("SELECT entrada FROM trabalhos WHERE id=?", (r2.json()["id"],))["entrada"])["ajuste"] == t["id"]
    assert fila.uso_mes(db, uid)["cortes"] == antes + 1


def test_manual_fonte_de_outro_cliente_nao_abre(cli):
    c, db, pasta = cli
    _conta_paga(c, "dono@t.com")
    uid = db.um("SELECT id FROM usuarios WHERE email='dono@t.com'")["id"]
    chave = _fonte_preparada(db, pasta, uid)
    c.cookies.clear()
    _conta_paga(c, "intruso@t.com")
    assert c.get(f"/api/manual/dados?chave={chave}").status_code == 404
    assert c.post("/api/manual/gerar", json={"chave": chave, "trechos": [[0, 30]]}).status_code == 404


def test_ficha_so_admin(cli):
    c, db, _ = cli
    assert c.get("/api/admin/pedidos/xyz/ficha").status_code in (401, 403)
    assert c.get("/api/admin/pedidos/xyz/ficha", headers={"x-admin-key": "adm"}).status_code == 404


def test_titulo_embaixo_fica_abaixo_da_legenda():
    # "embaixo" saía igual ao "meio" (título logo acima da legenda); agora título no lugar da legenda e a legenda sobe
    import re
    def mv(a, estilo_nome):
        return int(re.search(rf"Style: {estilo_nome},.*,(\d+),1\n", a + "\n").group(1))
    meio = estilo.ass(PAL, 3.0, "G", "tiktok", posicao="meio")
    baixo = estilo.ass(PAL, 3.0, "G", "tiktok", posicao="baixo")
    assert mv(baixo, "Leg") > mv(baixo, "Gancho")        # legenda acima do título
    assert mv(meio, "Leg") == estilo.REDES["tiktok"]["leg_mv"] and mv(baixo, "Gancho") == estilo.REDES["tiktok"]["leg_mv"]


def test_aviso_quando_tela_dividida_nao_da(tmp_path):
    origem = tmp_path / "trecho.mp4"
    origem.write_bytes(b"x")
    assert montar.aviso_enquadramento(origem, "dividida") is None
    (tmp_path / montar.AVISO_DIVIDIDA).touch()
    assert "seguir o rosto" in montar.aviso_enquadramento(origem, "dividida")
    assert montar.aviso_enquadramento(origem, "rosto") is None


def test_sql_sem_funcao_so_do_sqlite():
    # produção roda em Postgres (produtos_core.banco_pg traduz ? e INSERT OR IGNORE, mas não funções JSON do SQLite).
    # A v0.4.0 caiu com 500 em /api/conta por causa de json_extract.
    from pathlib import Path
    raiz = Path(__file__).resolve().parent.parent / "app"
    achados = [str(p) for p in raiz.rglob("*.py") if any(f in p.read_text(encoding="utf-8") for f in ("json_extract(", "json_each(", "GLOB "))]
    assert not achados, achados


def test_landing_em_ingles_e_espanhol(cli):
    c, db, _ = cli
    for k, palavra in (("en", "Get it now"), ("es", "Comprar ahora")):
        r = c.get("/" + k)
        assert r.status_code == 200 and palavra in r.text and "pay.cakto.com.br/" in r.text and "R$" not in r.text
