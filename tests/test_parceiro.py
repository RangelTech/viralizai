"""Instalação de um parceiro só (spec 101, Fernando Callacio): a marca vem do ambiente, não do host."""
import pytest
from fastapi.testclient import TestClient

CHECKOUTS = {"corte": "https://pay.cakto.com.br/aaa111", "animacao": "https://pay.cakto.com.br/bbb222",
             "piloto": "https://pay.cakto.com.br/ccc333"}


def _app(tmp_path, **k):
    from app.config import Config
    from app.main import criar_app
    cfg = Config(dados=str(tmp_path), dev=True, cakto_fael_client_id="cid-fernando", cakto_fael_client_secret="sec",
                 checkouts_fael=CHECKOUTS, **k)
    return TestClient(criar_app(cfg, iniciar_fila=False))


@pytest.fixture
def fernando(tmp_path):
    return _app(tmp_path, parceiro="fernando", landing="fernando.html", checkout_fundo="/s/img/fernando/foto.webp?v=1",
                checkout_fundo_alt="Fernando Callacio no Mustang")


def test_raiz_serve_a_landing_do_parceiro_em_qualquer_host(fernando):
    for host in ("fernando.rangeltech.net", "85.208.156.77"):
        html = fernando.get("/", headers={"host": host}).text
        assert 'data-parceiro="fernando"' in html and "Fernando Callacio" in html
        assert "fael" not in html.lower()


def test_planos_e_checkout_sao_os_do_parceiro_sem_olhar_o_host(fernando):
    pl = fernando.get("/api/planos", headers={"host": "fernando.rangeltech.net"}).json()["planos"]
    assert [p["checkout"] for p in pl] == ["/checkout/corte", "/checkout/fael_animacao", "/checkout/piloto"]
    assert [p["preco"] for p in pl] == [29.90, 49.90, 119.90]  # mesmos preços do Fael (D5)
    d = fernando.get("/api/checkout/piloto").json()
    assert d["sdk_client_id"] == "cid-fernando" and d["fundo"].startswith("/s/img/fernando/") and d["fundo_alt"] == "Fernando Callacio no Mustang"


def test_imagens_do_parceiro_existem(fernando):
    for f in ("foto", "mustang_celular", "mustang_noite", "mustang_por_do_sol", "mustang_garagem", "og"):
        assert fernando.get(f"/s/img/fernando/{f}.webp").status_code == 200


def test_landing_inexistente_nao_sobe(tmp_path):
    with pytest.raises(RuntimeError):
        _app(tmp_path, parceiro="x", landing="nao_existe.html")


def test_sem_parceiro_o_fael_e_a_rangel_continuam_iguais(tmp_path):
    c = _app(tmp_path)
    assert 'class="vice"' in c.get("/", headers={"host": "viralizai.rangeltech.net"}).text
    assert "faelgomeess" in c.get("/", headers={"host": "faelrendaextra.online"}).text
    pl = c.get("/api/planos", headers={"host": "viralizai.rangeltech.net"}).json()["planos"]
    assert not any(p["checkout"].startswith("/checkout/") for p in pl)
    assert c.get("/api/checkout/corte").json()["fundo"] == "/s/img/checkout_fundo.webp?v=1"


def test_toda_chamada_de_chat_pede_resposta_sem_streaming():
    """O 9Router responde em SSE quando o pedido não diz stream (spec 101): toda chamada de chat manda stream=False."""
    from pathlib import Path
    faltam = []
    for p in Path("app").rglob("*.py"):
        linhas = p.read_text(encoding="utf-8").split("\n")
        for i, l in enumerate(linhas):
            if '"/chat/completions"' in l and '"stream": False' not in "\n".join(linhas[i:i + 3]):
                faltam.append(f"{p}:{i + 1}")
    assert not faltam, faltam


def test_checkout_do_parceiro_tem_as_cores_dele_e_o_script_valido(fernando, tmp_path):
    html = fernando.get("/checkout/piloto").text
    assert "/s/parceiro/fernando.css" in html and fernando.get("/s/parceiro/fernando.css").status_code == 200
    assert r'.replace(/["\\]/g' in html  # regex do fundo válida (com uma barra só ela quebrava o script inteiro)
    assert "/s/parceiro/" not in _app(tmp_path / "x").get("/checkout/piloto").text  # sem parceiro, checkout de sempre
