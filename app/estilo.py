"""Marca e redes: cada corte sai em uma versão por rede (TikTok, Instagram, YouTube Shorts), com legenda e gancho fora da área que a
interface de cada app cobre, o @ do cliente no vídeo e a cor da marca no gancho. O corte "limpo" (sem texto) fica guardado para editar.
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

W, H = 720, 1280
FONTES = Path(__file__).resolve().parent.parent / "static" / "fonts"

# Áreas seguras (em pixels de 1280 de altura): o TikTok cobre mais embaixo e à direita (botões, nome, descrição).
REDES = {
    "tiktok": {"nome": "TikTok", "leg_mv": 430, "gancho_mv": 175, "marca_mv": 112, "margem_d": 150, "margem_e": 40},
    "instagram": {"nome": "Instagram", "leg_mv": 360, "gancho_mv": 165, "marca_mv": 104, "margem_d": 90, "margem_e": 40},
    "youtube": {"nome": "YouTube Shorts", "leg_mv": 380, "gancho_mv": 165, "marca_mv": 104, "margem_d": 110, "margem_e": 40},
}
COR_PADRAO = "#ff3d6e"

# Modelos de legenda (spec 47g E2). "karaoke" é o de sempre e continua o padrão.
MODELOS_LEGENDA = {
    "karaoke": "Karaokê (a palavra falada acende)",
    "palavra": "Uma palavra por vez, grande",
    "caixa": "Caixa colorida",
    "destaque": "Palavra forte colorida",
    "minimal": "Minimalista",
}
POSICOES = ("cima", "meio", "baixo")


def cor_ass(hexa: str, alfa: str = "00") -> str:
    """#rrggbb -> &HAABBGGRR do ASS."""
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", hexa or "")
    h = (m.group(1) if m else COR_PADRAO[1:]).lower()
    return f"&H{alfa}{h[4:6]}{h[2:4]}{h[0:2]}".upper()


def tempo(t: float) -> str:
    t = max(0.0, t)
    hh, r = divmod(t, 3600)
    mm, ss = divmod(r, 60)
    return f"{int(hh)}:{int(mm):02d}:{ss:05.2f}"


def _txt(t: str) -> str:
    return t.replace("\\", "").replace("{", "(").replace("}", ")").replace("\n", " ")


