"""Montagem dos cortes.

- `garantir_trecho`: baixa (uma vez) só o pedaço do vídeo com margem de 3 s e guarda no cache da fonte.
- `base`: corte 9:16 sem texto (é o que vai para "Prontos pra postar"; nunca tem a marca de ninguém).
- `personalizado`: a versão do cliente, com variação automática (anti-duplicado do TikTok: bordas +-2 s, leve zoom e
  cor) + legenda, gancho e @ por rede (estilo.versoes).
"""
from __future__ import annotations

import hashlib
import json
import logging
import random
import re
import subprocess
from pathlib import Path

from app import estilo
from app.pipeline import H, W, _seguir_rosto, duracao

log = logging.getLogger("viralizai.montar")
MARGEM = 3.0

# Qualidade escolhida pelo cliente (spec 47g Q1). "padrao" é o caminho de sempre, sem nenhuma mudança.
QUALIDADES = {"padrao": {"w": W, "h": H, "altura": 720}, "alta": {"w": 1080, "h": 1920, "altura": 1080}}
PRESET_ALTA, CRF_ALTA = "veryfast", "20"  # medido em 47g §9 (medium: 2x mais lento, mesma imagem); ajustável por env
ENQUADRAMENTOS = ("auto", "rosto", "centro", "desfocado", "dividida", "manual")


def qualidade_de(perfil: dict | None) -> str:
    q = (perfil or {}).get("qualidade")
    return q if q in QUALIDADES else "padrao"


def layout_de(corte: dict, perfil: dict | None) -> str:
    """Enquadramento: "auto" segue o tipo do vídeo (rosto em podcast/react, fundo desfocado em gameplay); o cliente pode trocar."""
    e = (perfil or {}).get("enquadramento") or "auto"
    if e == "manual":
        try:
            return f"x{min(1.0, max(0.0, float((perfil or {}).get('recorte_x')))):.3f}"
        except (TypeError, ValueError):
            e = "auto"
    if e in ("rosto", "centro", "desfocado", "dividida"):
        return e
    return corte.get("tipo") or "auto"


def _nome(layout: str) -> str:
    return re.sub(r"[^\w.-]", "_", layout)


def pasta_corte(pasta_fonte: Path, ini: float, fim: float) -> Path:
    return pasta_fonte / "cortes" / f"{ini:.2f}_{fim:.2f}".replace(".", "-")


def garantir_trecho(s: dict, pasta_fonte: Path, ini: float, fim: float, cfg, qualidade: str = "padrao") -> tuple[Path, float]:
    """-> (arquivo do trecho, tempo do vídeo original no segundo 0 do arquivo). Cache em trecho.json (trecho_alta.json na Alta).
    Trava por trecho: 3 clientes pedindo o mesmo corte ao mesmo tempo = 1 download (os outros esperam)."""
    from app.motor.analise import trava
    pc = pasta_corte(pasta_fonte, ini, fim)
    pc.mkdir(parents=True, exist_ok=True)
    suf = "" if qualidade == "padrao" else "_" + qualidade
    meta = pc / f"trecho{suf}.json"
    arq = pc / f"trecho{suf}.mp4"
    with trava("trecho:" + str(pc)):
        if meta.exists() and arq.exists():
            return arq, json.loads(meta.read_text())["desloc"]
        tmp = pc / f"trecho{suf}.baixando.mp4"
        local = s.get("arquivo_local")
        if local:  # upload: corta do arquivo do cliente
            a = max(0.0, ini - MARGEM)
            r = subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{a:.2f}", "-to", f"{fim + MARGEM:.2f}", "-i", local, "-c", "copy",
                                "-avoid_negative_ts", "make_zero", str(tmp)], capture_output=True, text=True)
            if r.returncode != 0:
                raise RuntimeError("ffmpeg trecho: " + r.stderr[-200:])
            desloc = a
        else:
            from app.motor import trecho
            desloc = trecho.baixar(s["url"], ini, fim, tmp, cfg, MARGEM, QUALIDADES[qualidade]["altura"])["desloc"]
        _conferir(tmp)
        tmp.replace(arq)
        meta.write_text(json.dumps({"desloc": desloc}))
        return arq, desloc


