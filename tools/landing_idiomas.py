"""Gera static/en.html e static/es.html (spec 103: Viralizaí para fora do Brasil). Preço em US$, compra de 30 dias pela Cakto
(a Cakto não aceita assinatura em produto internacional); o webhook libera 32 dias de plano. Rodar: python tools/landing_idiomas.py"""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PAY = "https://pay.cakto.com.br/"
OFERTAS = {"corte": "3ef2fv6", "animacao": "jdrrpuq", "viral": "sme88wg"}  # specs/103_ofertas/viralizai_usd.json

T = {
 "en": dict(lang="en", titulo="Viralizai · Turn long videos into viral clips with AI", desc="Paste a YouTube, Twitch or Kick link and get the best moments as vertical clips with synced captions, a hook title and your @. Animations and AI videos in the same app.",
   entrar="Log in", selo="AI clips in English, Spanish or Portuguese", h1='Turn any livestream into <span class="cor">viral clips</span> on autopilot',
   lead="The AI watches the video, finds the moments people react to, and delivers ready-to-post vertical clips with captions, a hook and your @. You just post.",
   cta="See plans", cta2="How it works", prova=["Viral score 0-100", "Synced captions", "Cartoon animations", "Auto-post to TikTok"],
   faixa="CLIPS IN 2 MINUTES ✦ CAPTIONS IN YOUR LANGUAGE ✦ YOUR @ ON EVERY VIDEO ✦ POSTS BY ITSELF ✦ ",
   passos_t='3 steps. <span class="cor">Zero editing.</span>', passos=[("Paste the link", "YouTube, Twitch or Kick, or upload a video from your phone."), ("AI clips it", "It finds the peaks of chat, laughter and action, and builds each clip with captions, title and your @."), ("Post and grow", "1-minute+ clips qualify for creator reward programs. Post every day.")],
   calc_t='How much could you <span class="cor">earn?</span>', vpd="Videos per day", vw="Views per video", calc_n="Math: videos × 30 days × thousand views × ~$0.50 (typical payout per 1,000 qualified views on 1-min+ videos). It's an estimate: it depends on your views and the platform's rules.", ate="could reach", mes="per month",
   ferr_t='4 tools. <span class="cor">1 app.</span>', ferr=[("i-scissors", "Clip livestreams", "Viral score with the reason why, ready hook, captions and hashtags. 61-90 s clips to monetize."), ("i-sparkles", "Create animations", "Top 5, quiz, chat story, breaking news, narrated story. Write the idea, get it with voice."), ("i-bot", "AI video", "Dancing pets, singing objects, pranks. Free preview before you spend."), ("i-film", "Edit my video", "Your @, auto captions, top title and \"stretch to 1 min\" to qualify for payouts.")],
   idioma_t='Captions in <span class="cor">your audience\'s language</span>', idioma_p="Clipping a Brazilian or Spanish stream for an English channel? The speech is translated sentence by sentence and the captions keep the rhythm of the original voice. Choose English, Spanish or Portuguese in your style settings.",
   planos_t='Pick a plan and <span class="cor">start today</span>', planos_p="One-time payment for 30 days. No auto-renewal: buy again only if you want more. Card, PayPal and local payment methods.",
   mes_curto="/30 days", tag="MOST POPULAR", comprar="Get it now",
   planos=[("corte", "Clips", "9.90", ["30 clips a month", "Captions in EN, ES or PT", "Hook title and your @", "Editor and ready to post"]),
           ("animacao", "Clips + Animation", "14.90", ["100 clips a month", "30 narrated animations", "Everything in Clips"]),
           ("viral", "Viral", "24.90", ["200 clips + 60 animations", "Auto-posting to TikTok and Instagram", "Everything in Clips + Animation"])],
   gar_t="Days of guarantee", gar_p="Not happy? Ask for a refund within 7 days, no questions asked.", faq_t="Questions",
   faq=[("Do I need editing skills?", "No. Paste the link and get the finished video with captions, title and your @."), ("Does it work on my phone?", "It was built for phones. You can close the app: we let you know when it's ready."),
        ("Is the app in English?", "The clips, captions and titles come out in English or Spanish. Some app screens are still in Portuguese while we finish the translation; our support answers in English and Spanish."),
        ("Can I clip any streamer?", "Public videos, yes, always crediting the original channel (the ready caption already includes the credit)."), ("How do I get access after paying?", "You get an e-mail with your login link right after the payment is approved.")],
   final_t='Your next livestream becomes <span class="cor">content that pays</span>', footer="Viralizai · a <b>Rangel Tech</b> product", termos="Terms and privacy"),
 "es": dict(lang="es", titulo="Viralizai · Convierte videos largos en clips virales con IA", desc="Pega un enlace de YouTube, Twitch o Kick y recibe los mejores momentos en clips verticales con subtítulos sincronizados, título gancho y tu @. Animaciones y videos con IA en la misma app.",
   entrar="Entrar", selo="Clips con IA en español, inglés o portugués", h1='Convierte cualquier directo en <span class="cor">clips virales</span> en piloto automático',
   lead="La IA mira el video, encuentra los momentos que más reacción generan y te entrega clips verticales listos para publicar, con subtítulos, gancho y tu @. Tú solo publicas.",
   cta="Ver planes", cta2="Cómo funciona", prova=["Nota viral 0-100", "Subtítulos sincronizados", "Animaciones", "Publica solo en TikTok"],
   faixa="CLIPS EN 2 MINUTOS ✦ SUBTÍTULOS EN TU IDIOMA ✦ TU @ EN CADA VIDEO ✦ PUBLICA SOLO ✦ ",
   passos_t='3 pasos. <span class="cor">Cero edición.</span>', passos=[("Pega el enlace", "YouTube, Twitch o Kick, o sube un video desde el celular."), ("La IA corta", "Encuentra los picos de chat, risas y acción, y arma cada clip con subtítulos, título y tu @."), ("Publica y crece", "Los clips de más de 1 minuto entran en los programas que pagan por vistas. Publica todos los días.")],
   calc_t='¿Cuánto podrías <span class="cor">ganar?</span>', vpd="Videos por día", vw="Vistas por video", calc_n="Cuenta: videos × 30 días × mil vistas × ~US$ 0,50 (pago típico por mil vistas calificadas en videos de más de 1 min). Es una estimación: depende de tus vistas y de las reglas de la plataforma.", ate="podría llegar a", mes="por mes",
   ferr_t='4 herramientas. <span class="cor">1 app.</span>', ferr=[("i-scissors", "Cortar directos", "Nota viral con el porqué, gancho listo, subtítulos y hashtags. Clips de 61 a 90 s para monetizar."), ("i-sparkles", "Crear animaciones", "Top 5, quiz, chat de WhatsApp, noticia urgente, historia narrada. Escribes la idea y sale con voz."), ("i-bot", "Video con IA", "Mascotas bailando, objetos cantando, bromas. Vista previa gratis antes de gastar."), ("i-film", "Editar mi video", "Tu @, subtítulos automáticos, título arriba y \"estirar a 1 min\" para monetizar.")],
   idioma_t='Subtítulos en <span class="cor">el idioma de tu público</span>', idioma_p="¿Cortas un directo en inglés o portugués para un canal en español? La voz se traduce frase por frase y los subtítulos siguen el ritmo del original. Elige español, inglés o portugués en tu estilo.",
   planos_t='Elige y <span class="cor">empieza hoy</span>', planos_p="Pago único por 30 días. Sin renovación automática: vuelves a comprar solo si quieres. Tarjeta, PayPal, OXXO, PSE y otros medios locales.",
   mes_curto="/30 días", tag="MÁS ELEGIDO", comprar="Comprar ahora",
   planos=[("corte", "Clips", "9.90", ["30 clips al mes", "Subtítulos en ES, EN o PT", "Título gancho y tu @", "Editor y listos para publicar"]),
           ("animacao", "Clips + Animación", "14.90", ["100 clips al mes", "30 animaciones narradas", "Todo lo de Clips"]),
           ("viral", "Viral", "24.90", ["200 clips + 60 animaciones", "Publicación automática en TikTok e Instagram", "Todo lo de Clips + Animación"])],
   gar_t="Días de garantía", gar_p="¿No te gustó? Pide el reembolso en hasta 7 días, sin preguntas.", faq_t="Preguntas",
   faq=[("¿Necesito saber editar?", "No. Pegas el enlace y recibes el video listo, con subtítulos, título y tu @."), ("¿Funciona en el celular?", "Fue hecho para el celular. Puedes cerrar la app: te avisamos cuando esté listo."),
        ("¿La app está en español?", "Los clips, subtítulos y títulos salen en español o inglés. Algunas pantallas de la app aún están en portugués mientras terminamos la traducción; el soporte responde en español e inglés."),
        ("¿Puedo cortar a cualquier streamer?", "Videos públicos, sí, siempre dando crédito al canal original (el texto listo ya trae el crédito)."), ("¿Cómo recibo el acceso?", "Te llega un correo con el enlace de acceso apenas se aprueba el pago.")],
   final_t='Tu próximo directo se vuelve <span class="cor">contenido que paga</span>', footer="Viralizai · un producto de <b>Rangel Tech</b>", termos="Términos y privacidad"),
}