def ass(palavras_rel: list[dict], dur: float, gancho: str, rede: str, arroba: str = "", cor: str = COR_PADRAO, legenda: bool = True,
        modelo: str = "karaoke", posicao: str = "cima", hd: bool = False) -> str:
    """Legenda palavra a palavra (2-3 por vez), gancho nos 3 primeiros s e o @ do cliente, com as margens da rede.
    As coordenadas são sempre de 720x1280 (PlayRes): o libass escala para o tamanho do vídeo (1080x1920 na qualidade Alta).
    `hd` liga o ScaledBorderAndShadow, para o contorno crescer junto com o texto. Padrão (karaoke, cima, hd=False) = saída de sempre."""
    r = REDES.get(rede) or REDES["instagram"]
    c = cor_ass(cor)
    modelo = modelo if modelo in MODELOS_LEGENDA else "karaoke"
    posicao = posicao if posicao in POSICOES else "cima"
    escala = "ScaledBorderAndShadow: yes\n" if hd else ""
    # gancho: em cima (de sempre), no meio, ou embaixo. Embaixo ele fica onde a legenda ficava (zona segura da rede)
    # e a legenda sobe para cima dele; antes ficava logo acima da legenda e saía igual ao "meio".
    g_alin, g_mv = {"cima": (8, r["gancho_mv"]), "meio": (5, 0), "baixo": (2, r["leg_mv"])}[posicao]
    leg_mv = r["leg_mv"] + 190 if posicao == "baixo" else r["leg_mv"]
    leg_fs, leg_borda, leg_estilo, leg_back = 58, 5, 1, "&H80000000"
    if modelo == "palavra":
        leg_fs, leg_borda = 86, 6
    elif modelo == "caixa":
        leg_fs, leg_borda, leg_estilo, leg_back = 54, 12, 3, c
    elif modelo == "minimal":
        leg_fs, leg_borda = 44, 3
    cab = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
{escala}
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Leg,Montserrat ExtraBold,{leg_fs},&H00FFFFFF,&H0000FFFF,{leg_back if modelo == "caixa" else "&H00000000"},{leg_back},1,0,0,0,100,100,0,0,{leg_estilo},{leg_borda},{0 if modelo == "caixa" else 2},2,{r['margem_e']},{r['margem_d']},{leg_mv},1
Style: Gancho,Montserrat ExtraBold,54,&H00FFFFFF,&H00FFFFFF,{c},{c},1,0,0,0,100,100,0,0,3,14,0,{g_alin},{r['margem_e'] + 20},{r['margem_d']},{g_mv},1
Style: Marca,Montserrat ExtraBold,28,&H30FFFFFF,&H30FFFFFF,&H90000000,&H00000000,1,0,0,0,100,100,0,0,1,2,0,8,{r['margem_e']},{r['margem_d']},{r['marca_mv']},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    linhas = []
    ms = int(dur * 1000)
    # barra de progresso fina no topo, na cor da marca (dá o "acabamento de motion" e segura a pessoa até o fim)
    linhas.append(f"Dialogue: 3,{tempo(0)},{tempo(dur)},Marca,,0,0,0,,{{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\1c{c}\\1a&H00&\\fscx0\\t(0,{ms},\\fscx100)}}"
                  f"m 0 0 l {W} 0 {W} 7 0 7{{\\p0}}")
    if arroba:
        linhas.append(f"Dialogue: 2,{tempo(0)},{tempo(dur)},Marca,,0,0,0,,{_txt('@' + arroba.lstrip('@'))}")
    if gancho:
        # título grande em caixa o vídeo todo: entra com um "pulo" e fica
        anim = "{\\fad(160,0)\\fscx72\\fscy72\\t(0,200,\\fscx107\\fscy107)\\t(200,320,\\fscx100\\fscy100)}"
        linhas.append(f"Dialogue: 1,{tempo(0)},{tempo(dur)},Gancho,,0,0,0,,{anim}{_txt(gancho.upper())}")
    if legenda:
        destaque = "&H0000E6FF" if cor == COR_PADRAO else c  # amarelo clássico, ou a cor da marca do cliente
        dentro = [w for w in palavras_rel if w["end"] > 0 and w["start"] < dur and str(w["word"]).strip()]
        dentro.sort(key=lambda w: w["start"])
        if modelo == "karaoke":
            linhas += _leg_karaoke(dentro, dur, destaque)
        elif modelo == "palavra":
            linhas += _leg_palavra(dentro, dur)
        else:
            linhas += _leg_grupos(dentro, dur, destaque, modelo)
    return cab + "\n".join(linhas) + "\n"


def _grupos(dentro: list[dict], maximo: int = 3, letras: int = 16):
    """Junta as palavras em grupos curtos (quebra em pontuação, pausa > 0,6 s ou texto longo). -> [(grupo, fim_do_grupo)]"""
    grupo: list[dict] = []
    for k, w in enumerate(dentro):
        grupo.append(w)
        prox = dentro[k + 1] if k + 1 < len(dentro) else None
        if len(grupo) >= maximo or re.search(r"[.!?,;:]$", w["word"]) or not prox or prox["start"] - w["end"] > 0.6 or sum(len(x["word"]) for x in grupo) > letras:
            yield grupo, (prox["start"] if prox and prox["start"] - grupo[-1]["end"] < 0.6 else grupo[-1]["end"])
            grupo = []


def _limpa(p: str) -> str:
    return re.sub(r"[.,;:]+$", "", str(p).strip().upper())


def _leg_karaoke(dentro: list[dict], dur: float, destaque: str) -> list[str]:
    """O de sempre: uma linha por palavra falada, a palavra da vez em destaque e maior; o grupo entra com um pulo."""
    linhas, ultimo_fim = [], 0.0
    for grupo, fim_grupo in _grupos(dentro):
        pal = [_limpa(x["word"]) for x in grupo]
        for j, x in enumerate(grupo):
            a = max(0.0, x["start"] if j else grupo[0]["start"], ultimo_fim)
            b = grupo[j + 1]["start"] if j + 1 < len(grupo) else fim_grupo
            b = min(dur, max(b, a + 0.12))
            ultimo_fim = b
            partes = [(f"{{\\1c{destaque}\\fscx112\\fscy112}}{_txt(p)}{{\\r}}" if i == j else _txt(p)) for i, p in enumerate(pal)]
            entrada = "{\\fscx88\\fscy88\\t(0,90,\\fscx100\\fscy100)}" if j == 0 else ""
            linhas.append(f"Dialogue: 0,{tempo(a)},{tempo(b)},Leg,,0,0,0,,{entrada}{' '.join(partes)}")
    return linhas