def _conferir(arq: Path) -> None:
    """Trecho quebrado (áudio ilegível, vídeo vazio) não entra no cache."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(arq), "-map", "0:a:0?", "-f", "null", "-"], capture_output=True, text=True)
    if r.returncode != 0 or "Decode error" in r.stderr or duracao(arq) < 3:
        arq.unlink(missing_ok=True)
        raise RuntimeError("trecho baixado veio quebrado: " + r.stderr[-200:])


def invalidar_trecho(pasta_fonte: Path, ini: float, fim: float) -> None:
    pc = pasta_corte(pasta_fonte, ini, fim)
    for f in list(pc.glob("trecho*.json")) + list(pc.glob("trecho*.mp4")) + list(pc.glob("filtro_*.txt")) + list(pc.glob("vertical_*.mp4")):
        f.unlink(missing_ok=True)


def _filtro_trecho(origem: Path, layout: str = "auto", saida: tuple[int, int] = (W, H)) -> str:
    """Filtro 9:16 sobre o TRECHO INTEIRO (tempo t do trecho), guardado em filtro_<layout>.txt: o rastreio de rosto roda 1 vez.
    `saida` = tamanho final (720x1280 no Padrão, 1080x1920 na Alta, com escala lanczos)."""
    padrao = tuple(saida) == (W, H)
    cache = origem.parent / (f"filtro_{_nome(layout)}.txt" if padrao else f"filtro_{_nome(layout)}_{saida[0]}x{saida[1]}.txt")
    if cache.exists():
        return cache.read_text(encoding="utf-8")
    from app.pipeline import tamanho_video
    sw, sh = saida
    lz = "" if padrao else ":flags=lanczos"
    w, h = tamanho_video(str(origem))
    cw = int(h * 9 / 16) // 2 * 2
    f = None
    if h and w and h >= w:
        f = f"[0:v]fps=30,scale={sw}:{sh}:force_original_aspect_ratio=increase{lz},crop={sw}:{sh},setsar=1[v0]"
    elif h and w and layout == "centro" and cw < w:
        f = f"[0:v]fps=30,crop={cw}:{h}:{(w - cw) // 2}:0,scale={sw}:{sh}{lz},setsar=1[v0]"
    elif h and w and layout.startswith("x") and cw < w:  # recorte arrastado pelo cliente (modo manual)
        x = max(0, min(w - cw, int(float(layout[1:]) * w - cw / 2)))
        f = f"[0:v]fps=30,crop={cw}:{h}:{x}:0,scale={sw}:{sh}{lz},setsar=1[v0]"
    elif h and w and layout == "dividida":
        f = _filtro_dividida(origem, w, h, sw, sh, lz)
        if f is None:  # sem 2 pessoas juntas na imagem: segue o rosto, e o cliente é avisado (aviso_enquadramento)
            (origem.parent / AVISO_DIVIDIDA).touch()
    if f is None and h and w and layout in ("rosto", "podcast", "react", "dividida") and (
            pos := _seguir_rosto(str(origem), 0.0, duracao(origem), [], w, h, (sw, sh), lz)):
        f = pos.replace("[0:v]", "[0:v]fps=30,", 1)
    if f is None:  # gameplay horizontal: fundo desfocado (calculado em 180x320, 16x mais barato) + jogo no meio, maior
        dy = 70 if padrao else round(70 * sh / H)
        f = (f"[0:v]fps=30,split[a][b];[a]scale=180:320:force_original_aspect_ratio=increase,crop=180:320,boxblur=6:1,scale={sw}:{sh},eq=brightness=-0.12[fundo];"
             f"[b]crop='min(iw,ih*3/4)':ih,scale={sw}:{int(sw * 4 / 3)}{lz}[frente];[fundo][frente]overlay=(W-w)/2:(H-h)/2-{dy},setsar=1[v0]")
    cache.write_text(f, encoding="utf-8")
    return f


AVISO_DIVIDIDA = "dividida_sem_2.flag"


def aviso_enquadramento(origem: Path, layout: str) -> str | None:
    """Mensagem para o cliente quando o enquadramento escolhido não deu para fazer nesse trecho."""
    if layout == "dividida" and (origem.parent / AVISO_DIVIDIDA).exists():
        return "Nesse trecho as 2 pessoas quase não aparecem juntas na imagem, então usei seguir o rosto."
    return None


def _filtro_dividida(origem: Path, w: int, h: int, sw: int, sh: int, lz: str) -> str | None:
    """Podcast com 2 pessoas: cada uma numa metade da tela (esquerda em cima, direita embaixo). None se não achar 2 rostos."""
    from app import enquadrar
    try:
        dois = enquadrar.dois_rostos(str(origem), 0.0, duracao(origem))
    except Exception as e:  # noqa: BLE001
        log.warning("tela dividida: detecção falhou (%s)", e)
        return None
    if not dois:
        return None
    ph = sh // 2
    ch = int(h * 0.62) // 2 * 2                    # altura do recorte de cada pessoa
    cw2 = min(w, int(ch * sw / ph)) // 2 * 2       # mesma proporção da metade da tela
    partes = []
    for i, (cx, cy) in enumerate(dois):
        x = max(0, min(w - cw2, int(cx * w - cw2 / 2)))
        y = max(0, min(h - ch, int(cy * h - ch * 0.42)))
        partes.append(f"[d{i}]crop={cw2}:{ch}:{x}:{y},scale={sw}:{ph}{lz},setsar=1[p{i}]")
    return f"[0:v]fps=30,split[d0][d1];{partes[0]};{partes[1]};[p0][p1]vstack=inputs=2,setsar=1[v0]"


def vertical(origem: Path, layout: str = "auto") -> Path:
    """O trecho inteiro já em 9:16, SEM texto: feito 1 vez por trecho e layout (vários clientes no mesmo corte = 1 render pesado).
    Cada cliente depois só corta, varia e põe a legenda por cima (render leve)."""
    from app.motor.analise import trava
    dest = origem.parent / f"vertical_{_nome(layout)}.mp4"
    with trava("vertical:" + str(dest)):
        if dest.exists() and dest.stat().st_size > 1000:
            return dest
        tmp = dest.with_suffix(".tmp.mp4")
        r = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(origem), "-filter_complex", _filtro_trecho(origem, layout), "-map", "[v0]", "-map", "0:a?",
                            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "17", "-g", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
                            "-movflags", "+faststart", str(tmp)], capture_output=True, text=True)
        if r.returncode != 0:
            tmp.unlink(missing_ok=True)
            raise RuntimeError("ffmpeg vertical: " + r.stderr[-400:])
        tmp.replace(dest)
    return dest


def _render(origem: Path, ini: float, fim: float, destino: Path, zoom: float = 1.0, cor: tuple[float, float] = (0.0, 1.0),
            ass: Path | None = None, layout: str = "auto", rapido: bool = False) -> None:
    """Corte do cliente a partir do vertical em cache: busca direta no tempo, variação, legenda/gancho/@, áudio normalizado."""
    vert = vertical(origem, layout)
    extra = ["setpts=PTS-STARTPTS"]
    if zoom > 1.0:
        extra.append(f"scale=iw*{zoom:.3f}:ih*{zoom:.3f},crop={W}:{H}")
    if tuple(cor) != (0.0, 1.0):
        extra.append(f"eq=brightness={cor[0]:.3f}:saturation={cor[1]:.3f}")
    if ass:
        extra.append(estilo._filtro(ass))
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{ini:.3f}", "-to", f"{fim:.3f}", "-i", str(vert), "-vf", ",".join(extra),
                        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:v", "libx264", "-preset", "superfast", "-crf", "27" if rapido else "23",
                        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-threads", "3", str(destino)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError("ffmpeg: " + r.stderr[-400:])


def _rotular(filtro: str, i: int) -> str:
    """Filtro de um trecho com rótulos próprios (para juntar vários trechos num ffmpeg só): [0:v] -> [i:v], [x] -> [x_i]."""
    f = re.sub(r"\[(\w+)\]", lambda m: f"[{m.group(1)}_{i}]", filtro)
    return f.replace("[0:v]", f"[{i}:v]")


def _tem_audio(arq: Path) -> bool:
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(arq)],
                       capture_output=True, text=True)
    return bool(r.stdout.strip())


def render_direto(partes: list[tuple[Path, float, float]], destino: Path, layout: str, qualidade: str, ass: Path | None = None,
                  zoom: float = 1.0, cor: tuple[float, float] = (0.0, 1.0)) -> None:
    """UMA codificação só (spec 47g Q3): trecho(s) baixado(s) -> recorte 9:16 -> corta [a, b] -> junta -> variação e legenda -> MP4.
    Usado na qualidade Alta e no modo manual (vários trechos viram um corte). `partes` = [(arquivo, inicio_no_arquivo, fim_no_arquivo)]."""
    q = QUALIDADES[qualidade]
    sw, sh = q["w"], q["h"]
    cmd = ["ffmpeg", "-y", "-v", "error"]
    grafo, juntar = [], ""
    for i, (arq, a, b) in enumerate(partes):
        cmd += ["-i", str(arq)]
        grafo.append(_rotular(_filtro_trecho(arq, layout, (sw, sh)), i).replace(f"[v0_{i}]", f"[c{i}]"))
        grafo.append(f"[c{i}]trim=start={a:.3f}:end={b:.3f},setpts=PTS-STARTPTS[v{i}]")
        if _tem_audio(arq):
            grafo.append(f"[{i}:a]atrim=start={a:.3f}:end={b:.3f},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo[s{i}]")
        else:
            grafo.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{b - a:.3f}[s{i}]")
        juntar += f"[v{i}][s{i}]"
    grafo.append(f"{juntar}concat=n={len(partes)}:v=1:a=1[cv][ca]")
    extra = []
    if zoom > 1.0:
        extra.append(f"scale=iw*{zoom:.3f}:ih*{zoom:.3f},crop={sw}:{sh}")
    if tuple(cor) != (0.0, 1.0):
        extra.append(f"eq=brightness={cor[0]:.3f}:saturation={cor[1]:.3f}")
    if ass:
        extra.append(estilo._filtro(ass))
    grafo.append(f"[cv]{','.join(extra) or 'null'}[v]")
    grafo.append("[ca]loudnorm=I=-14:TP=-1.5:LRA=11[a]")
    if qualidade == "alta":
        import os
        enc = ["-c:v", "libx264", "-preset", os.environ.get("VIRALIZAI_PRESET_ALTA", PRESET_ALTA), "-crf", os.environ.get("VIRALIZAI_CRF_ALTA", CRF_ALTA),
               "-profile:v", "high", "-b:a", "192k"]
    else:
        enc = ["-c:v", "libx264", "-preset", "superfast", "-crf", "23", "-b:a", "128k"]
    cmd += ["-filter_complex", ";".join(grafo), "-map", "[v]", "-map", "[a]", *enc, "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000",
            "-movflags", "+faststart", "-threads", "4", str(destino)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError("ffmpeg (direto): " + r.stderr[-500:])


def ficha(arq_fonte: Path, final: Path, qualidade: str) -> dict:
    """Ficha técnica do corte (spec 47g Q5, só no admin): px reais do recorte e bitrate."""
    from app.pipeline import tamanho_video
    w, h = tamanho_video(str(arq_fonte))
    fw, fh = tamanho_video(str(final))
    d = duracao(final) or 1
    recorte = w if h >= w else int(h * 9 / 16)
    return {"qualidade": qualidade, "fonte": f"{w}x{h}", "recorte_px": recorte, "saida": f"{fw}x{fh}",
            "ampliacao": round(fw / recorte, 2) if recorte else None, "kbps": int(final.stat().st_size * 8 / d / 1000)}


def base(s: dict, pasta_fonte: Path, corte: dict, cfg) -> dict:
    """Corte base (sem texto) + capa. Cache: só faz uma vez por trecho."""
    ini, fim = corte["inicio"], corte["fim"]
    pc = pasta_corte(pasta_fonte, ini, fim)
    limpo, capa = pc / "base.mp4", pc / "capa.jpg"
    if not limpo.exists():
        arq, desloc = garantir_trecho(s, pasta_fonte, ini, fim, cfg)
        _render(arq, ini - desloc, fim - desloc, limpo, layout=corte.get("tipo") or "auto", rapido=True)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "1.5", "-i", str(limpo), "-frames:v", "1", "-q:v", "4", "-vf", "scale=360:-2", str(capa)],
                       check=False)
    previa = previa_vitrine(s, pasta_fonte, corte, cfg)
    return {"pasta": str(pc), "base": str(limpo), "previa": str(previa) if previa else str(limpo),
            "capa": str(capa) if capa.exists() else None, "duracao": round(duracao(limpo), 1)}


def palavras_corte(s: dict, pasta_fonte: Path, arq: Path, desloc: float, ini: float, fim: float) -> list[dict]:
    """Palavras do corte com tempo REAL (Whisper no áudio do trecho, cache por corte). Reserva: legendas do YouTube espalhadas."""
    from app.motor.analise import palavras_do_trecho
    cache = pasta_corte(pasta_fonte, ini, fim) / f"palavras_{ini:.2f}_{fim:.2f}.json"
    if cache.exists():
        try:
            return json.loads(cache.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            pass
    # 1º: transcrição do YouTube, se ela tem tempo POR PALAVRA (legenda automática: quase todo início é diferente) — instantâneo
    yt = [w for w in (s.get("palavras") or s.get("palavras_whisper") or []) if w["end"] > ini and w["start"] < fim]
    if len(yt) >= 8 and len({round(w["start"], 2) for w in yt}) / len(yt) > .85:
        return palavras_do_trecho(s, ini, fim)
    # 2º: veio em blocos (legenda manual / sem tempo por palavra): Whisper só no trecho do corte
    try:
        from app.motor import whisper_cpu
        a, b = max(0.0, ini - desloc), max(0.0, fim - desloc)
        ws = whisper_cpu.transcrever(arq, [(a, b)], (s.get("lingua") or "pt")[:2])
        ws = [{"start": round(float(w["start"]) - a, 2), "end": round(float(w["end"]) - a, 2), "word": str(w["word"]).strip()} for w in ws
              if str(w["word"]).strip() and w["end"] > a and w["start"] < b]
        if len(ws) >= 3:
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(ws, ensure_ascii=False), encoding="utf-8")
            return ws
    except Exception as e:  # noqa: BLE001
        log.warning("whisper no corte falhou (%s); uso a legenda do YouTube", e)
    return palavras_do_trecho(s, ini, fim)


def previa_vitrine(s: dict, pasta_fonte: Path, corte: dict, cfg, refazer: bool = False) -> Path | None:
    """Prévia da vitrine com pós-produção (47e §1): legenda em português com karaokê, título grande em caixa, barra de progresso.
    SEM @: o corte da vitrine é reaproveitado por vários clientes (o @ entra só na versão de cada um)."""
    from app.motor import traduz
    from app.motor.analise import palavras_do_trecho
    ini, fim = corte["inicio"], corte["fim"]
    pc = pasta_corte(pasta_fonte, ini, fim)
    dest = pc / "previa.mp4"
    if dest.exists() and not refazer:
        return dest
    try:
        arq, desloc = garantir_trecho(s, pasta_fonte, ini, fim, cfg)
        palavras = traduz.para_pt(palavras_corte(s, pasta_fonte, arq, desloc, ini, fim), s.get("lingua"), cfg, pasta_fonte)
        a = pc / "previa.ass"
        a.write_text(estilo.ass(palavras, fim - ini, corte.get("gancho") or "", "tiktok", "", estilo.COR_PADRAO, True), encoding="utf-8")
        tmp = pc / "previa.tmp.mp4"
        _render(arq, ini - desloc, fim - desloc, tmp, ass=a, layout=corte.get("tipo") or "auto", rapido=True)
        tmp.replace(dest)
        a.unlink(missing_ok=True)
        return dest
    except Exception as e:  # noqa: BLE001
        log.warning("prévia da vitrine com legenda falhou (%s); fica a base limpa", e)
        return None


def variacao(semente: str, livre: bool) -> dict:
    """Vitrine (`livre`=False): cada uso sai diferente. Corte próprio do cliente: sem variação."""
    if livre:
        return {"d_ini": 0.0, "d_fim": 0.0, "zoom": 1.0, "cor": (0.0, 1.0)}
    rnd = random.Random(int(hashlib.sha256(semente.encode()).hexdigest()[:12], 16))
    return {"d_ini": round(rnd.uniform(-2, 2), 2), "d_fim": round(rnd.uniform(-2, 2), 2), "zoom": round(rnd.uniform(1.0, 1.07), 3),
            "cor": (round(rnd.uniform(-0.03, 0.03), 3), round(rnd.uniform(0.95, 1.12), 3))}


def personalizado(s: dict, pasta_fonte: Path, corte: dict, perfil: dict, destino_pasta: Path, nome: str, cfg, var: dict) -> dict:
    """Versão do cliente: variação + legenda + gancho + @, uma por rede, cada uma num passe só de ffmpeg.
    perfil: qualidade (padrao|alta), modelo_legenda, posicao_titulo, enquadramento (+ recorte_x) além de redes/@/cor/legenda."""
    perfil = perfil or {}
    destino_pasta.mkdir(parents=True, exist_ok=True)
    q = qualidade_de(perfil)
    layout = layout_de(corte, perfil)
    arq, desloc = garantir_trecho(s, pasta_fonte, corte["inicio"], corte["fim"], cfg, q)
    ini = max(corte["inicio"] + var["d_ini"], desloc)
    fim = min(corte["fim"] + var["d_fim"], desloc + duracao(arq))
    from app.motor import traduz
    idioma = perfil.get("idioma") or "pt"
    palavras = traduz.para_idioma(palavras_corte(s, pasta_fonte, arq, desloc, ini, fim), s.get("lingua"), idioma, cfg, pasta_fonte)
    redes = [r for r in (perfil.get("redes") or ["tiktok"]) if r in estilo.REDES] or ["tiktok"]
    # 1 vídeo só, com as margens da rede mais restritiva (TikTok cobre mais): serve para todas as redes e custa 1 encode
    margem = "tiktok" if "tiktok" in redes or len(redes) > 1 else redes[0]
    a = destino_pasta / f"{nome}.ass"
    a.write_text(estilo.ass(palavras, fim - ini, traduz.texto(corte.get("gancho") or "", idioma, cfg), margem, perfil.get("arroba") or "",
                            perfil.get("cor") or estilo.COR_PADRAO, perfil.get("legenda", True), perfil.get("modelo_legenda") or "karaoke",
                            perfil.get("posicao_titulo") or "cima", q != "padrao"), encoding="utf-8")
    dest = destino_pasta / f"{nome}.mp4"
    try:
        if q == "padrao":  # caminho de sempre: vertical em cache + render leve
            _render(arq, ini - desloc, fim - desloc, dest, var["zoom"], tuple(var["cor"]), a, layout=layout)
        else:
            render_direto([(arq, ini - desloc, fim - desloc)], dest, layout, q, a, var["zoom"], tuple(var["cor"]))
    finally:
        a.unlink(missing_ok=True)
    arquivos = {r: dest.name for r in redes}
    principal = destino_pasta / next(iter(arquivos.values()))
    capa = destino_pasta / f"{nome}.jpg"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "1.0", "-i", str(principal), "-frames:v", "1", "-q:v", "4", "-vf", "scale=360:-2", str(capa)],
                   check=False)
    return {"arquivos": arquivos, "arquivo": principal.name, "capa": capa.name if capa.exists() else None, "palavras": palavras,
            "duracao": round(fim - ini, 1), "inicio": round(ini, 2), "fim": round(fim, 2), "variacao": var,
            "qualidade": q, "ficha": ficha(arq, principal, q), "aviso": aviso_enquadramento(arq, layout)}


def manual(s: dict, pasta_fonte: Path, trechos: list[tuple[float, float]], gancho: str, perfil: dict, destino_pasta: Path, nome: str, cfg) -> dict:
    """Modo manual (spec 47g M): o cliente escolheu os trechos; cada um é baixado (só ele) e todos viram UM corte, numa codificação só."""
    perfil = perfil or {}
    destino_pasta.mkdir(parents=True, exist_ok=True)
    q = qualidade_de(perfil)
    layout = layout_de({"tipo": "rosto"}, perfil)
    from app.motor import traduz
    partes, palavras, t0 = [], [], 0.0
    for ini, fim in sorted(trechos):
        arq, desloc = garantir_trecho(s, pasta_fonte, ini, fim, cfg, q)
        a, b = max(0.0, ini - desloc), min(fim - desloc, duracao(arq))
        if b - a < 0.5:
            continue
        partes.append((arq, a, b))
        ws = traduz.para_idioma(palavras_corte(s, pasta_fonte, arq, desloc, ini, fim), s.get("lingua"), perfil.get("idioma") or "pt", cfg, pasta_fonte)
        palavras += [{**w, "start": round(w["start"] + t0, 2), "end": round(w["end"] + t0, 2)} for w in ws if 0 <= w["start"] < b - a]
        t0 += b - a
    if not partes:
        raise RuntimeError("nenhum trecho válido")
    redes = [r for r in (perfil.get("redes") or ["tiktok"]) if r in estilo.REDES] or ["tiktok"]
    margem = "tiktok" if "tiktok" in redes or len(redes) > 1 else redes[0]
    ass = destino_pasta / f"{nome}.ass"
    ass.write_text(estilo.ass(palavras, t0, gancho or "", margem, perfil.get("arroba") or "", perfil.get("cor") or estilo.COR_PADRAO,
                              perfil.get("legenda", True), perfil.get("modelo_legenda") or "karaoke", perfil.get("posicao_titulo") or "cima",
                              q != "padrao"), encoding="utf-8")
    dest = destino_pasta / f"{nome}.mp4"
    try:
        render_direto(partes, dest, layout, q, ass)
    finally:
        ass.unlink(missing_ok=True)
    capa = destino_pasta / f"{nome}.jpg"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "1.0", "-i", str(dest), "-frames:v", "1", "-q:v", "4", "-vf", "scale=360:-2", str(capa)],
                   check=False)
    return {"arquivos": {r: dest.name for r in redes}, "arquivo": dest.name, "capa": capa.name if capa.exists() else None, "palavras": palavras,
            "duracao": round(duracao(dest), 1), "trechos": [[round(x, 2), round(y, 2)] for x, y in sorted(trechos)], "qualidade": q,
            "ficha": ficha(partes[0][0], dest, q), "aviso": aviso_enquadramento(partes[0][0], layout)}