def pagina(t):
    tag = f'<span class="tag">{t["tag"]}</span>'
    planos = "".join(
        f'<div class="pl {"dest" if k == "animacao" else ""}">{tag if k == "animacao" else ""}<h3>{n}</h3>'
        f'<div class="p">${p.split(".")[0]}<small>.{p.split(".")[1]}</small><small>{t["mes_curto"]}</small></div><ul>{"".join(f"<li>{i}</li>" for i in itens)}</ul>'
        f'<a class="btn {"pulsa" if k == "animacao" else "sec"}" data-cakto href="{PAY}{OFERTAS[k]}">{t["comprar"]}</a></div>' for k, n, p, itens in t["planos"])
    alt = '<link rel="alternate" hreflang="pt-BR" href="https://viralizai.rangeltech.net/"><link rel="alternate" hreflang="en" href="https://viralizai.rangeltech.net/en"><link rel="alternate" hreflang="es" href="https://viralizai.rangeltech.net/es">'
    return f"""<!doctype html>
<html lang="{t['lang']}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{t['titulo']}</title><meta name="description" content="{t['desc']}">
<meta property="og:title" content="{t['titulo']}"><meta property="og:description" content="{t['desc']}"><meta property="og:image" content="/s/img/heroi.webp">{alt}
<meta name="theme-color" content="#0b0614">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/s/landing.css?v=9"><link rel="stylesheet" href="/s/icones.css?v=3">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/s/icone/favicon.svg?v=2" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
</head>
<body class="vice">
<nav class="top"><div class="logo"><i></i><span>Viraliz<b>ai</b></span></div><a class="ent" href="/entrar?entrar=1">{t['entrar']}</a></nav>
<header class="hero">
  <div class="fundo" style="background-image:url('/s/img/heroi.webp')"></div>
  <div class="c">
    <div class="selo"><i></i>{t['selo']}</div>
    <h1 class="t">{t['h1']}</h1>
    <p>{t['lead']}</p>
    <div class="bts"><a class="btn pulsa" href="#planos-sec">{t['cta']}</a><a class="btn sec" href="#como">{t['cta2']}</a></div>
    <div class="prova">{"".join(f"<span>{x}</span>" for x in t['prova'])}</div>
  </div>
</header>
<div class="faixa"><div>{t['faixa'] * 3}&nbsp;</div></div>
<section id="como"><div class="c aparece"><h2 class="t">{t['passos_t']}</h2><div class="passos">
{"".join(f'<div class="passo"><div class="n">{i + 1}</div><h3>{a}</h3><p>{b}</p></div>' for i, (a, b) in enumerate(t['passos']))}</div></div></section>
<section><div class="c aparece"><h2 class="t">{t['idioma_t']}</h2><p class="lead">{t['idioma_p']}</p></div></section>
<section><div class="c aparece"><h2 class="t">{t['calc_t']}</h2><div class="calc"><div>
  <label>{t['vpd']}: <span class="val" id="vpd-v">3</span></label><input type="range" id="vpd" min="1" max="10" value="3">
  <label style="margin-top:18px">{t['vw']}: <span class="val" id="vw-v">10k</span></label><input type="range" id="vw" min="1000" max="200000" step="1000" value="10000">
  <small>{t['calc_n']}</small></div>
  <div class="res"><div style="font-weight:800;color:var(--txt2)">{t['ate']}</div><div class="t" id="res">$450</div><div style="font-weight:800">{t['mes']}</div></div></div></div></section>
<section><div class="c aparece"><h2 class="t">{t['ferr_t']}</h2><div class="ferr">
{"".join(f'<div class="f"><div class="ic"><u-i class={ic}></u-i></div><div><h3>{a}</h3><p>{b}</p></div></div>' for ic, a, b in t['ferr'])}</div></div></section>
<section id="planos-sec"><div class="c aparece"><h2 class="t">{t['planos_t']}</h2><p class="lead">{t['planos_p']}</p><div class="planos tres">{planos}</div></div></section>
<section><div class="c aparece">
  <div class="garantia"><div class="t">7</div><div><h3 style="margin:0 0 6px;font-size:24px">{t['gar_t']}</h3><p style="margin:0;color:var(--txt2)">{t['gar_p']}</p></div></div>
  <h2 class="t">{t['faq_t']}</h2>{"".join(f"<details><summary>{p}</summary><p>{r}</p></details>" for p, r in t['faq'])}
</div></section>
<section class="final"><div class="c aparece"><h2 class="t">{t['final_t']}</h2><a class="btn pulsa" href="#planos-sec">{t['cta']}</a></div></section>
<footer><div class="c"><span>{t['footer']}</span><span><a href="/">Português</a> · <a href="/en">English</a> · <a href="/es">Español</a> · <a href="/termos">{t['termos']}</a></span></div></footer>
<div class="fixo"><a class="btn pulsa" href="#planos-sec">{t['cta']}</a></div>
<script>
(() => {{
  const $ = (s) => document.querySelector(s);
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add("ver")), {{ threshold: 0.15 }});
  document.querySelectorAll(".aparece").forEach((el) => io.observe(el));
  const calc = () => {{ const v = +$("#vpd").value, w = +$("#vw").value; $("#vpd-v").textContent = v; $("#vw-v").textContent = (w / 1000) + "k";
    $("#res").textContent = "$" + Math.round(v * 30 * (w / 1000) * 0.5).toLocaleString("{t['lang']}"); }};
  $("#vpd").oninput = $("#vw").oninput = calc; calc();
  const q = new URLSearchParams(location.search);  // UTM do anúncio vai junto para a Cakto
  document.querySelectorAll("a[data-cakto]").forEach((a) => {{ const u = new URL(a.href); q.forEach((v, k) => {{ if (k.startsWith("utm_") || k === "src") u.searchParams.set(k, v) }}); a.href = u.toString(); }});
}})();
</script>
</body>
</html>
"""


for k, t in T.items():
    (RAIZ / "static" / f"{k}.html").write_text(pagina(t), encoding="utf-8")
    print("ok", k)