def _leg_palavra(dentro: list[dict], dur: float) -> list[str]:
    """Uma palavra por vez, grande, entrando com um pulo."""
    linhas, ultimo_fim = [], 0.0
    for k, w in enumerate(dentro):
        prox = dentro[k + 1] if k + 1 < len(dentro) else None
        a = max(0.0, w["start"], ultimo_fim)
        b = prox["start"] if prox and prox["start"] - w["end"] < 0.6 else w["end"]
        b = min(dur, max(b, a + 0.12))
        ultimo_fim = b
        linhas.append(f"Dialogue: 0,{tempo(a)},{tempo(b)},Leg,,0,0,0,,{{\\fscx80\\fscy80\\t(0,80,\\fscx100\\fscy100)}}{_txt(_limpa(w['word']))}")
    return linhas


def _forte(p: str) -> bool:
    """Palavra que merece cor no modelo "destaque": número ou palavra longa."""
    return bool(re.search(r"\d", p)) or len(re.sub(r"\W", "", p)) >= 7


def _leg_grupos(dentro: list[dict], dur: float, destaque: str, modelo: str) -> list[str]:
    """Grupo inteiro de uma vez: "caixa" (fundo na cor da marca), "destaque" (palavra forte colorida), "minimal" (pequeno, sem caixa alta)."""
    linhas, ultimo_fim = [], 0.0
    maximo, letras = (5, 28) if modelo == "minimal" else (3, 16)
    for grupo, fim_grupo in _grupos(dentro, maximo, letras):
        a = max(0.0, grupo[0]["start"], ultimo_fim)
        b = min(dur, max(fim_grupo, a + 0.25))
        ultimo_fim = b
        if modelo == "minimal":
            texto = _txt(" ".join(re.sub(r"[.,;:]+$", "", str(x["word"]).strip()) for x in grupo))
        elif modelo == "destaque":
            texto = " ".join(f"{{\\1c{destaque}}}{_txt(p)}{{\\r}}" if _forte(p) else _txt(p) for p in (_limpa(x["word"]) for x in grupo))
        else:
            texto = _txt(" ".join(_limpa(x["word"]) for x in grupo))
        linhas.append(f"Dialogue: 0,{tempo(a)},{tempo(b)},Leg,,0,0,0,,{{\\fad(60,0)}}{texto}")
    return linhas


def _filtro(ass_arq: Path) -> str:
    p = str(ass_arq).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    f = str(FONTES).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    return f"subtitles='{p}':fontsdir='{f}'"


def duracao(arq) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(arq)], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def versoes(limpo: Path, palavras_rel: list[dict], gancho: str, pasta: Path, base: str, perfil: dict, legenda: bool = True) -> dict:
    """Gera uma versão por rede a partir do corte limpo. Devolve {rede: nome_do_arquivo}."""
    redes = [r for r in (perfil.get("redes") or ["instagram"]) if r in REDES] or ["instagram"]
    dur = duracao(limpo)
    out = {}
    for rede in redes:
        a = pasta / f"{base}_{rede}.ass"
        a.write_text(ass(palavras_rel, dur, gancho, rede, perfil.get("arroba") or "", perfil.get("cor") or COR_PADRAO, legenda), encoding="utf-8")
        dest = pasta / f"{base}_{rede}.mp4"
        r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(limpo), "-vf", _filtro(a), "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                            "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", "-threads", "4", str(dest)], capture_output=True, text=True)
        a.unlink(missing_ok=True)
        if r.returncode != 0:
            raise RuntimeError("ffmpeg versão: " + r.stderr[-300:])
        out[rede] = dest.name
    return out


def marca_simples(video: Path, pasta: Path, base: str, perfil: dict) -> dict:
    """Para animação e clone (texto já queimado): só põe o @ do cliente, uma versão por rede."""
    return versoes(video, [], "", pasta, base, perfil, legenda=False) if perfil.get("arroba") else {r: video.name for r in (perfil.get("redes") or ["instagram"])}
