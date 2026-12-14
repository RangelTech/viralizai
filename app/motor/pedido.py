"""Pedido livre do cliente (spec 47g P1): "só quando ele fala de dinheiro", "momentos engraçados"...

A IA lê a transcrição inteira (em janelas, para live longa) e devolve SÓ trechos que atendem o pedido, com tempos que existem
na transcrição. Se nada atende, devolve lista vazia: quem chama avisa "não achei" e manda os melhores momentos. Nunca inventa.
Os trechos achados seguem para o juiz (nota, gancho, título), igual aos candidatos dos sinais.
"""
from __future__ import annotations

import logging

import httpx

from app import admin

log = logging.getLogger("viralizai.pedido")
JANELA_TXT = 40000

PROMPT = """Você é editor de cortes virais (TikTok, Reels, Shorts) em português do Brasil.
O cliente pediu: "{pedido}"

Abaixo está a transcrição de um trecho do vídeo com o tempo de cada frase em segundos.
Ache até {n} trechos que atendam ESSE pedido. Regras:
- Cada trecho tem entre {mn} e {mx} segundos, começa no início de uma frase e termina no fim de uma frase.
- O trecho precisa fazer sentido sozinho.
- Só use tempos que existem na transcrição. NUNCA invente.
- Se nada aqui atende o pedido, responda {{"cortes": []}}. É melhor não achar do que mandar algo que não é o que o cliente pediu.

Responda SÓ com JSON: {{"cortes": [{{"inicio": 12.3, "fim": 70.1, "aderencia": 0-100, "motivo": "por que atende o pedido (até 90 letras)"}}]}}

Transcrição:
{texto}"""

MODELOS_PADRAO = """- Polêmica: os momentos de opinião forte, discussão ou frase polêmica
- Dica rápida: dicas práticas que a pessoa pode usar hoje
- História: histórias com começo, meio e fim, de preferência com reviravolta
- Engraçado: os momentos mais engraçados, com risada ou zoeira
- Motivacional: falas que inspiram ou emocionam
- Notícia: novidade, anúncio ou revelação importante"""


def modelos() -> list[dict]:
    """Atalhos clicáveis da tela (editáveis no /admin, skill viralizai-modelos-pedido): '- Nome: texto do pedido'."""
    out = []
    for linha in admin.texto("viralizai-modelos-pedido", MODELOS_PADRAO).splitlines():
        linha = linha.strip().lstrip("-• ").strip()
        if ":" in linha:
            nome, txt = linha.split(":", 1)
            if nome.strip() and txt.strip():
                out.append({"nome": nome.strip()[:24], "texto": txt.strip()[:300]})
    return out[:10]


def _janelas(segs: list[dict]) -> list[list[dict]]:
    out, atual, tam = [], [], 0
    for s in segs:
        linha = len(s["text"]) + 16
        if tam + linha > JANELA_TXT and atual:
            out.append(atual)
            atual, tam = [], 0
        atual.append(s)
        tam += linha
    if atual:
        out.append(atual)
    return out


def encontrar(segs: list[dict], pedido: str, n: int, mn: float, mx: float, cfg, cliente: httpx.Client) -> list[dict]:
    """-> [{inicio, fim, aderencia, motivo}] só com trechos que atendem o pedido (pode ser vazio)."""
    from app.motor.juiz import _json
    achados: list[dict] = []
    jans = _janelas(segs)
    por_janela = n if len(jans) == 1 else max(2, min(n, 3))
    for jan in jans:
        texto = "\n".join(f"[{s['start']:.1f}-{s['end']:.1f}] {s['text']}" for s in jan)
        prompt = admin.formatar("viralizai-pedido-livre", PROMPT, pedido=pedido.replace('"', "'"), n=por_janela, mn=int(mn), mx=int(mx), texto=texto)
        lo, hi = jan[0]["start"] - 1, jan[-1]["end"] + 1
        for modelo in dict.fromkeys([cfg.llm_planejador, cfg.llm_modelo]):  # IA forte; se falhar, a da casa sem "pensar"
            corpo = {"model": modelo, "temperature": 0.2, "max_tokens": 2500, "response_format": {"type": "json_object"},
                     "messages": [{"role": "user", "content": prompt}]}
            if "qwen" in modelo or modelo.startswith("rt-geral"):
                corpo["chat_template_kwargs"] = {"enable_thinking": False}
            try:
                r = cliente.post(cfg.llm_base + "/chat/completions", headers={"Authorization": f"Bearer {cfg.llm_key}"}, json={**corpo, "stream": False}, timeout=200)
                r.raise_for_status()
                j = _json(r.json()["choices"][0]["message"]["content"])
            except Exception as e:  # noqa: BLE001
                log.warning("pedido livre: %s falhou: %s", modelo, str(e)[:200])
                continue
            for c in j.get("cortes") or []:
                try:
                    a, b = float(c["inicio"]), float(c["fim"])
                    ad = int(float(c.get("aderencia") or 70))
                except (KeyError, TypeError, ValueError):
                    continue
                if lo <= a < b <= hi and b - a >= 5 and ad >= 50:
                    achados.append({"inicio": a, "fim": b, "aderencia": ad, "motivo": str(c.get("motivo") or "")[:120]})
            break
    achados.sort(key=lambda c: -c["aderencia"])
    out: list[dict] = []
    for c in achados:  # sem sobreposição
        if all(c["fim"] <= o["inicio"] or c["inicio"] >= o["fim"] for o in out):
            out.append(c)
    return out[: max(n * 2, n)]
