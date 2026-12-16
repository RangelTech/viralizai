/* Viralizaí: app de uma página (spec 47b). Sem framework: hash na URL = tela. */
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const tela = $("#tela");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mmss = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}h${String(m).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
let CONTA = null, PLANOS = null, sondagem = null;
const EXEMPLO = "https://www.youtube.com/watch?v=YV9u_1VzZDQ"; // live de GTA RP escolhida para o 1º corte guiado

// ---------------------------------------------------------------- API
async function api(caminho, opt = {}) {
  const o = { method: opt.method || (opt.json !== undefined || opt.body ? "POST" : "GET"), headers: {}, credentials: "same-origin" };
  if (opt.json !== undefined) { o.headers["content-type"] = "application/json"; o.body = JSON.stringify(opt.json); }
  if (opt.body) { o.body = opt.body; Object.assign(o.headers, opt.headers || {}); }
  const r = await fetch(caminho, o);
  let j = null;
  try { j = await r.json(); } catch { j = {}; }
  if (r.status === 401 && !caminho.startsWith("/api/entrar") && !caminho.startsWith("/api/cadastro")) { location.hash = "#/entrar"; throw new Error("entre na sua conta"); }
  if (r.status === 402) { const d = j.detail || {}; paywall(typeof d === "string" ? d : d.mensagem, d.plano, d.moedas); throw new Error("__paywall"); }
  if (!r.ok) { const d = j.detail; throw new Error(typeof d === "string" ? d : (d && d.mensagem) || "Não deu certo agora. Tenta de novo."); }
  return j;
}
function toast(msg, erro = false) {
  if (msg === "__paywall") return;
  const t = $("#toast"); t.textContent = msg; t.className = "toast ver" + (erro ? " erro" : "");
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = "toast"), 3200);
}
async function conta(recarregar = false) {
  if (!CONTA || recarregar) { CONTA = await api("/api/conta"); }
  $("#moedas span").textContent = CONTA.moedas;
  const n = $("#sino i"); n.textContent = CONTA.avisos; n.classList.toggle("oculto", !CONTA.avisos);
  return CONTA;
}

// ---------------------------------------------------------------- folha (paywall, criar, moedas)
function abrirFolha(html, montar) {
  $("#folha-conteudo").innerHTML = html; $("#veu").classList.add("aberto"); $("#folha").classList.add("aberta");
  if (montar) montar($("#folha-conteudo"));
}
function fecharFolha() { $("#veu").classList.remove("aberto"); $("#folha").classList.remove("aberta"); }
$("#veu").onclick = fecharFolha;

async function planos() { if (!PLANOS) PLANOS = await api("/api/planos"); return PLANOS; }
async function paywall(motivo, plano = "corte", moedas = false) {
  if (moedas) return folhaMoedas(motivo);
  const p = await planos();
  abrirFolha(`<h2 style="margin-top:0">${esc(motivo || "Escolha um plano pra continuar ")}</h2>
    <div id="pl">${p.planos.map((x) => `<div class="plano ${x.codigo === plano ? "sel" : ""}" data-c="${x.codigo}">${x.destaque ? '<span class="tag">mais escolhido</span>' : ""}
      <b>${esc(x.nome)}</b><div class="preco">R$ ${(x.lancamento || x.preco).toFixed(2).replace(".", ",")}<small>/mês${x.lancamento ? ` · <s>de R$ ${x.preco.toFixed(2).replace(".", ",")}</s>` : ""}</small></div>
      <ul>${x.itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}</div>
    <button class="btn pri bloco pulsa" id="assinar">Assinar com Pix</button>
    <p class="ajuda" style="text-align:center;margin-top:10px">Garantia de 7 dias. Cancela quando quiser.</p>`, (el) => {
    let sel = plano;
    $$(".plano", el).forEach((d) => (d.onclick = () => { sel = d.dataset.c; $$(".plano", el).forEach((x) => x.classList.toggle("sel", x === d)); }));
    $("#assinar", el).onclick = () => irCheckout(p.planos.find((x) => x.codigo === sel));
  });
}
async function folhaMoedas(motivo) {
  const p = await planos();
  abrirFolha(`<h2 style="margin-top:0">${esc(motivo || "Comprar moedas ")}</h2><p class="sub">1 moeda = 1 vídeo com IA de 10 segundos.</p>
    ${p.moedas.map((x) => `<div class="plano" data-c="${x.codigo}">${x.destaque ? `<span class="tag">${esc(x.destaque)}</span>` : ""}
      <b>${x.moedas} vídeos</b><div class="preco">R$ ${x.preco.toFixed(2).replace(".", ",")} <small>· R$ ${(x.preco / x.moedas).toFixed(2).replace(".", ",")} cada</small></div></div>`).join("")}`,
    (el) => $$(".plano", el).forEach((d) => (d.onclick = () => irCheckout(p.moedas.find((x) => x.codigo === d.dataset.c)))));
}
function irCheckout(item) {
  if (!item || !item.checkout) return toast("O pagamento abre em instantes. Tenta de novo daqui a pouco.", true);
  const u = new URL(item.checkout);
  if (CONTA) { u.searchParams.set("email", CONTA.email); if (CONTA.nome) u.searchParams.set("name", CONTA.nome); }
  location.href = u.toString();
}
function folhaCriar() {
  abrirFolha(`<h2 style="margin-top:0">O que vamos criar?</h2><div class="opcoes">
    <button class="opcao" data-h="#/cortar"><span class="ic"><u-i class=i-scissors></u-i></span><span><b>Cortar live ou vídeo</b><small>Cole um link e receba os melhores momentos</small></span><span class="tag">no plano</span></button>
    <button class="opcao" data-h="#/animacao"><span class="ic"><u-i class=i-sparkles></u-i></span><span><b>Criar animação</b><small>Escreva uma ideia, a gente anima</small></span></button>
    <button class="opcao" data-h="#/ia"><span class="ic"><u-i class=i-bot></u-i></span><span><b>Vídeo com IA</b><small>Bichos, objetos e cenas que viralizam</small></span><span class="tag"><u-i class=i-coins></u-i> 1</span></button>
    <button class="opcao" data-h="#/editar"><span class="ic"><u-i class=i-film></u-i></span><span><b>Editar meu vídeo</b><small>Suba um vídeo e deixe com sua cara</small></span><span class="tag">grátis</span></button></div>`,
    (el) => $$(".opcao", el).forEach((b) => (b.onclick = () => { fecharFolha(); location.hash = b.dataset.h; })));
}
$("#mais").onclick = folhaCriar;
$("#moedas").onclick = () => folhaMoedas();
$("#sino").onclick = async () => {
  const a = await api("/api/avisos"); CONTA.avisos = 0; conta();
  abrirFolha(`<h2 style="margin-top:0">Avisos</h2>${a.avisos.length ? a.avisos.map((x) => `<a class="opcao" href="${esc(x.link || "#/")}" style="margin-bottom:8px"><span>${esc(x.texto)}<br><small>${new Date(x.quando * 1000).toLocaleString("pt-BR")}</small></span></a>`).join("")
    : '<div class="vazio"><div class="ic"><u-i class=i-bell></u-i></div>Nada por aqui ainda.</div>'}`, (el) => $$("a", el).forEach((x) => (x.onclick = fecharFolha)));
};
$("#ajuda").onclick = () => abrirFolha(`<h2 style="margin-top:0">Precisa de ajuda?</h2>
  <details class="card" style="margin-bottom:8px"><summary><b>Como eu ganho dinheiro no TikTok?</b></summary><p class="sub">O TikTok paga por vídeos com mais de 1 minuto (programa de recompensas). Por isso o padrão aqui é "Ganhar no TikTok": cortes de 61 a 90 segundos. Poste todo dia, responda os comentários na 1ª hora.</p></details>
  <details class="card" style="margin-bottom:8px"><summary><b>Posso postar corte de live dos outros?</b></summary><p class="sub">Use só vídeos públicos e sempre dê o crédito ao canal original (a legenda pronta já vem com o crédito).</p></details>
  <details class="card" style="margin-bottom:8px"><summary><b>Funciona no celular?</b></summary><p class="sub">Sim, foi feito pra celular. Você pode fechar o app: te avisamos quando ficar pronto.</p></details>
  <a class="btn bloco" href="https://wa.me/5562999671998?text=Oi%2C%20preciso%20de%20ajuda%20no%20Viraliza%C3%AD" target="_blank" rel="noopener">Falar com uma pessoa no WhatsApp</a>`);

// ---------------------------------------------------------------- roteador
const ROTAS = [
  [/^#\/entrar$/, telaEntrar], [/^#\/bemvindo(?:\/(\d))?$/, telaBemvindo], [/^#\/?$/, telaInicio], [/^#\/criar$/, () => { telaInicio(); folhaCriar(); }],
  [/^#\/cortar$/, telaCortar], [/^#\/pedido\/(\w+)$/, telaPedido], [/^#\/manual\/(\w+)$/, telaManual], [/^#\/video\/(\w+)\/(\d+)$/, telaVideo], [/^#\/videos$/, telaVideos],
  [/^#\/vitrine$/, telaVitrine], [/^#\/animacao$/, telaAnimacao], [/^#\/ia$/, telaIA], [/^#\/editar$/, telaEditar], [/^#\/postagens$/, telaPostagens], [/^#\/contas$/, telaPostagens], [/^#\/cacador$/, telaPostagens],
  [/^#\/perfil$/, telaPerfil], [/^#\/estilo$/, telaEstilo], [/^#\/planos$/, () => { telaInicio(); paywall("Escolha seu plano "); }],
];
const ESQUELETO = `<div class="esq-tela"><div class="esqueleto" style="height:40px;width:40%"></div><div class="esqueleto" style="height:120px"></div><div class="esq-linha">${'<div class="esqueleto"></div>'.repeat(4)}</div></div>`;
function marcarMenu(r) {
  $$("[data-r]").forEach((a) => a.classList.toggle("ativo", (a.dataset.r === "inicio" && r === "#/") || r.startsWith("#/" + a.dataset.r)));
}
// menu lateral recolhível (lembra a escolha)
(() => {
  const app = $("#app"), b = $("#recolher");
  if (!b) return;
  const aplicar = (v) => { app.classList.toggle("recolhido", v); b.setAttribute("aria-label", v ? "Abrir menu" : "Recolher menu"); b.title = b.getAttribute("aria-label"); };
  try { aplicar(localStorage.getItem("menu") === "recolhido"); } catch {}
  b.onclick = () => { const v = !app.classList.contains("recolhido"); aplicar(v); try { localStorage.setItem("menu", v ? "recolhido" : "aberto"); } catch {} };
})();
// fileiras que rolam pro lado: setas no computador
function trilhos() {
  $$("#tela .rolar:not(.pilulas)").forEach((r) => {
    if (r.dataset.trilho) return; r.dataset.trilho = 1;
    const w = document.createElement("div"); w.className = "trilho"; r.parentNode.insertBefore(w, r); w.appendChild(r);
    const mk = (lado) => { const b = document.createElement("button"); b.className = "seta " + lado; b.type = "button"; b.setAttribute("aria-label", lado === "esq" ? "Voltar" : "Avançar");
      b.innerHTML = `<u-i class=i-chev${lado === "esq" ? "l" : "r"}></u-i>`; b.onclick = () => r.scrollBy({ left: (lado === "esq" ? -1 : 1) * r.clientWidth * 0.8, behavior: "smooth" }); w.appendChild(b); return b; };
    const e = mk("esq"), d = mk("dir");
    const att = () => { e.classList.toggle("some", r.scrollLeft < 8); d.classList.toggle("some", r.scrollLeft + r.clientWidth >= r.scrollWidth - 8); };
    r.addEventListener("scroll", att, { passive: true }); new ResizeObserver(att).observe(r); att();
  });
}
new MutationObserver(() => trilhos()).observe(document.getElementById("tela"), { childList: true, subtree: true });
async function rotear() {
  clearInterval(sondagem); sondagem = null; fecharFolha();
  const h = location.hash || "#/";
  const publica = h === "#/entrar", foco = publica || h.startsWith("#/bemvindo");
  $("#topo").classList.toggle("oculto", publica); $("#barra").classList.toggle("oculto", foco); $(".lateral").classList.toggle("oculto", foco);
  $("#ajuda").classList.toggle("oculto", foco);
  $("#app").classList.toggle("sem-menu", foco);
  if (!publica) {
    try { await conta(); } catch { return; }
    if (!CONTA.onboarding && !h.startsWith("#/bemvindo") && !h.startsWith("#/pedido")) { location.hash = "#/bemvindo/1"; return; }
  }
  const r = h.split("?")[0];
  marcarMenu(r);
  for (const [rx, f] of ROTAS) { const m = r.match(rx); if (m) { tela.innerHTML = ESQUELETO; window.scrollTo(0, 0); try { await f(...m.slice(1)); } catch (e) { toast(e.message, true); }
    $("#ajuda").classList.toggle("oculto", foco || !!$(".acao-fixa")); return; } }
  location.hash = "#/";
}
window.addEventListener("hashchange", rotear);

// ---------------------------------------------------------------- entrar / criar conta
function telaEntrar() {
  const q = new URLSearchParams(location.search);
  let aba = (q.get("entrar") || (() => { try { return sessionStorage.getItem("aba"); } catch { return ""; } })() === "entrar") ? "entrar" : "criar"; try { sessionStorage.removeItem("aba"); } catch {}
  const desenhar = () => {
    tela.innerHTML = `<div class="entrar"><div class="logo"><span class="gota"></span><span>Viraliz<b>aí</b></span></div>
      <div class="abas"><button data-a="criar" class="${aba === "criar" ? "sel" : ""}">Criar conta</button><button data-a="entrar" class="${aba === "entrar" ? "sel" : ""}">Entrar</button></div>
      <form id="f" novalidate>${aba === "criar" ? `
        <label class="campo">Seu nome<input class="input" name="nome" autocomplete="given-name" required></label>
        <label class="campo">E-mail<input class="input" name="email" type="email" autocomplete="email" required></label>
        <label class="campo">Senha<div class="olho"><input class="input" name="senha" type="password" minlength="8" autocomplete="new-password" required><button type="button" aria-label="Mostrar senha"><u-i class=i-eye></u-i></button></div><span class="ajuda">Pelo menos 8 letras ou números.</span></label>
        <label class="campo">WhatsApp <span class="ajuda">(opcional: pra te avisar quando o vídeo ficar pronto)</span><input class="input" name="whatsapp" inputmode="tel" placeholder="(62) 99999-9999"></label>
        <label class="check"><input type="checkbox" name="aceite" required> Aceito os <a href="/termos" target="_blank">termos e a privacidade</a></label>
        <div class="erro-txt" id="err"></div><button class="btn pri bloco">CRIAR MINHA CONTA</button>
        <p class="ajuda" style="text-align:center">Já tem conta? <a href="#" data-a="entrar">Entrar</a></p>` : `
        <label class="campo">E-mail<input class="input" name="email" type="email" autocomplete="email" required></label>
        <label class="campo">Senha<div class="olho"><input class="input" name="senha" type="password" autocomplete="current-password" required><button type="button" aria-label="Mostrar senha"><u-i class=i-eye></u-i></button></div></label>
        <div class="erro-txt" id="err"></div><button class="btn pri bloco">ENTRAR</button>
        <p class="ajuda" style="text-align:center"><a href="#" id="esqueci">Esqueci a senha</a> · <a href="#" id="por-link">Entrar por link no e-mail</a></p>`}</form></div>`;
    try { RTCaptcha.preparar(); } catch {}
    $$("[data-a]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); aba = b.dataset.a; desenhar(); }));
    $$(".olho button").forEach((b) => (b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === "password" ? "text" : "password"; }));
    const esq = $("#esqueci"); if (esq) esq.onclick = (e) => { e.preventDefault(); esqueci(); };
    const pl = $("#por-link"); if (pl) pl.onclick = (e) => { e.preventDefault(); porLink(); };
    $("#f").onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target)); d.aceite = !!d.aceite;
      const falta = aba === "criar" ? (!d.nome ? "Como você se chama?" : !/^\S+@\S+\.\S+$/.test(d.email || "") ? "Esse e-mail não parece certo." : (d.senha || "").length < 8 ? "A senha precisa de pelo menos 8 letras ou números." : !d.aceite ? "Pra criar a conta, aceite os termos." : "")
        : (!d.email || !d.senha ? "Preencha e-mail e senha." : "");
      if (falta) { $("#err").textContent = falta; return; }
      const btn = $("#f .btn.pri"); btn.disabled = true; $("#err").textContent = "";
      try {
        d.captcha = await captchaToken();
        await api(aba === "criar" ? "/api/cadastro" : "/api/entrar/senha", { json: d });
        CONTA = null; location.hash = "#/";
      } catch (er) {
        $("#err").innerHTML = esc(er.message) + (/já tem conta/.test(er.message) ? ' <a href="#" id="ir-entrar">Entrar</a>' : "");
        const ir = $("#ir-entrar"); if (ir) ir.onclick = (ev) => { ev.preventDefault(); aba = "entrar"; desenhar(); };
      } finally { btn.disabled = false; }
    };
  };
  desenhar();
  if (q.get("redefinir")) { const t = q.get("redefinir"); history.replaceState(null, "", location.pathname + location.hash); senhaNova(t); }
  else if (q.get("link") === "invalido") { history.replaceState(null, "", location.pathname + location.hash); porLink("Esse link venceu ou já foi usado. Peça outro."); }
}
let CONTA_GOOGLE = false;
const captchaToken = async () => { try { return await RTCaptcha.token(); } catch { return ""; } };
function porLink(aviso = "") {
  abrirFolha(`<h2 style="margin-top:0">Entrar por link</h2><p class="sub">Mandamos um link para o seu e-mail. Um clique e você entra, sem senha.</p>
    <form id="fl"><label class="campo">Seu e-mail<input class="input" name="email" type="email" required></label>
    <div class="erro-txt" id="errl">${esc(aviso)}</div><button class="btn pri bloco">Mandar link</button></form>`, (el) => {
    try { RTCaptcha.preparar(); } catch {}
    $("#fl", el).onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const b = $("#fl .btn", el); b.disabled = true;
      try { const j = await api("/api/entrar/link", { json: { email: d.email, captcha: await captchaToken() } }); $("#errl", el).textContent = ""; toast(j.mensagem || "Se esse e-mail tiver cadastro, enviamos o link."); fecharFolha(); }
      catch (er) { $("#errl", el).textContent = er.message; } finally { b.disabled = false; }
    };
  });
}
function senhaNova(token) {
  abrirFolha(`<h2 style="margin-top:0">Senha nova</h2><p class="sub">Escolha a senha que você vai usar para entrar.</p>
    <form id="fn"><label class="campo">Nova senha<input class="input" name="senha" type="password" minlength="8" autocomplete="new-password" required></label>
    <div class="erro-txt" id="errn"></div><button class="btn pri bloco">Salvar e entrar</button></form>`, (el) => {
    $("#fn", el).onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      try { await api("/api/senha/redefinir", { json: { token, senha: d.senha } }); fecharFolha(); CONTA = null; location.href = "/app"; }
      catch (er) { $("#errn", el).textContent = er.message; }
    };
  });
}
function esqueci() {
  abrirFolha(`<h2 style="margin-top:0">Esqueci a senha</h2><p class="sub">Mandamos um link para o seu e-mail e você cria uma senha nova.</p>
    <form id="fe"><label class="campo">Seu e-mail<input class="input" name="email" type="email" required></label>
    <div class="erro-txt" id="erre"></div><button class="btn pri bloco">Mandar link</button></form>`, (el) => {
    try { RTCaptcha.preparar(); } catch {}
    $("#fe", el).onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const b = $("#fe .btn", el); b.disabled = true;
      try { const j = await api("/api/senha/esqueci", { json: { email: d.email, captcha: await captchaToken() } }); toast(j.mensagem || "Se esse e-mail tiver cadastro, enviamos o link."); fecharFolha(); }
      catch (er) { $("#erre", el).textContent = er.message; } finally { b.disabled = false; }
    };
  });
}

// ---------------------------------------------------------------- onboarding "Meu estilo"
const MOLDURAS = { neon: "#ff2d95", fogo: "#ff6a00", rosa: "#ff3d6e", ouro: "#ffc53d", gelo: "#3dd6ff", roxo: "#9b5cff" };
async function telaBemvindo(passo = "1") {
  passo = +passo; const e = CONTA.estilo;
  const pulos = `<div class="passos">${[1, 2, 3, 4].map((i) => `<i class="${i <= passo ? "on" : ""}"></i>`).join("")}</div>`;
  const pular = `<button class="btn fantasma bloco" id="pular">Pular por agora</button>`;
  if (passo === 1) {
    tela.innerHTML = `${pulos}<h1>Onde você vai postar?</h1><p class="sub">Escolha uma ou mais.</p>
      <div class="opcoes" id="redes">${[["tiktok", "<u-i class=i-tiktok></u-i>", "TikTok"], ["instagram", "<u-i class=i-instagram></u-i>", "Instagram Reels"], ["youtube", "▶️", "YouTube Shorts"]].map(([c, i, n]) =>
        `<button class="opcao ${e.redes.includes(c) ? "sel" : ""}" data-c="${c}"><span class="ic">${i}</span><b>${n}</b></button>`).join("")}</div>
      <label class="campo" style="margin-top:16px">Seu @ (vai aparecer no vídeo)<input class="input" id="arroba" placeholder="@seuperfil" value="${esc(e.arroba ? "@" + e.arroba : "")}"></label>
      <div class="acao-fixa"><button class="btn pri bloco" id="seg">Continuar</button>${pular}</div>`;
    $$("#redes .opcao").forEach((b) => (b.onclick = () => b.classList.toggle("sel")));
    $("#seg").onclick = async () => {
      const redes = $$("#redes .sel").map((b) => b.dataset.c);
      if (!redes.length) return toast("Escolhe pelo menos uma rede", true);
      CONTA = await api("/api/estilo", { json: { redes, arroba: $("#arroba").value } }); location.hash = "#/bemvindo/2";
    };
  } else if (passo === 2) {
    tela.innerHTML = `${pulos}<h1>Escolha seu estilo</h1><p class="sub">É a cor do gancho e da legenda em todos os seus vídeos.</p>
      <div class="moldura" id="mold">${Object.entries(MOLDURAS).map(([k, c]) => `<button data-m="${k}" class="${e.moldura === k ? "sel" : ""}" style="background:linear-gradient(160deg,#111,#000)">
        <span style="background:${c};color:#000">O MELHOR CORTE <u-i class=i-flame></u-i></span><em>@${esc(e.arroba || "seuperfil")}</em></button>`).join("")}</div>
      <div class="acao-fixa"><button class="btn pri bloco" id="seg">Continuar</button>${pular}</div>`;
    let m = e.moldura;
    $$("#mold button").forEach((b) => (b.onclick = () => { m = b.dataset.m; $$("#mold button").forEach((x) => x.classList.toggle("sel", x === b)); }));
    $("#seg").onclick = async () => { CONTA = await api("/api/estilo", { json: { moldura: m } }); location.hash = "#/bemvindo/3"; };
  } else if (passo === 3) {
    tela.innerHTML = `${pulos}<h1>Quer que a gente te avise?</h1><p class="sub">Quando o vídeo ficar pronto, mandamos no seu WhatsApp. Pode fechar o app.</p>
      <label class="campo">WhatsApp<input class="input" id="zap" inputmode="tel" value="${esc(CONTA.whatsapp || "")}" placeholder="(62) 99999-9999"></label>
      <div class="acao-fixa"><button class="btn pri bloco" id="seg">Continuar</button>${pular}</div>`;
    $("#seg").onclick = async () => { if ($("#zap").value) CONTA = await api("/api/conta", { json: { whatsapp: $("#zap").value } }); location.hash = "#/bemvindo/4"; };
  } else {
    tela.innerHTML = `${pulos}<h1>Bora fazer seu 1º vídeo?</h1><p class="sub">Já colamos uma live de GTA pra você. Em uns 2 minutos sai o corte com o seu @.</p>
      <div class="card"><div class="link-info" style="margin:0;border:none;padding:0"><div style="font-size:42px"><u-i class=i-gamepad></u-i></div><div><b>Live de GTA RP</b><small><u-i class=i-check></u-i> escolhida a dedo pra viralizar</small></div></div></div>
      <div class="acao-fixa"><button class="btn pri bloco pulsa" id="seg"><u-i class=i-scissors></u-i> Fazer meu 1º corte</button><button class="btn fantasma bloco" id="depois">Quero colar outro link</button></div>`;
    const fim = async () => { CONTA = await api("/api/conta", { json: { onboarding: true } }); };
    $("#seg").onclick = async () => { await fim(); try { const p = await api("/api/cortes", { json: { url: EXEMPLO, objetivo: "tiktok", quantos: 1 } }); location.hash = "#/pedido/" + p.id; } catch (er) { toast(er.message, true); } };
    $("#depois").onclick = async () => { await fim(); location.hash = "#/cortar"; };
  }
  const p = $("#pular"); if (p) p.onclick = async () => { CONTA = await api("/api/conta", { json: { onboarding: true } }); location.hash = "#/"; };
}

// ---------------------------------------------------------------- início
async function telaInicio() {
  const c = await conta(true);
  const meta = c.plano === "teste" ? null : Math.min(c.uso.cortes, 10);
  tela.innerHTML = `<h1>Fala, ${esc((c.nome || "criador").split(" ")[0])}!</h1>
    ${c.plano === "teste" ? `<div class="dica"><span style="font-size:24px"><u-i class=i-gift></u-i></span><div><b>${c.teste_usado ? "Sua prévia grátis já foi." : "Você tem 1 corte grátis pra testar."}</b><br>
      ${c.teste_usado ? "Gostou? Assina e corta à vontade." : "Cola uma live e vê a mágica."}<br><button class="btn peq pri" style="margin-top:8px" id="ver-planos">${c.teste_usado ? "Ver planos" : "Usar meu corte grátis"}</button></div></div>`
      : `<div class="card meta"><div class="linha"><span>Meta da semana: 10 vídeos de 1 min</span><span>${meta}/10</span></div><div class="barrinha"><i style="width:${meta * 10}%"></i></div>
      <span class="ajuda">${c.plano_nome} · ${c.restam_cortes} cortes sobrando no mês</span></div>`}
    <h2>O que vamos criar hoje?</h2>
    <div class="ferramentas">
      <button class="ferr" data-h="#/cortar"><span class="ic"><u-i class=i-scissors></u-i></span><b>Cortar live</b><span>Melhores momentos com nota de viral</span></button>
      <button class="ferr" data-h="#/animacao"><span class="ic"><u-i class=i-sparkles></u-i></span><b>Animação</b><span>Escreve a ideia, a gente anima</span></button>
      <button class="ferr" data-h="#/ia"><span class="selo"><u-i class=i-coins></u-i> 1</span><span class="ic"><u-i class=i-bot></u-i></span><b>Vídeo com IA</b><span>Bichos e cenas que viralizam</span></button>
      <button class="ferr" data-h="#/editar"><span class="ic"><u-i class=i-film></u-i></span><b>Editar meu vídeo</b><span>Seu @, legenda e 1 min</span></button>
    </div>
    <div id="andamento"></div>
    <div class="secao-topo"><h2><u-i class=i-flame></u-i> Prontos pra postar agora</h2><a href="#/vitrine">Ver todos</a></div><div class="rolar" id="vit"><div class="esqueleto" style="width:150px;height:300px"></div></div>
    <div class="secao-topo"><h2>Seus últimos vídeos</h2><a href="#/videos">Ver todos</a></div><div class="grade" id="ult"></div>
    <div class="dica" style="margin-top:22px"><span style="font-size:22px"><u-i class=i-bulb></u-i></span><div><b>Dica do dia</b><br>Poste o corte de nota mais alta entre 18h e 21h e responda os comentários na 1ª hora: o TikTok entrega mais.</div></div>`;
  $$(".ferr").forEach((b) => (b.onclick = () => (location.hash = b.dataset.h)));
  const vp = $("#ver-planos"); if (vp) vp.onclick = () => (c.teste_usado ? paywall() : (location.hash = "#/cortar"));
  const [ped, vit] = await Promise.all([api("/api/pedidos"), api("/api/vitrine").catch(() => ({ secoes: [] }))]);
  if (!$("#andamento")) return; // a pessoa já mudou de tela
  const and = ped.pedidos.filter((p) => !["pronto", "erro"].includes(p.estado));
  $("#andamento").innerHTML = and.length ? `<h2>Em andamento</h2>${and.map((p) => `<a class="card" href="#/pedido/${p.id}" style="display:block;margin-bottom:10px;color:var(--txt)">
    <b>${esc(nomePedido(p))}</b><div class="ajuda" style="margin:4px 0 8px">${esc(p.etapa || "Começando")} · ${esc(p.estimativa)}</div><div class="barrinha"><i style="width:${Math.round(p.progresso * 100)}%"></i></div></a>`).join("")}` : "";
  const itens = (vit.secoes && vit.secoes[0] && vit.secoes[0].itens) || [];
  $("#vit").innerHTML = itens.length ? itens.map(cartaoVitrine).join("") : '<div class="ajuda">Os cortes prontos aparecem aqui assim que alguém cortar uma live <u-i class=i-flame></u-i></div>';
  ligarVitrine($("#vit"));
  const vids = videosDe(ped.pedidos).slice(0, 4);
  $("#ult").innerHTML = vids.length ? vids.map(cartaoVideo).join("") : `<div class="vazio" style="grid-column:1/-1"><div class="ic"><u-i class=i-film></u-i></div>Bora fazer seu 1º vídeo<br><a class="btn pri" style="margin-top:12px" href="#/cortar"><u-i class=i-scissors></u-i> Cortar uma live</a></div>`;
  if (and.length) sondagem = setInterval(() => { if (location.hash === "#/" || location.hash === "") rotear(); }, 8000);
}
const nomePedido = (p) => ({ cortes: "Cortes", vitrine: "Corte pronto", manual: "Corte manual", preparar: "Modo manual", animacao: "Animação", video_ia: "Vídeo com IA", editar: "Vídeo editado" }[p.tipo] || "Vídeo") +
  ((p.resultado && p.resultado.video && p.resultado.video.titulo) ? ": " + p.resultado.video.titulo : "");
function videosDe(pedidos) {
  const out = [];
  for (const p of pedidos) for (const c of (p.resultado && p.resultado.cortes) || []) if (c.estado === "pronto" && c.url) out.push({ ...c, pid: p.id, tipo: p.tipo, criado: p.criado });
  return out;
}
const TIPO = { cortes: "<u-i class=i-scissors></u-i> Corte", vitrine: "<u-i class=i-scissors></u-i> Corte", manual: "<u-i class=i-scissors></u-i> Manual", animacao: "<u-i class=i-sparkles></u-i> Animação", video_ia: "<u-i class=i-bot></u-i> IA", editar: "<u-i class=i-film></u-i> Editado" };
const cartaoVideo = (v) => `<a class="vcard" href="#/video/${v.pid}/${v.k}"><div class="tela">${v.capa_url ? `<img src="${v.capa_url}" alt="" loading="lazy">` : ""}
  ${v.nota ? `<span class="nota ${v.nota >= 85 ? "alta" : ""}"><u-i class=i-flame></u-i> ${v.nota}</span>` : ""}<span class="tipo">${TIPO[v.tipo] || ""}</span><span class="dur">${mmss(v.duracao)}</span></div>
  <div class="info"><b>${esc(v.gancho || v.titulo || "Vídeo")}</b></div></a>`;
const cartaoVitrine = (b) => `<div class="vcard" data-id="${b.id}"><div class="tela">${b.capa_url ? `<img src="${b.capa_url}" alt="" loading="lazy">` : ""}
  ${b.previa_url ? `<video muted playsinline loop preload="none" data-src="${b.previa_url}"></video>` : ""}
  <span class="nota ${b.nota >= 85 ? "alta" : ""}"><u-i class=i-flame></u-i> ${b.nota}</span><span class="dur">${mmss(b.duracao)}</span></div>
  <div class="info"><b>${esc(b.gancho || b.titulo)}</b><small>de: ${esc(b.canal || "canal original")}${b.usos ? ` · usado ${b.usos}×` : ""}</small></div></div>`;
function ligarVitrine(el) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { const v = e.target; if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); }), { threshold: 0.6 });
  $$("video[data-src]", el).forEach((v) => io.observe(v));
  $$(".vcard[data-id]", el).forEach((c) => (c.onclick = () => usarVitrine(c.dataset.id, c)));
}
async function usarVitrine(id, card) {
  const b = card.querySelector("b").textContent;
  abrirFolha(`<h2 style="margin-top:0">${esc(b)}</h2><div class="player" style="max-width:260px;margin-bottom:14px"><video src="/api/vitrine/${id}/previa.mp4" autoplay muted loop playsinline controls></video></div>
    <p class="ajuda">A gente coloca seu @, sua cor e uma variação pra não ficar igual ao de ninguém.</p>
    <button class="btn pri bloco" id="usar">Usar esse corte</button>`, (el) => {
    $("#usar", el).onclick = async () => { try { const p = await api(`/api/vitrine/${id}/usar`, { method: "POST" }); fecharFolha(); location.hash = "#/pedido/" + p.id; } catch (e) { toast(e.message, true); } };
  });
}

// ---------------------------------------------------------------- opções de montagem (spec 47g): qualidade, legenda, título, enquadramento
let OPCOES = null;
async function opcoesMontagem() { if (!OPCOES) OPCOES = await api("/api/cortes/modelos"); return OPCOES; }
const QUAL_TXT = { padrao: "Padrão", alta: "Alta" };
// grupo de pílulas: [[codigo, nome]], valor atual; devolve HTML (ligar com ligarPilulas)
const pilulas = (id, itens, atual) => `<div class="pilulas" id="${id}">${itens.map(([c, n]) => `<button type="button" class="pilula ${c === atual ? "sel" : ""}" data-v="${esc(c)}">${esc(n)}</button>`).join("")}</div>`;
function ligarPilulas(id, cb) { $$(`#${id} .pilula`).forEach((b) => (b.onclick = () => { $$(`#${id} .pilula`).forEach((x) => x.classList.toggle("sel", x === b)); cb(b.dataset.v); })); }
const qualidadeHTML = (o, atual) => `<div class="opcoes duas-col" id="qual">${o.qualidades.map((q) => `<button type="button" class="opcao ${q.codigo === atual ? "sel" : ""}" data-v="${q.codigo}"><span><b>${esc(q.nome)}</b><small>${esc(q.frase)}</small></span></button>`).join("")}</div>`;
function ligarQualidade(cb) { $$("#qual .opcao").forEach((b) => (b.onclick = () => { $$("#qual .opcao").forEach((x) => x.classList.toggle("sel", x === b)); cb(b.dataset.v); })); }
const legendasHTML = (o, atual, pos, cor) => `<div class="leg-grade" id="legm">${o.legendas.map((l) => `<button type="button" class="leg-op ${l.codigo === atual ? "sel" : ""}" data-v="${l.codigo}">
  <img src="/api/legenda/previa/${l.codigo}.jpg?posicao=${pos}&cor=${encodeURIComponent(cor || "")}" alt="" loading="lazy"><span>${esc(l.nome)}</span></button>`).join("")}</div>`;
function ligarLegendas(cb) { $$("#legm .leg-op").forEach((b) => (b.onclick = () => { $$("#legm .leg-op").forEach((x) => x.classList.toggle("sel", x === b)); cb(b.dataset.v); })); }
function trocarPosicaoPrevias(pos, cor) { $$("#legm img").forEach((im) => { const u = new URL(im.src, location.href); u.searchParams.set("posicao", pos); if (cor) u.searchParams.set("cor", cor); im.src = u.pathname + u.search; }); }

// ---------------------------------------------------------------- cortar
async function telaCortar() {
  let objetivo = "tiktok", quantos = CONTA.plano === "teste" ? 1 : 3, link = null, arquivo = null, qualidade = CONTA.estilo.qualidade || "padrao";
  const lim = CONTA.plano === "teste" ? 1 : CONTA.restam_cortes;
  const o = await opcoesMontagem();
  tela.innerHTML = `<h1>Cortar live ou vídeo</h1><p class="sub">Cola o link e a IA acha os melhores momentos.</p>
    <label class="campo">Cole o link<div class="grupo"><input class="input" id="url" inputmode="url" placeholder="youtube.com/… · twitch.tv/… · kick.com/…"><button class="btn" id="colar">Colar</button></div></label>
    <div id="info"></div>
    <p class="ajuda" style="margin:6px 0 18px">ou <a href="#" id="subir">subir um vídeo do celular</a><input type="file" id="arq" accept="video/*" class="oculto"></p>
    <h2>Pra que é esse corte?</h2><div class="opcoes" id="obj">
      <button class="opcao sel" data-o="tiktok"><span class="ic"><u-i class=i-money></u-i></span><span><b>Ganhar no TikTok</b><small>61 a 90 segundos (o TikTok paga vídeo de 1 min+)</small></span><span class="tag">recomendado</span></button>
      <button class="opcao" data-o="viral"><span class="ic"><u-i class=i-zap></u-i></span><span><b>Viralizar rápido</b><small>20 a 40 segundos</small></span></button>
      <button class="opcao" data-o="reels"><span class="ic"><u-i class=i-phone></u-i></span><span><b>Reels / Shorts</b><small>até 60 segundos</small></span></button></div>
    <h2>Quantos cortes?</h2><div class="pilulas" id="qtd">${[1, 3, 5, 10].map((n) => `<button class="pilula ${n === quantos ? "sel" : ""}" data-n="${n}" ${n > Math.max(1, lim) ? "data-cad=1" : ""}>${n}${n > Math.max(1, lim) ? '<span class="cad"><u-i class=i-lock></u-i></span>' : ""}</button>`).join("")}</div>
    <h2>Como você quer os cortes? <span class="ajuda">(opcional)</span></h2>
    <label class="campo"><textarea class="input" id="pedido" maxlength="300" rows="2" style="min-height:76px" placeholder="ex.: só quando ele fala de dinheiro"></textarea>
      <span class="ajuda">A IA procura no vídeo o que você pediu. Se não achar, manda os melhores momentos.</span></label>
    <div class="pilulas rolar" id="modelos">${o.modelos.map((m) => `<button type="button" class="pilula" data-t="${esc(m.texto)}">${esc(m.nome)}</button>`).join("")}</div>
    <h2>Qualidade</h2>${qualidadeHTML(o, qualidade)}
    <h2>Seu estilo</h2><div class="card" style="display:flex;align-items:center;gap:12px"><span style="width:34px;height:34px;border-radius:10px;background:${esc(CONTA.estilo.cor)}"></span>
      <div style="flex:1"><b>@${esc(CONTA.estilo.arroba || "sem @")}</b><div class="ajuda">${CONTA.estilo.redes.join(" · ")}</div></div><a class="btn peq" href="#/estilo">Trocar</a></div>
    <div class="card manual-cta"><div><b>Prefere escolher o trecho você mesmo?</b><div class="ajuda">Abre o vídeo, marca o começo e o fim (ou as frases) e a gente monta.</div></div>
      <button class="btn" id="manual" type="button"><u-i class=i-film></u-i> Escolher eu mesmo</button></div>
    <div class="acao-fixa"><button class="btn pri bloco pulsa" id="ir"><u-i class=i-scissors></u-i> Cortar agora</button></div>`;
  const url = $("#url");
  $$("#modelos .pilula").forEach((b) => (b.onclick = () => { $("#pedido").value = b.dataset.t; $$("#modelos .pilula").forEach((x) => x.classList.toggle("sel", x === b)); }));
  ligarQualidade((v) => (qualidade = v));
  $("#manual").onclick = async () => {
    const b = $("#manual"); b.disabled = true;
    try {
      let p;
      if (arquivo) { b.textContent = "Enviando o vídeo…"; p = await api(`/api/cortes/upload?manual=1`, { body: arquivo, headers: { "x-arquivo": arquivo.name } }); }
      else { if (!url.value.trim()) throw new Error("Cola o link da live ou do vídeo primeiro."); p = await api("/api/manual/preparar", { json: { url: url.value.trim() } }); }
      location.hash = (p.estado === "pronto" ? "#/manual/" : "#/pedido/") + p.id;
    } catch (e) { toast(e.message, true); b.disabled = false; b.innerHTML = "<u-i class=i-film></u-i> Escolher eu mesmo"; }
  };
  const ver = async () => {
    const v = url.value.trim(); link = null; if (!/^https?:\/\//.test(v)) { $("#info").innerHTML = ""; return; }
    $("#info").innerHTML = '<div class="esqueleto" style="height:74px;margin-top:10px"></div>';
    try {
      const i = await api("/api/link", { json: { url: v } }); link = v;
      $("#info").innerHTML = `<div class="link-info">${i.capa ? `<img src="${esc(i.capa)}" alt="">` : ""}<div><b>${esc(i.titulo)}</b><small>${esc(i.canal || "")} · ${mmss(i.duracao)} <u-i class=i-check></u-i></small></div></div>
        ${i.ao_vivo ? '<div class="dica" style="margin-top:10px"><u-i class=i-live></u-i> <div>Essa live está ao vivo agora. Manda o link quando ela terminar (o Vigia ao Vivo, que corta enquanto acontece, chega em breve).</div></div>' : ""}`;
    } catch (e) { $("#info").innerHTML = `<div class="erro-txt" style="margin-top:8px">${esc(e.message)} <a href="#" onclick="document.getElementById('arq').click();return false">Subir o vídeo</a></div>`; }
  };
  url.addEventListener("change", ver); url.addEventListener("paste", () => setTimeout(ver, 50));
  $("#colar").onclick = async () => { try { url.value = await navigator.clipboard.readText(); ver(); } catch { url.focus(); toast("Segura no campo e toca em Colar"); } };
  $("#subir").onclick = (e) => { e.preventDefault(); $("#arq").click(); };
  $("#arq").onchange = () => { arquivo = $("#arq").files[0]; if (arquivo) $("#info").innerHTML = `<div class="link-info"><div style="font-size:32px"><u-i class=i-folder></u-i></div><div><b>${esc(arquivo.name)}</b><small>${(arquivo.size / 1e6).toFixed(0)} MB <u-i class=i-check></u-i></small></div></div>`; };
  $$("#obj .opcao").forEach((b) => (b.onclick = () => { objetivo = b.dataset.o; $$("#obj .opcao").forEach((x) => x.classList.toggle("sel", x === b)); }));
  $$("#qtd .pilula").forEach((b) => (b.onclick = () => { if (b.dataset.cad) return paywall(CONTA.plano === "teste" ? "No teste grátis é 1 corte. Assina pra cortar até 10 de uma vez " : "Esse tanto de cortes passa do seu limite do mês."); quantos = +b.dataset.n; $$("#qtd .pilula").forEach((x) => x.classList.toggle("sel", x === b)); }));
  $("#ir").onclick = async () => {
    const btn = $("#ir"); btn.disabled = true;
    try {
      let p;
      if (arquivo) {
        btn.textContent = "Enviando o vídeo…";
        const qs = new URLSearchParams({ objetivo, quantos, qualidade, pedido: $("#pedido").value.trim() });
        p = await api(`/api/cortes/upload?${qs}`, { body: arquivo, headers: { "x-arquivo": arquivo.name } });
      } else {
        if (!url.value.trim()) throw new Error("Cola o link da live ou do vídeo.");
        p = await api("/api/cortes", { json: { url: url.value.trim(), objetivo, quantos, qualidade, pedido: $("#pedido").value.trim() } });
      }
      location.hash = "#/pedido/" + p.id;
    } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = " Cortar agora"; }
  };
}

// ---------------------------------------------------------------- pedido (andamento + resultado)
let festejado = {};
async function telaPedido(id) {
  const p = await api("/api/pedidos/" + id);
  if (p.tipo === "preparar" && p.estado === "pronto") { location.replace("#/manual/" + id + (location.hash.split("?")[1] ? "?" + location.hash.split("?")[1] : "")); return; }
  const res = p.resultado || {}, cortes = res.cortes || [];
  const etapas = p.tipo === "cortes" ? ["Li o vídeo", "Achei os melhores momentos", "Montando seus cortes"]
    : p.tipo === "preparar" ? ["Lendo o vídeo", "Ouvindo a fala", "Abrindo o editor"] : p.tipo === "manual" ? ["Recebi os trechos", "Baixando os trechos", "Montando seu corte"] : p.tipo === "animacao" ? ["Escrevi o roteiro", "Gravando a narração", "Animando as cenas"]
    : p.tipo === "video_ia" ? ["Entendi o pedido", "Criando seu vídeo", "Colocando seu @"] : ["Recebi o vídeo", "Editando", "Finalizando"];
  const fase = p.estado === "pronto" ? 3 : p.estado === "montando" ? 2 : p.progresso >= 0.35 ? 1 : 0;
  const prontos = cortes.filter((c) => c.estado === "pronto");
  const titulo = res.video && res.video.titulo ? res.video.titulo : res.titulo || "";
  tela.innerHTML = `<a href="#/videos" class="ajuda">← Meus vídeos</a>
    <h1>${p.estado === "pronto" ? (p.tipo === "cortes" || p.tipo === "vitrine" ? "Seus cortes <u-i class=i-flame></u-i>" : "Pronto <u-i class=i-flame></u-i>") : p.estado === "erro" ? "Não deu certo" : "Fazendo seu vídeo…"}</h1>
    ${titulo ? `<p class="sub">${esc(titulo)}${res.video && res.video.canal ? " · " + esc(res.video.canal) : ""}</p>` : ""}
    ${p.estado === "erro" ? `<div class="card"><p>${esc(p.erro)}</p><a class="btn pri" href="#/cortar">Tentar de novo</a></div>` : ""}
    ${p.estado !== "pronto" && p.estado !== "erro" ? `<div class="etapas">${etapas.map((e, i) => `<div class="etapa ${i < fase ? "feita" : i === fase ? "agora" : ""}"><span class="b">${i < fase ? "<u-i class=i-check></u-i>" : ""}</span>${e}${i === fase && p.etapa && i === 2 && /de/.test(p.etapa) ? ` · ${esc(p.etapa)}` : ""}</div>`).join("")}</div>
      <p class="ajuda"><u-i class=i-timer></u-i> ${esc(p.estimativa || "uns 2 minutinhos")}</p>
      <div class="zap"><span><u-i class=i-phone></u-i> Pode fechar, te aviso no WhatsApp${CONTA.whatsapp ? "" : " (coloca seu número no Perfil)"}</span><button class="tg ${CONTA.estilo.avisar_whatsapp && CONTA.whatsapp ? "on" : ""}" id="tgzap" aria-label="Avisar no WhatsApp"></button></div>` : ""}
    ${res.aviso ? `<div class="dica" style="margin-bottom:14px"><u-i class=i-bulb></u-i><div>${esc(res.aviso)}</div></div>` : ""}
    ${res.pedido && !res.aviso ? `<p class="ajuda" style="margin-top:-6px">Você pediu: “${esc(res.pedido)}”</p>` : ""}
    ${res.previa && prontos.length ? `<div class="dica" style="margin-bottom:14px"> <div><b>Essa é sua prévia grátis.</b> Gostou? Pra baixar, postar e cortar mais, escolhe um plano.<br><button class="btn peq pri" style="margin-top:8px" onclick="paywall('Seu 1º vídeo viral está pronto  Pra baixar e postar, escolha um plano')">Ver planos</button></div></div>` : ""}
    <div id="cortes">${cortes.map((c, i) => cartaoCorte(p, c, i === 0 && cortes.length > 1)).join("")}</div>
    ${p.estado === "pronto" && p.tipo === "cortes" && !res.previa ? `<button class="btn bloco" id="mais-cortes">Quero mais cortes dessa live</button>` : ""}
    ${p.estado === "pronto" && p.tipo === "video_ia" && cortes[0] && cortes[0].pode_refazer ? `<button class="btn bloco" id="refazer">Não ficou bom? Refazer grátis</button>` : ""}`;
  const tg = $("#tgzap"); if (tg) tg.onclick = async () => { if (!CONTA.whatsapp) return (location.hash = "#/perfil"); tg.classList.toggle("on"); CONTA = await api("/api/estilo", { json: { avisar_whatsapp: tg.classList.contains("on") } }); };
  const mc = $("#mais-cortes"); if (mc) mc.onclick = async () => { try { const n = await api(`/api/pedidos/${id}/mais`, { json: { quantos: 3 } }); location.hash = "#/pedido/" + n.id; } catch (e) { toast(e.message, true); } };
  const rf = $("#refazer"); if (rf) rf.onclick = () => toast("Abre o Vídeo com IA e gera de novo: esse refazer é grátis.");
  ligarCortes(p);
  if (prontos.length && !festejado[id] && (p.estado === "pronto" || prontos.length === 1)) { festejado[id] = 1; festa(); }
  if (!["pronto", "erro"].includes(p.estado)) sondagem = setInterval(async () => {
    const n = await api("/api/pedidos/" + id).catch(() => null);
    if (n && (n.estado !== p.estado || n.etapa !== p.etapa || JSON.stringify((n.resultado || {}).cortes || []).length !== JSON.stringify(cortes).length)) rotear();
  }, 3500);
}
function cartaoCorte(p, c, melhor) {
  if (c.estado !== "pronto") return `<div class="corte quase"><div class="tela esqueleto"></div><div><div class="topo-c">${c.estado === "erro" ? "<u-i class=i-frown></u-i>" : "<u-i class=i-hourglass></u-i>"} ${c.estado === "erro" ? "Pulei esse" : "quase lá…"}</div>
    <div class="gancho">${esc(c.gancho || "")}</div><div class="porque">${c.estado === "erro" ? esc(c.erro || "") : "Montando com o seu estilo"}</div></div></div>`;
  return `<div class="corte"><a class="tela" href="#/video/${p.id}/${c.k}">${melhor ? '<span class="melhor">Melhor</span>' : ""}<video src="${c.url}#t=1" poster="${c.capa_url || ""}" muted playsinline preload="none"></video></a>
    <div><div class="topo-c">${c.nota ? `<span class="fogo"><u-i class=i-flame></u-i> ${c.nota}</span>` : ""}<span class="ajuda">· ${mmss(c.duracao)}</span></div>
    <div class="gancho">"${esc(c.gancho || c.titulo || "")}"</div>${c.porque ? `<div class="porque">Por quê: ${esc(c.porque)}</div>` : ""}
    <div class="acoes"><a class="btn peq" href="#/video/${p.id}/${c.k}">Editar</a><button class="btn peq" data-postar="${p.id}/${c.k}">Postar</button><button class="btn peq pri" data-baixar="${c.url}">⤓ Baixar</button></div></div></div>`;
}
function ligarCortes(p) {
  $$("[data-baixar]").forEach((b) => (b.onclick = () => baixar(b.dataset.baixar)));
  $$("[data-postar]").forEach((b) => (b.onclick = () => postar(b.dataset.postar)));
  $$(".corte video").forEach((v) => { v.onmouseenter = () => v.play().catch(() => {}); v.onmouseleave = () => v.pause(); });
}
async function baixar(url) {
  const r = await fetch(url + "?baixar=1", { method: "HEAD" }).catch(() => null);
  if (r && r.status === 402) return paywall("Gostou? Pra baixar e postar, escolha um plano ", "corte");
  const a = document.createElement("a"); a.href = url + "?baixar=1"; a.download = ""; document.body.appendChild(a); a.click(); a.remove();
}
async function postar(ref) {
  const [pid, k] = ref.split("/");
  if (!CONTA.limites.postar) return abrirFolha(`<h2 style="margin-top:0">Postar sozinho é do plano Viral</h2><p class="sub">No Viral a gente posta e agenda no TikTok e no Instagram por você.</p>
    <button class="btn pri bloco" onclick="paywall('Postar sozinho é do plano Viral ','viral')">Ver plano Viral</button>
    <button class="btn bloco" style="margin-top:8px" id="eu-mesmo">Baixar e postar eu mesmo</button>`, (el) => ($("#eu-mesmo", el).onclick = () => { fecharFolha(); location.hash = "#/video/" + ref; }));
  const [pg, ped] = await Promise.all([api("/api/postagens"), api("/api/pedidos/" + pid)]);
  const c = ((ped.resultado || {}).cortes || []).find((x) => x.k === +k) || {};
  const contas = pg.contas.filter((x) => x.estado === "conectada");
  if (!contas.length) return abrirFolha(`<h2 style="margin-top:0">Conecta uma rede primeiro</h2><p class="sub">Conecta o TikTok ou o Instagram uma vez e depois é só tocar em Postar.</p>
    <a class="btn pri bloco" href="#/postagens?aba=contas">Conectar conta</a>`, (el) => $$("a", el).forEach((x) => (x.onclick = fecharFolha)));
  const leg = [c.legenda || c.titulo || "", (c.hashtags || []).join(" ")].filter(Boolean).join("\n\n");
  const amanha19 = new Date(); amanha19.setHours(19, 0, 0, 0); if (amanha19 < new Date()) amanha19.setDate(amanha19.getDate() + 1);
  const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  abrirFolha(`<h2 style="margin-top:0">Postar</h2>
    <div class="opcoes" id="pc">${contas.map((x) => `<button class="opcao sel" data-c="${x.id}"><span class="ic">${x.rede === "tiktok" ? "<u-i class=i-tiktok></u-i>" : "<u-i class=i-instagram></u-i>"}</span><span><b>${esc(x.rotulo || pg.redes[x.rede].nome)}</b><small>${esc(pg.redes[x.rede].nome)}</small></span></button>`).join("")}</div>
    <label class="campo" style="margin-top:14px">Legenda<textarea class="input" id="pl" rows="4">${esc(leg)}</textarea></label>
    <div class="pilulas" id="pq"><button class="pilula sel" data-q="agora">Agora</button><button class="pilula" data-q="agendar">Agendar</button></div>
    <label class="campo oculto" id="pqh" style="margin-top:12px">Quando<input class="input" type="datetime-local" id="pd" value="${local(amanha19)}"><span class="ajuda">Melhor horário: 19h</span></label>
    <div class="erro-txt" id="pe"></div><button class="btn pri bloco" id="pir">Postar agora <u-i class=i-send></u-i></button>`, (el) => {
    let modo = "agora";
    $$("#pc .opcao", el).forEach((b) => (b.onclick = () => b.classList.toggle("sel")));
    $$("#pq .pilula", el).forEach((b) => (b.onclick = () => { modo = b.dataset.q; $$("#pq .pilula", el).forEach((x) => x.classList.toggle("sel", x === b)); $("#pqh", el).classList.toggle("oculto", modo === "agora"); $("#pir", el).textContent = modo === "agora" ? "Postar agora " : "Agendar "; }));
    $("#pir", el).onclick = async () => {
      const ids = $$("#pc .sel", el).map((b) => +b.dataset.c);
      const quando = modo === "agora" ? 0 : new Date($("#pd", el).value).getTime() / 1000;
      try { await api("/api/posts", { json: { pedido: pid, k: +k, contas: ids, legenda: $("#pl", el).value, quando } }); fecharFolha(); toast(modo === "agora" ? "Postando… te aviso quando sair " : "Agendado "); location.hash = "#/postagens"; }
      catch (e) { $("#pe", el).textContent = e.message; }
    };
  });
}
function festa() {
  const f = document.createElement("div"); f.className = "festa";
  for (let i = 0; i < 60; i++) { const c = document.createElement("i"); c.style.left = Math.random() * 100 + "%"; c.style.background = ["#ff2d95", "#19e3ff", "#ff8a3d", "#fff"][i % 4]; c.style.animationDelay = Math.random() * 0.6 + "s"; f.appendChild(c); }
  document.body.appendChild(f); setTimeout(() => f.remove(), 2600);
}

// ---------------------------------------------------------------- detalhe do vídeo + editor simples
async function telaVideo(pid, k) {
  const p = await api("/api/pedidos/" + pid);
  const c = ((p.resultado || {}).cortes || []).find((x) => x.k === +k);
  if (!c || !c.url) { tela.innerHTML = '<div class="vazio"><div class="ic"><u-i class=i-film></u-i></div>Esse vídeo não está mais aqui.</div>'; return; }
  const leg = [c.legenda || "", (c.hashtags || []).join(" ")].filter(Boolean).join("\n\n");
  const editavel = p.tipo === "cortes" || p.tipo === "vitrine";
  const ajustavel = editavel || p.tipo === "manual";
  const o = await opcoesMontagem(), ed = { ...CONTA.estilo, qualidade: (p.entrada && p.entrada.qualidade) || CONTA.estilo.qualidade, ...(c.edicao || {}) };
  tela.innerHTML = `<a href="#/pedido/${pid}" class="ajuda">← Voltar</a><div class="duas" style="margin-top:12px">
    <div><div class="player"><video src="${c.url}" controls playsinline autoplay muted loop poster="${c.capa_url || ""}"></video></div>
      <div class="acoes3" style="max-width:420px;margin:12px auto 0"><button class="btn" id="ed-abrir">Editar</button><button class="btn" id="postar">Postar</button><button class="btn pri" id="baixar">⤓ Baixar</button></div></div>
    <div><h1 style="font-size:28px">${esc(c.gancho || c.titulo || "Seu vídeo")}</h1>
      <p class="sub">${c.nota ? `<u-i class=i-flame></u-i> ${c.nota} · ` : ""}${mmss(c.duracao)}${c.porque ? " · " + esc(c.porque) : ""}</p>
      <label class="campo">Legenda do post<div class="copiar"><textarea class="input" id="leg" rows="5">${esc(leg)}</textarea><button class="btn peq" id="copiar">Copiar</button></div></label>
      ${p.resultado.video && p.resultado.video.url ? `<p class="ajuda">Original: <a href="${esc(p.resultado.video.url)}" target="_blank" rel="noopener">${esc(p.resultado.video.canal || "ver vídeo")}</a> (dê o crédito na legenda)</p>` : ""}
      <div id="editor" class="card oculto" style="margin-top:16px"><h2 style="margin-top:0">Editar</h2>
        ${editavel ? `<label class="campo">Título no topo (gancho)<input class="input" id="g" maxlength="60" value="${esc(c.gancho || "")}"></label>
        <div class="grupo"><label class="campo" style="flex:1">Tirar do começo (s)<input class="input" id="ai" type="number" min="0" max="30" value="0"></label>
        <label class="campo" style="flex:1">Tirar do fim (s)<input class="input" id="af" type="number" min="0" max="30" value="0"></label></div>
        <label class="check"><input type="checkbox" id="lg" ${ed.legenda === false ? "" : "checked"}> Legenda ligada</label>
        <h3>Título</h3>${pilulas("pos", o.posicoes.map((x) => [x.codigo, x.nome]), ed.posicao_titulo || "cima")}
        <h3>Cor</h3><div class="pilulas" id="corx">${Object.entries(MOLDURAS).map(([k, cc]) => `<button type="button" class="pilula cor ${cc === ed.cor ? "sel" : ""}" data-v="${cc}" aria-label="${k}"><i style="background:${cc}"></i></button>`).join("")}</div>
        <h3>Legenda</h3>${legendasHTML(o, ed.modelo_legenda || "karaoke", ed.posicao_titulo || "cima", ed.cor)}
        <h3>Enquadramento</h3>${pilulas("enq", o.enquadramentos.map((x) => [x.codigo, x.nome]), ed.enquadramento || "auto")}
        <h3>Qualidade</h3>${pilulas("qed", o.qualidades.map((x) => [x.codigo, `${x.nome} · ${x.codigo === "alta" ? "1080p" : "720p"}`]), ed.qualidade || "padrao")}
        <button class="btn pri bloco" id="salvar" style="margin-top:16px">Salvar</button>` : `<p class="sub">Pra colocar legenda, título, @ ou esticar pra 1 minuto, abre no editor.</p><a class="btn pri bloco" href="#/editar?de=${pid}&k=${k}">Abrir no Editar meu vídeo</a>`}
        ${ajustavel ? `<button class="btn bloco" id="ajustar" style="margin-top:10px"><u-i class=i-scissors></u-i> Ajustar o trecho no modo manual</button>` : ""}
      </div></div></div>`;
  $("#baixar").onclick = () => baixar(c.url);
  const aj = $("#ajustar");
  if (aj) aj.onclick = async () => {
    aj.disabled = true;
    try { const n = await api("/api/manual/preparar", { json: { de: pid } }); location.hash = (n.estado === "pronto" ? "#/manual/" : "#/pedido/") + n.id + `?ajuste=${pid}.${k}`; }
    catch (e) { toast(e.message, true); aj.disabled = false; }
  };
  if (editavel) {
    ligarPilulas("pos", (v) => { ed.posicao_titulo = v; trocarPosicaoPrevias(v, ed.cor); });
    ligarPilulas("corx", (v) => { ed.cor = v; trocarPosicaoPrevias(ed.posicao_titulo || "cima", v); });
    ligarLegendas((v) => (ed.modelo_legenda = v));
    ligarPilulas("enq", (v) => (ed.enquadramento = v));
    ligarPilulas("qed", (v) => (ed.qualidade = v));
  }
  $("#postar").onclick = () => postar(`${pid}/${k}`);
  $("#copiar").onclick = async () => { try { await navigator.clipboard.writeText($("#leg").value); toast("Legenda copiada "); } catch { $("#leg").select(); } };
  $("#ed-abrir").onclick = () => { $("#editor").classList.toggle("oculto"); $("#editor").scrollIntoView({ behavior: "smooth" }); };
  const s = $("#salvar");
  if (s) s.onclick = async () => {
    s.disabled = true; s.textContent = "Preparando seu vídeo…";
    try {
      const rp = await api(`/api/pedidos/${pid}/cortes/${k}/editar`, { json: { gancho: $("#g").value, aparar_inicio: +$("#ai").value || 0, aparar_fim: +$("#af").value || 0, legenda: $("#lg").checked,
        posicao_titulo: ed.posicao_titulo, cor: ed.cor, modelo_legenda: ed.modelo_legenda, enquadramento: ed.enquadramento, qualidade: ed.qualidade } });
      const cc = (((rp || {}).resultado || {}).cortes || []).find((x) => x.k === +k) || {};
      toast(cc.aviso || "Salvo ", !!cc.aviso); rotear();
    }
    catch (e) { toast(e.message, true); s.disabled = false; s.textContent = "Salvar"; }
  };
}

// ---------------------------------------------------------------- meus vídeos
async function telaVideos() {
  const ped = await api("/api/pedidos");
  let filtro = "todos";
  const vids = videosDe(ped.pedidos);
  const and = ped.pedidos.filter((p) => !["pronto", "erro"].includes(p.estado));
  const desenhar = () => {
    const lista = vids.filter((v) => filtro === "todos" || (filtro === "cortes" ? ["cortes", "vitrine"].includes(v.tipo) : v.tipo === filtro));
    tela.innerHTML = `<h1>Meus vídeos</h1><div class="pilulas rolar" style="margin-bottom:14px">${[["todos", "Todos"], ["cortes", "Cortes"], ["animacao", "Animações"], ["video_ia", "Vídeo IA"], ["editar", "Editados"]]
      .map(([c, n]) => `<button class="pilula ${filtro === c ? "sel" : ""}" data-f="${c}">${n}</button>`).join("")}</div>
      ${and.map((p) => `<a class="card" href="#/pedido/${p.id}" style="display:block;margin-bottom:10px;color:var(--txt)"><b><u-i class=i-hourglass></u-i> ${esc(nomePedido(p))}</b><div class="ajuda">${esc(p.etapa || "Começando")}</div></a>`).join("")}
      <div class="grade">${lista.length ? lista.map(cartaoVideo).join("") : `<div class="vazio" style="grid-column:1/-1"><div class="ic"><u-i class=i-film></u-i></div>Bora fazer seu 1º vídeo<br><a class="btn pri" style="margin-top:12px" href="#/cortar"><u-i class=i-scissors></u-i> Cortar uma live</a></div>`}</div>
      <p class="ajuda" style="margin-top:16px">Seus vídeos ficam guardados por 30 dias. Baixe os que quiser guardar.</p>`;
    $$("[data-f]").forEach((b) => (b.onclick = () => { filtro = b.dataset.f; desenhar(); }));
  };
  desenhar();
}

// ---------------------------------------------------------------- vitrine
async function telaVitrine() {
  let tema = "";
  tela.innerHTML = `<h1>Prontos pra postar</h1><p class="sub">Cortes que já bombaram. Escolhe um e a gente coloca a sua cara.</p>
    <label class="campo"><input class="input" id="busca" placeholder=" Buscar (ex.: polícia, GTA, podcast)"></label>
    <div class="pilulas rolar" id="temas" style="margin-bottom:12px">${[["", "<u-i class=i-flame></u-i> Em alta"], ["gta", "<u-i class=i-gamepad></u-i> GTA"], ["podcast", "<u-i class=i-mic></u-i> Podcasts"], ["humor", "<u-i class=i-laugh></u-i> Humor"], ["futebol", "<u-i class=i-ball></u-i> Futebol"], ["games", "<u-i class=i-gamepad></u-i> Games"], ["novos", "<u-i class=i-plus></u-i> Novos"]]
      .map(([c, n]) => `<button class="pilula ${c === tema ? "sel" : ""}" data-t="${c}">${n}</button>`).join("")}</div><div id="lista"></div>`;
  const carregar = async () => {
    const q = $("#busca").value.trim();
    $("#lista").innerHTML = '<div class="grade">' + '<div class="esqueleto" style="aspect-ratio:9/16"></div>'.repeat(4) + "</div>";
    const r = await api(`/api/vitrine?tema=${encodeURIComponent(tema)}&q=${encodeURIComponent(q)}`);
    const secoes = r.secoes || [{ titulo: "", itens: r.itens }];
    const tot = secoes.reduce((a, s) => a + s.itens.length, 0);
    if (!$("#lista")) return; // a pessoa já saiu da tela
    $("#lista").innerHTML = tot ? secoes.filter((s) => s.itens.length).map((s) => `${s.titulo ? `<h2>${esc(s.titulo)}</h2>` : ""}<div class="grade">${s.itens.map(cartaoVitrine).join("")}</div>`).join("")
      : '<div class="vazio"><div class="ic"><u-i class=i-gamepad></u-i></div>Ainda não tem cortes desse tema.<br>Corte uma live e seja o 1º!<br><a class="btn pri" style="margin-top:12px" href="#/cortar"><u-i class=i-scissors></u-i> Cortar uma live</a></div>';
    ligarVitrine($("#lista"));
  };
  $$("#temas .pilula").forEach((b) => (b.onclick = () => { tema = b.dataset.t; $$("#temas .pilula").forEach((x) => x.classList.toggle("sel", x === b)); carregar(); }));
  let t; $("#busca").oninput = () => { clearTimeout(t); t = setTimeout(carregar, 400); };
  carregar();
}

// ---------------------------------------------------------------- animação
async function telaAnimacao() {
  const f = await api("/api/animacao/formatos");
  let formato = "auto", voz = "masculina", seg = 61, roteiro = null;
  const travado = CONTA.limites.animacoes_mes === 0;
  tela.innerHTML = `<h1>Criar animação</h1><p class="sub">Escreve a ideia. A gente faz o roteiro, a voz e a animação.</p>
    ${travado ? '<div class="dica" style="margin-bottom:14px"><u-i class=i-lock></u-i> <div>Animação é do plano <b>Corte + Animação</b>. Dá pra montar o roteiro e ver como fica.</div></div>' : ""}
    <label class="campo">Sobre o que é o vídeo?<textarea class="input" id="ideia" placeholder="ex.: 5 coisas que ninguém te conta sobre o GTA 6"></textarea></label>
    <div class="pilulas" id="ideias">${["curiosidade de GTA", "dica de dinheiro", "história de terror", "top 5 carros", "quiz de futebol"].map((x) => `<button class="pilula">${x}</button>`).join("")}</div>
    <h2>Escolha o visual</h2><div class="rolar" id="fmt"><button class="opcao sel" data-f="auto" style="width:170px"><span><b><u-i class=i-sparkles></u-i> Escolhe pra mim</b><small>a IA decide</small></span></button>
      ${f.formatos.map((x) => `<button class="opcao" data-f="${x.codigo}" style="width:190px"><span><b>${esc(x.nome)}</b><small>${esc(x.frase)}</small></span></button>`).join("")}</div>
    <h2>Escolha a voz</h2><div class="rolar" id="voz">${f.vozes.map((v) => `<button class="opcao ${v.codigo === voz ? "sel" : ""}" data-v="${v.codigo}" style="width:170px">
      <span><b>${esc(v.nome)}</b><small>${esc(v.descricao)}</small></span>${v.amostra ? `<span class="tag ouvir" data-a="${v.amostra}">▶ ouvir</span>` : ""}</button>`).join("")}</div>
    <h2>Duração</h2><div class="pilulas" id="dur">${[[30, "30 s"], [61, "61 s · ganhar no TikTok"], [90, "90 s"]].map(([s, n]) => `<button class="pilula ${s === seg ? "sel" : ""}" data-s="${s}">${n}</button>`).join("")}</div>
    <div id="rot"></div>
    <div class="acao-fixa"><button class="btn pri bloco pulsa" id="ir"><u-i class=i-sparkles></u-i> Ver o roteiro</button></div>`;
  $$("#ideias .pilula").forEach((b) => (b.onclick = () => ($("#ideia").value = b.textContent)));
  const sel = (id, attr, cb) => $$(`#${id} [data-${attr}]`).forEach((b) => (b.onclick = () => { $$(`#${id} [data-${attr}]`).forEach((x) => x.classList.toggle("sel", x === b)); cb(b.dataset[attr]); }));
  sel("fmt", "f", (v) => (formato = v)); sel("voz", "v", (v) => (voz = v)); sel("dur", "s", (v) => (seg = +v));
  let tocando = null;
  $$("#voz .ouvir").forEach((o) => (o.onclick = (e) => { e.stopPropagation(); if (tocando) tocando.pause(); tocando = new Audio(o.dataset.a); tocando.play().catch(() => {}); }));
  $("#ir").onclick = async () => {
    const b = $("#ir");
    if (!roteiro) {
      if ($("#ideia").value.trim().length < 6) return toast("Conta em uma frase sobre o que é o vídeo", true);
      b.disabled = true; b.textContent = "Escrevendo o roteiro…";
      try {
        roteiro = await api("/api/animacao/roteiro", { json: { ideia: $("#ideia").value, formato, segundos: seg } });
        $("#rot").innerHTML = `<h2>Roteiro (${esc(f.formatos.find((x) => x.codigo === roteiro.formato)?.nome || roteiro.formato)})</h2><div class="card">
          <b>${esc(roteiro.gancho || roteiro.titulo)}</b>${roteiro.cenas.filter((c) => c.fala).map((c, i) => `<p style="margin:10px 0 0"><span class="ajuda">Cena ${i + 1}${c.destaque ? " · " + esc(c.destaque) : ""}</span><br>${esc(c.emoji || "")} ${esc(c.fala)}</p>`).join("")}
          ${roteiro.conversa ? roteiro.conversa.mensagens.map((m) => `<p style="margin:6px 0;text-align:${m.de === "eu" ? "right" : "left"}"><span class="pilula" style="display:inline-block;min-height:0;padding:6px 12px">${esc(m.texto)}</span></p>`).join("") : ""}
          ${roteiro.quiz ? `<p><b>${esc(roteiro.quiz.pergunta)}</b><br>${roteiro.quiz.opcoes.map((o, i) => (i === roteiro.quiz.certa ? "<u-i class=i-checkc></u-i> " : "<u-i class=i-circle></u-i> ") + esc(o)).join("<br>")}</p>` : ""}</div>
          <button class="btn bloco" id="ajustar" style="margin-top:10px">Ajustar (fazer outro roteiro)</button>`;
        $("#ajustar").onclick = () => { roteiro = null; $("#rot").innerHTML = ""; $("#ir").textContent = " Ver o roteiro"; $("#ir").click(); };
        b.textContent = travado ? " Criar animação" : "Tá ótimo, criar ";
      } catch (e) { toast(e.message, true); b.textContent = " Ver o roteiro"; }
      b.disabled = false; return;
    }
    b.disabled = true;
    try { const p = await api("/api/animacao", { json: { roteiro, voz } }); location.hash = "#/pedido/" + p.id; } catch (e) { toast(e.message, true); b.disabled = false; }
  };
}

// ---------------------------------------------------------------- vídeo com IA
async function telaIA() {
  const m = await api("/api/video_ia/moldes");
  let molde = "bicho", prev = null;
  tela.innerHTML = `<h1>Vídeo com IA</h1><p class="sub">Você tem <b><u-i class=i-coins></u-i> ${CONTA.moedas}</b> ${CONTA.moedas === 1 ? "moeda" : "moedas"}. Cada vídeo de 10 s custa 1. A prévia é grátis.</p>
    <div class="rolar" id="moldes">${m.moldes.map((x) => `<button class="opcao ${x.codigo === molde ? "sel" : ""}" data-m="${x.codigo}" style="width:180px"><span><b>${esc(x.nome)}</b><small>${esc(x.dica)}</small></span></button>`).join("")}</div>
    <label class="campo" style="margin-top:16px">Me conta o que você quer ver<textarea class="input" id="ped" placeholder="${esc(m.moldes[0].exemplo)}"></textarea></label>
    <div id="pv"></div>
    <div class="acao-fixa"><button class="btn pri bloco" id="ir"><u-i class=i-eye></u-i> Ver prévia (grátis)</button></div>`;
  $$("#moldes .opcao").forEach((b) => (b.onclick = () => { molde = b.dataset.m; $$("#moldes .opcao").forEach((x) => x.classList.toggle("sel", x === b)); $("#ped").placeholder = m.moldes.find((x) => x.codigo === molde).exemplo; }));
  const gerarPrevia = async (ajuste = "") => {
    const b = $("#ir"); b.disabled = true; b.textContent = "Desenhando a cena…";
    try {
      prev = await api("/api/video_ia/previa", { json: { pedido: $("#ped").value || $("#ped").placeholder, molde, ajuste } });
      $("#pv").innerHTML = `<h2>Ficou bom?</h2>${prev.imagem_url ? `<div class="player" style="max-width:300px;aspect-ratio:2/3"><img src="${prev.imagem_url}" alt="Prévia da cena" style="width:100%;height:100%;object-fit:cover"></div>` : '<p class="ajuda">A prévia em imagem não saiu agora, mas o roteiro está pronto.</p>'}
        <div class="pilulas" style="margin-top:12px">${["mais engraçado", "outro cenário", "outra cor", "mais realista"].map((a) => `<button class="pilula" data-aj="${a}">${a}</button>`).join("")}</div>`;
      $$("[data-aj]").forEach((x) => (x.onclick = () => gerarPrevia(x.dataset.aj)));
      b.textContent = " Gerar vídeo ·  1";
    } catch (e) { toast(e.message, true); b.textContent = " Ver prévia (grátis)"; }
    b.disabled = false;
  };
  $("#ir").onclick = async () => {
    if (!prev) return gerarPrevia();
    if (CONTA.moedas < 1) return folhaMoedas("Você está sem moedas  Pega um pacote e cria na hora.");
    $("#ir").disabled = true;
    try { const p = await api("/api/video_ia", { json: { prompt: prev.prompt, imagem: prev.imagem, legenda: prev.legenda, molde } }); CONTA = null; location.hash = "#/pedido/" + p.id; }
    catch (e) { toast(e.message, true); $("#ir").disabled = false; }
  };
}

// ---------------------------------------------------------------- editar meu vídeo
async function telaEditar() {
  const q = new URLSearchParams((location.hash.split("?")[1]) || "");
  const de = q.get("de"), k = q.get("k") || "1";
  let arquivo = null;
  tela.innerHTML = `<h1>Editar meu vídeo</h1><p class="sub">Seu @, legenda automática, título no topo e "esticar pra 1 min" pra ganhar no TikTok.</p>
    ${de ? '<div class="card"><u-i class=i-check></u-i> Usando o vídeo que você escolheu</div>' : `<button class="btn bloco" id="esc"><u-i class=i-folder></u-i> Escolher vídeo do celular</button><input type="file" id="arq" accept="video/*" class="oculto"><div id="info"></div>`}
    <h2>Atalhos</h2><div class="pilulas" id="at"><button class="pilula sel" data-p="tiktok">TikTok 1 min</button><button class="pilula" data-p="reels">Reels</button><button class="pilula" data-p="leg">Só legenda</button></div>
    <label class="campo" style="margin-top:16px">Título no topo (gancho)<input class="input" id="g" maxlength="60" placeholder="ex.: ELE NÃO ESPERAVA ISSO "></label>
    <label class="check"><input type="checkbox" id="lg" checked> Legenda automática</label>
    <label class="check"><input type="checkbox" id="es" checked> Esticar pra passar de 1 minuto</label>
    <h2>Velocidade</h2><div class="pilulas" id="vel">${["0.75", "1", "1.25", "1.5"].map((v) => `<button class="pilula ${v === "1" ? "sel" : ""}" data-v="${v}">${v}×</button>`).join("")}</div>
    <div class="acao-fixa"><button class="btn pri bloco" id="ir">Salvar e preparar</button></div>`;
  let vel = "1";
  $$("#vel .pilula").forEach((b) => (b.onclick = () => { vel = b.dataset.v; $$("#vel .pilula").forEach((x) => x.classList.toggle("sel", x === b)); }));
  $$("#at .pilula").forEach((b) => (b.onclick = () => { $$("#at .pilula").forEach((x) => x.classList.toggle("sel", x === b)); $("#es").checked = b.dataset.p === "tiktok"; $("#lg").checked = true; }));
  if (!de) { $("#esc").onclick = () => $("#arq").click(); $("#arq").onchange = () => { arquivo = $("#arq").files[0]; if (arquivo) $("#info").innerHTML = `<div class="link-info"><div style="font-size:30px"><u-i class=i-film></u-i></div><div><b>${esc(arquivo.name)}</b><small>${(arquivo.size / 1e6).toFixed(0)} MB <u-i class=i-check></u-i></small></div></div>`; }; }
  $("#ir").onclick = async () => {
    if (!de && !arquivo) return toast("Escolhe um vídeo primeiro", true);
    const b = $("#ir"); b.disabled = true; b.textContent = "Enviando…";
    const qs = new URLSearchParams({ gancho: $("#g").value, legenda: $("#lg").checked ? "1" : "0", esticar: $("#es").checked ? "1" : "0", velocidade: vel, ...(de ? { de, k } : {}) });
    try { const p = await api("/api/editar?" + qs, de ? { method: "POST" } : { body: arquivo, headers: { "x-arquivo": arquivo.name } }); location.hash = "#/pedido/" + p.id; }
    catch (e) { toast(e.message, true); b.disabled = false; b.textContent = "Salvar e preparar"; }
  };
}

// ---------------------------------------------------------------- postagens
let pollLogin = null;
async function telaPostagens() {
  const q = new URLSearchParams((location.hash.split("?")[1]) || "");
  const rota = location.hash.split("?")[0];
  let aba = q.get("aba") || { "#/contas": "contas", "#/cacador": "cacador" }[rota] || "agenda";
  const d = await api("/api/postagens");
  const ESTADO = { agendado: "<u-i class=i-clock></u-i> Agendado", publicando: "<u-i class=i-hourglass></u-i> Postando", publicado: "<u-i class=i-check></u-i> Publicado", falhou: "<u-i class=i-alert></u-i> Não saiu" };
  const desenhar = () => {
    tela.innerHTML = `<h1>${{ agenda: "Agenda de posts", contas: "Contas", cacador: "Caçador" }[aba]}</h1><div class="pilulas" style="margin-bottom:16px">${[["agenda", "Agenda"], ["contas", "Contas"], ["cacador", "<u-i class=i-target></u-i> Caçador"]]
      .map(([c, n]) => `<button class="pilula ${aba === c ? "sel" : ""}" data-aba="${c}">${n}</button>`).join("")}</div><div id="corpo"></div>`;
    $$("[data-aba]").forEach((b) => (b.onclick = () => { aba = b.dataset.aba; const h = "#/" + (aba === "agenda" ? "postagens" : aba); history.replaceState(null, "", h); marcarMenu(h); desenhar(); }));
    const corpo = $("#corpo");
    if (aba === "agenda") {
      corpo.innerHTML = !d.pode_postar ? semPlano() : d.posts.length ? d.posts.map((p) => `<div class="card" style="display:flex;gap:12px;margin-bottom:10px;align-items:center">
        ${p.capa_url ? `<img src="${p.capa_url}" style="width:54px;height:96px;object-fit:cover;border-radius:8px">` : ""}
        <div style="flex:1;min-width:0"><b>${ESTADO[p.estado] || p.estado}</b> · ${p.rede === "tiktok" ? "<u-i class=i-tiktok></u-i> TikTok" : "<u-i class=i-instagram></u-i> Instagram"}${p.origem === "cacador" ? " · <u-i class=i-target></u-i> Caçador" : ""}
        <div class="ajuda">${new Date(p.quando * 1000).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${p.erro ? " · " + esc(p.erro) : ""}</div>
        <div class="ajuda" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.legenda)}</div>
        ${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">Ver post</a>` : ""}</div>
        ${p.estado === "agendado" ? `<button class="btn peq" data-cancelar="${p.id}">Cancelar</button>` : p.estado === "falhou" ? `<button class="btn peq pri" data-tentar="${p.id}">Tentar de novo</button>` : ""}</div>`).join("")
        : `<div class="vazio"><div class="ic"><u-i class=i-calendar></u-i></div>Nada agendado ainda.<br>Abre um vídeo pronto e toca em <b>Postar</b>, ou liga o <b>Caçador</b> pra postar sozinho.</div>`;
      $$("[data-cancelar]").forEach((b) => (b.onclick = async () => { await api(`/api/posts/${b.dataset.cancelar}/cancelar`, { method: "POST" }); rotear(); }));
      $$("[data-tentar]").forEach((b) => (b.onclick = async () => { await api(`/api/posts/${b.dataset.tentar}/tentar`, { method: "POST" }); rotear(); }));
    } else if (aba === "contas") {
      const EST = { conectada: ["ok", "Conectada"], caiu: ["erro", "Precisa reconectar"], conectando: ["", "Conectando…"] };
      const cartao = (rede, como) => {
        const minhas = d.contas.filter((k) => k.rede === rede);
        return `<div class="rede-card ${rede}"><div class="rede-topo"><span class="rede-ic"><u-i class=i-${rede}></u-i></span>
          <div><b>${d.redes[rede].nome}</b><small>${como}</small></div></div>
          ${minhas.map((k) => `<div class="rede-conta"><span class="ponto ${(EST[k.estado] || [""])[0]}"></span><span class="nome">${esc(k.rotulo || "Conta " + d.redes[rede].nome)}</span>
            <small>${(EST[k.estado] || ["", k.estado])[1]}</small><button class="btn peq" data-desc="${k.id}">Desconectar</button></div>`).join("")}
          <button class="btn ${minhas.some((k) => k.estado === "conectada") ? "" : "pri"} bloco" data-con="${rede}"><u-i class=i-plus></u-i> ${minhas.length ? "Conectar outra conta" : "Conectar " + d.redes[rede].nome}</button></div>`;
      };
      corpo.innerHTML = !d.pode_postar ? semPlano() : `<p class="sub" style="margin-top:-6px">Conecte uma vez. Depois o Viralizaí posta e agenda por você.</p>
        <div class="redes-grade">${cartao("tiktok", "Login pelo QR code, no app do TikTok")}${cartao("instagram", "Login com usuário e senha (e código, se tiver)")}</div>
        <p class="ajuda" style="margin-top:12px"><u-i class=i-lock></u-i> A conexão fica guardada cifrada. Sua senha não fica salva.</p>`;
      $$("[data-desc]").forEach((b) => (b.onclick = async () => { if (!confirm("Desconectar? Os posts agendados dessa conta serão cancelados.")) return; await api("/api/contas/" + b.dataset.desc, { method: "DELETE" }); rotear(); }));
      $$("[data-con]").forEach((b) => (b.onclick = () => conectarConta(b.dataset.con, d.redes[b.dataset.con])));
    } else {
      const c = d.cacador;
      corpo.innerHTML = `<div class="card"><h2 style="margin-top:0"><u-i class=i-target></u-i> Caçador: a IA busca vídeo sozinha</h2>
        <p class="sub">Todo dia, no horário que você escolher, a IA procura os vídeos mais vistos da semana sobre os seus temas, corta os melhores momentos${d.pode_postar ? " e, se você quiser, posta sozinha nas suas redes" : ""}. Nunca repete vídeo.</p>
        ${!c.pode ? '<div class="dica" style="margin-bottom:12px"><u-i class=i-lock></u-i> <div>O Caçador é do plano <b>Piloto Automático</b>.</div></div>' : ""}
        <label class="campo">Temas (separe por vírgula)<input class="input" id="ct" value="${esc((c.temas || []).join(", "))}" placeholder="ex.: gta rp, podcast de humor, futebol"></label>
        <div class="grupo"><label class="campo" style="flex:1">Horário da busca<input class="input" type="time" id="ch" value="${esc(c.hora)}"></label>
        <label class="campo" style="flex:1">Vídeos por dia<select class="input" id="cv">${[1, 2, 3, 4, 5].map((n) => `<option ${n === c.videos_dia ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
        <div class="grupo"><label class="campo" style="flex:1">Cortes por vídeo<select class="input" id="cc">${[1, 2, 3, 4, 5].map((n) => `<option ${n === c.cortes_video ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="campo" style="flex:1">Postar às<input class="input" type="time" id="chp" value="${esc(c.hora_post)}"></label></div>
        <label class="check"><input type="checkbox" id="cp" ${c.postar ? "checked" : ""}> Postar sozinho nas minhas redes conectadas</label>
        <label class="campo">Posts por dia em cada rede<select class="input" id="cpd">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === (c.posts_dia || 1) ? "selected" : ""} ${n > (c.limite_posts_dia || 1) ? "disabled" : ""}>${n}${n > (c.limite_posts_dia || 1) ? "  Piloto Automático" : ""}</option>`).join("")}</select>
          <span class="ajuda">Se o vídeo render menos cortes, posta só os que existirem. Os horários ficam espalhados a partir do "postar às".</span></label>
        <label class="check"><input type="checkbox" id="ca" ${c.ativo ? "checked" : ""}> Caçador ligado (roda todo dia no horário)</label>
        <div class="erro-txt" id="ce"></div>
        <div class="grupo"><button class="btn pri" style="flex:1" id="csalvar">Salvar</button><button class="btn" style="flex:1" id="crodar">Buscar agora</button></div></div>
        <h2>Últimas buscas</h2>${(c.rodadas || []).length ? c.rodadas.map((r) => `<div class="card" style="margin-bottom:8px"><b>${new Date(r.quando * 1000).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</b>
          <div class="ajuda">${r.erro ? "<u-i class=i-alert></u-i> " + esc(r.erro) : `Achou ${r.achados} vídeo(s), mandou cortar ${r.pedidos.length}`}</div>
          ${(r.pedidos || []).map((p) => `<a href="#/pedido/${p.id}" style="display:block;margin-top:6px"><u-i class=i-scissors></u-i> ${esc(p.titulo)} <span class="ajuda">· ${esc(p.canal)} · ${(p.views / 1000).toFixed(0)} mil views</span></a>`).join("")}</div>`).join("")
          : '<p class="ajuda">Ainda não rodou. Salva os temas e toca em "Buscar agora" pra ver funcionando.</p>'}`;
      const corpoCfg = () => ({ temas: $("#ct").value.split(",").map((x) => x.trim()).filter(Boolean), hora: $("#ch").value, videos_dia: +$("#cv").value,
        cortes_video: +$("#cc").value, hora_post: $("#chp").value, postar: $("#cp").checked, ativo: $("#ca").checked, posts_dia: +$("#cpd").value });
      $("#csalvar").onclick = async () => { try { await api("/api/cacador", { json: corpoCfg() }); toast("Caçador salvo "); rotear(); } catch (e) { $("#ce").textContent = e.message; } };
      $("#crodar").onclick = async () => {
        const b = $("#crodar"); b.disabled = true; b.textContent = "Buscando…";
        try { await api("/api/cacador", { json: { ...corpoCfg(), ativo: $("#ca").checked } }); const r = await api("/api/cacador/rodar", { method: "POST" });
          toast(r.erro ? r.erro : `Achei ${r.achados} vídeos e mandei cortar ${r.pedidos.length} `, !!r.erro); rotear(); }
        catch (e) { toast(e.message, true); b.disabled = false; b.textContent = "Buscar agora"; }
      };
    }
  };
  desenhar();
}
const semPlano = () => `<div class="vazio"><div class="ic"><u-i class=i-send></u-i></div><b>Postar sozinho é do plano Viral</b><br>A gente posta e agenda no TikTok e no Instagram por você, no melhor horário.<br>
  <button class="btn pri" style="margin-top:14px" onclick="paywall('Postar sozinho é do plano Viral ','viral')">Ver plano Viral</button><br><span class="ajuda">Enquanto isso: baixe o vídeo e poste você mesmo.</span></div>`;

function conectarConta(rede, R) {
  const qr = R.login === "qr";
  abrirFolha(`<h2 style="margin-top:0">Conectar ${esc(R.nome)}</h2><div id="lc">
    <p class="sub">${qr ? "Vamos mostrar um QR pra você ler com o app do TikTok." : "Digitado só aqui: a senha vai direto pra rede e não fica guardada."}</p>
    <form id="lf">${qr ? "" : `<label class="campo">Usuário, e-mail ou telefone<input class="input" id="lu" autocomplete="off"></label>
    <label class="campo">Senha<input class="input" id="ls" type="password" autocomplete="off"></label>`}
    <label class="check"><input type="checkbox" id="la"> Entendo que a publicação não usa a API oficial e que a rede pode pedir pra eu entrar de novo.</label>
    <div class="erro-txt" id="le"></div><button class="btn pri bloco">Continuar</button></form></div>`, (el) => {
    $("#lf", el).onsubmit = async (e) => {
      e.preventDefault();
      if (!$("#la", el).checked) return ($("#le", el).textContent = "Marque o aceite pra continuar.");
      e.target.querySelector("button").disabled = true; $("#le", el).textContent = "Entrando na rede… pode levar até um minuto.";
      try { passoLogin(await api("/api/contas", { json: { rede, aceite: true, usuario: $("#lu", el)?.value || "", senha: $("#ls", el)?.value || "" } })); }
      catch (er) { $("#le", el).textContent = er.message; e.target.querySelector("button").disabled = false; }
    };
  });
}
function passoLogin(r) {
  clearTimeout(pollLogin);
  const p = r.passo || {}, c = $("#lc"), id = r.conta;
  if (!c) return;
  const responder = async (valor) => {
    // retorno imediato do toque: a rede leva alguns segundos para reagir
    c.innerHTML = `<div class="carregando"><span class="giro"></span><h3>Enviando para a rede…</h3><p class="sub">Aguarda uns segundos. Esta tela atualiza sozinha.</p></div>`;
    try { passoLogin(await api(`/api/contas/${id}/login`, { json: { valor } })); } catch (er) { toast(er.message, true); esperar(2); }
  };
  const esperar = (s) => (pollLogin = setTimeout(async () => { try { passoLogin(await api(`/api/contas/${id}/login`)); } catch {} }, Math.max(2, s || 3) * 1000));
  if (p.tipo === "conectado") { c.innerHTML = `<h3>Conectada <u-i class=i-check></u-i></h3><p class="sub">Agora é só tocar em Postar nos seus vídeos.</p><button class="btn pri bloco" id="lok">Pronto</button>`; $("#lok").onclick = () => { fecharFolha(); rotear(); }; return; }
  if (p.tipo === "erro") { c.innerHTML = `<h3>Não conectou</h3><p class="sub">${esc(p.mensagem || "Tenta de novo.")}</p><button class="btn bloco" id="lok">Fechar</button>`; $("#lok").onclick = () => { fecharFolha(); rotear(); }; return; }
  if (p.tipo === "qr") { c.innerHTML = `<h3>Lê o QR com o app do TikTok</h3><p class="sub">${esc(p.mensagem || "")}</p><img src="${esc(p.imagem)}" alt="QR do TikTok" style="width:100%;max-width:280px;display:block;margin:12px auto;border-radius:12px;background:#fff">`; return esperar(p.espera_s); }
  if (p.tipo === "aprovar_no_celular") { c.innerHTML = `<h3>Confirma no celular</h3><p class="sub">${esc(p.mensagem || "")}</p><p class="ajuda">Esta tela atualiza sozinha.</p>`; return esperar(p.espera_s); }
  if (p.tipo === "escolha") { c.innerHTML = `<h3>Por onde receber o código?</h3><p class="sub">${esc(p.mensagem || "")}</p>${(p.opcoes || []).map((o) => `<button class="btn bloco" style="margin-top:8px" data-op="${esc(o)}">${esc(o)}</button>`).join("")}`; $$("[data-op]", c).forEach((b) => (b.onclick = () => responder(b.dataset.op))); return; }
  if (p.tipo === "captcha") { c.innerHTML = `<h3>Verificação da rede</h3><p class="sub">${esc(p.mensagem || "")}</p><img src="${esc(p.imagem)}" alt="Verificação" id="cap" style="width:100%;border-radius:12px">`;
    $("#cap").onclick = (e) => { const r2 = e.target.getBoundingClientRect(), k = e.target.naturalWidth / r2.width; responder(`${Math.round((e.clientX - r2.left) * k)},${Math.round((e.clientY - r2.top) * k)}`); }; return; }
  if (p.tipo === "codigo_2fa" || p.tipo === "codigo_email") {
    c.innerHTML = `<h3>${p.tipo === "codigo_2fa" ? "Código de verificação" : "Confirma que é você"}</h3><p class="sub">${esc(p.mensagem || "")}</p>
      <form id="cf"><input class="input" id="ccod" inputmode="numeric" autocomplete="one-time-code"><button class="btn pri bloco" style="margin-top:12px">Continuar</button></form>${p.erro ? `<div class="erro-txt">${esc(p.mensagem || "")}</div>` : ""}`;
    $("#cf").onsubmit = (e) => { e.preventDefault(); responder($("#ccod").value.trim()); }; return; }
  c.innerHTML = `<div class="carregando"><span class="giro"></span><h3>Entrando na rede…</h3><p class="sub">Pode levar até um minuto. Esta tela atualiza sozinha.</p></div>`; esperar(3);
}

// ---------------------------------------------------------------- perfil e estilo
async function telaPerfil() {
  const c = await conta(true);
  tela.innerHTML = `<h1>Perfil</h1><div class="card" style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><div style="width:56px;height:56px;border-radius:50%;background:var(--card2);display:grid;place-items:center;font-size:26px"><u-i class=i-user></u-i></div>
    <div><b>${esc(c.nome || "Sem nome")}</b><div class="ajuda">${esc(c.email)}</div></div></div>
    <div class="opcoes">
      <a class="opcao" href="#/estilo"><span class="ic"><u-i class=i-palette></u-i></span><span><b>Meu estilo</b><small>@${esc(c.estilo.arroba || "—")} · ${c.estilo.redes.join(", ")}</small></span></a>
      <button class="opcao" id="plano"><span class="ic"><u-i class=i-card></u-i></span><span><b>Plano e moedas</b><small>${esc(c.plano_nome)} · <u-i class=i-coins></u-i> ${c.moedas} · ${c.uso.cortes} cortes este mês</small></span></button>
      <a class="opcao" href="#/postagens"><span class="ic"><u-i class=i-link></u-i></span><span><b>Contas conectadas</b><small>TikTok e Instagram</small></span></a>
      <button class="opcao" id="avisos"><span class="ic"><u-i class=i-phone></u-i></span><span><b>Avisos</b><small>${c.whatsapp ? "WhatsApp " + esc(c.whatsapp) : "Coloque seu WhatsApp"}</small></span></button>
      <button class="opcao" id="ajuda2"><span class="ic"><u-i class=i-help></u-i></span><span><b>Ajuda</b><small>Perguntas e falar com uma pessoa</small></span></button>
      <a class="opcao" href="/termos" target="_blank"><span class="ic"><u-i class=i-lock></u-i></span><span><b>Dados e privacidade</b><small>Termos, seus dados</small></span></a>
      <button class="opcao" id="sair"><span class="ic"><u-i class=i-logout></u-i></span><span><b>Sair</b></span></button></div>`;
  $("#plano").onclick = () => abrirFolha(`<h2 style="margin-top:0">Plano e moedas</h2><div class="card meta"><div class="linha"><span>Plano</span><span>${esc(c.plano_nome)}</span></div>
    ${c.plano !== "teste" ? `<div class="linha"><span>Cortes no mês</span><span>${c.uso.cortes}/${c.limites.cortes_mes}</span></div><div class="barrinha"><i style="width:${Math.min(100, (100 * c.uso.cortes) / c.limites.cortes_mes)}%"></i></div>
    ${c.limites.animacoes_mes ? `<div class="linha"><span>Animações</span><span>${c.uso.animacoes}/${c.limites.animacoes_mes}</span></div>` : ""}
    <div class="linha"><span>Renova em</span><span>${new Date(c.ativo_ate * 1000).toLocaleDateString("pt-BR")}</span></div>` : ""}
    <div class="linha"><span>Moedas IA</span><span><u-i class=i-coins></u-i> ${c.moedas}</span></div></div>
    <button class="btn pri bloco" style="margin-top:12px" onclick="paywall('Trocar de plano')">Trocar plano</button><button class="btn bloco" style="margin-top:8px" onclick="folhaMoedas()">Comprar moedas</button>`);
  $("#avisos").onclick = () => abrirFolha(`<h2 style="margin-top:0">Avisos</h2><label class="campo">WhatsApp<input class="input" id="z" inputmode="tel" value="${esc(c.whatsapp)}"></label>
    <button class="btn pri bloco" id="sz">Salvar</button>`, (el) => ($("#sz", el).onclick = async () => { CONTA = await api("/api/conta", { json: { whatsapp: $("#z", el).value } }); fecharFolha(); toast("Salvo "); rotear(); }));
  $("#ajuda2").onclick = () => $("#ajuda").click();
  $("#sair").onclick = async () => { await api("/api/sair", { method: "POST" }); CONTA = null; location.hash = "#/entrar"; };
}
async function telaEstilo() {
  const e = CONTA.estilo, o = await opcoesMontagem();
  tela.innerHTML = `<a href="#/perfil" class="ajuda">← Perfil</a><h1>Meu estilo</h1><p class="sub">Vale pra todos os vídeos novos.</p>
    <label class="campo">Seu @<input class="input" id="arroba" value="${esc(e.arroba ? "@" + e.arroba : "")}"></label>
    <h2>Onde você posta</h2><div class="pilulas" id="redes">${[["tiktok", "TikTok"], ["instagram", "Instagram"], ["youtube", "YouTube Shorts"]].map(([c, n]) => `<button class="pilula ${e.redes.includes(c) ? "sel" : ""}" data-c="${c}">${n}</button>`).join("")}</div>
    <h2>Cor</h2><div class="moldura" id="mold">${Object.entries(MOLDURAS).map(([k, c]) => `<button data-m="${k}" class="${e.moldura === k ? "sel" : ""}"><span style="background:${c};color:#000">GANCHO <u-i class=i-flame></u-i></span><em>@${esc(e.arroba || "seuperfil")}</em></button>`).join("")}</div>
    <label class="check" style="margin-top:16px"><input type="checkbox" id="leg" ${e.legenda ? "checked" : ""}> Legenda palavra a palavra</label>
    <h2>Idioma da legenda e do título</h2>${pilulas("idi", [["pt", "Português"], ["en", "English"], ["es", "Español"]], e.idioma || "pt")}
    <p class="sub" style="margin-top:6px">A fala é traduzida para esse idioma, mesmo quando o vídeo original é de outro país.</p>
    <h2>Modelo de legenda</h2>${legendasHTML(o, e.modelo_legenda || "karaoke", e.posicao_titulo || "cima", e.cor)}
    <h2>Título no vídeo</h2>${pilulas("pos", o.posicoes.map((x) => [x.codigo, x.nome]), e.posicao_titulo || "cima")}
    <h2>Enquadramento</h2>${pilulas("enq", o.enquadramentos.map((x) => [x.codigo, x.nome]), e.enquadramento || "auto")}
    <h2>Qualidade de sempre</h2>${qualidadeHTML(o, e.qualidade || "padrao")}
    <div class="acao-fixa"><button class="btn pri bloco" id="salvar">Salvar estilo</button></div>`;
  const kit = { modelo_legenda: e.modelo_legenda || "karaoke", posicao_titulo: e.posicao_titulo || "cima", enquadramento: e.enquadramento || "auto", qualidade: e.qualidade || "padrao", idioma: e.idioma || "pt" };
  ligarPilulas("idi", (v) => (kit.idioma = v));
  ligarLegendas((v) => (kit.modelo_legenda = v)); ligarPilulas("pos", (v) => { kit.posicao_titulo = v; trocarPosicaoPrevias(v, e.cor); });
  ligarPilulas("enq", (v) => (kit.enquadramento = v)); ligarQualidade((v) => (kit.qualidade = v));
  let m = e.moldura;
  $$("#redes .pilula").forEach((b) => (b.onclick = () => b.classList.toggle("sel")));
  $$("#mold button").forEach((b) => (b.onclick = () => { m = b.dataset.m; $$("#mold button").forEach((x) => x.classList.toggle("sel", x === b)); }));
  $("#salvar").onclick = async () => {
    try { CONTA = await api("/api/estilo", { json: { arroba: $("#arroba").value, redes: $$("#redes .sel").map((b) => b.dataset.c), moldura: m, legenda: $("#leg").checked, ...kit } }); toast("Estilo salvo "); history.back(); }
    catch (er) { toast(er.message, true); }
  };
}

// ---------------------------------------------------------------- modo manual (spec 47g M): escolher o trecho como num editor
let YT_API = null;
function carregarYT() {
  if (YT_API) return YT_API;
  YT_API = new Promise((ok) => {
    if (window.YT && window.YT.Player) return ok(window.YT);
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(sc);
  });
  return YT_API;
}
const hms = (s) => { s = Math.max(0, s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
async function telaManual(pid) {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const p = await api("/api/pedidos/" + pid);
  if (p.estado !== "pronto") { location.replace("#/pedido/" + pid); return; }
  const chave = p.resultado.chave;
  const [d, o] = await Promise.all([api("/api/manual/dados?chave=" + encodeURIComponent(chave)), opcoesMontagem()]);
  const DUR = d.duracao || d.ondas.length || 60;
  const st = { trechos: [], sel: -1, marca: null, v0: 0, span: Math.min(DUR, 120), t: 0, enq: CONTA.estilo.enquadramento || "auto", rx: 0.5,
    qualidade: CONTA.estilo.qualidade || "padrao", modelo: CONTA.estilo.modelo_legenda || "karaoke", pos: CONTA.estilo.posicao_titulo || "cima", de: null, k: null };
  // ajuste de um corte que o cliente já tem: abre com o trecho dele marcado
  if (q.get("ajuste")) {
    const [dp, dk] = q.get("ajuste").split(".");
    try {
      const orig = await api("/api/pedidos/" + dp), c = ((orig.resultado || {}).cortes || []).find((x) => x.k === +dk);
      if (c) {
        st.de = dp; st.k = +dk;
        st.trechos = c.trechos ? c.trechos.map((x) => [x[0], x[1]]) : [[(c.origem || c).inicio ?? c.inicio, (c.origem || c).fim ?? c.fim]];
        st.trechos = st.trechos.filter((x) => x[0] != null && x[1] > x[0]); st.sel = st.trechos.length ? 0 : -1;
        st.gancho = c.gancho || "";
        // o ajuste mantém o que o corte já tinha (qualidade, legenda, título, enquadramento), não o estilo da conta
        const ed0 = c.edicao || {}, en0 = (orig.entrada || {});
        st.qualidade = ed0.qualidade || c.qualidade || en0.qualidade || st.qualidade;
        st.modelo = ed0.modelo_legenda || st.modelo; st.pos = ed0.posicao_titulo || st.pos;
        if (ed0.enquadramento) st.enq = ed0.enquadramento;
        if (ed0.recorte_x != null) st.rx = +ed0.recorte_x; if (st.trechos[0]) { st.span = Math.min(DUR, Math.max(60, (st.trechos.at(-1)[1] - st.trechos[0][0]) * 1.6)); st.v0 = Math.max(0, st.trechos[0][0] - st.span * 0.2); }
      }
    } catch {}
  }
  tela.innerHTML = `<a href="#/cortar" class="ajuda">← Voltar</a>
    <h1 style="margin-bottom:4px">Escolher o trecho</h1><p class="sub">${esc(d.titulo)}${d.canal ? " · " + esc(d.canal) : ""} · ${hms(DUR)}</p>
    <div class="man">
      <div class="man-video"><div class="man-tela" id="mtela">${d.youtube ? '<div id="ytp"></div>' : d.video_url ? `<video id="vid" src="${d.video_url}" playsinline controls preload="metadata"></video>`
        : `<div class="man-sem">${d.capa ? `<img src="${esc(d.capa)}" alt="">` : ""}<span>Sem prévia do vídeo: use as ondas do som e a transcrição.</span></div>`}
        <div class="man-recorte oculto" id="rec"><i></i></div></div>
        <div class="man-ctrl"><button class="btn peq" id="b-ini" type="button">[ Início aqui</button><button class="btn peq" id="b-fim" type="button">Fim aqui ]</button>
          <button class="btn peq" id="b-30" type="button">+ 30 s daqui</button><span class="esp"></span><span class="ajuda" id="tempo">0:00</span></div>
        <div class="man-linha"><button class="btn peq" id="zmenos" type="button" aria-label="Afastar">−</button><canvas id="tl" height="96"></canvas><button class="btn peq" id="zmais" type="button" aria-label="Aproximar">+</button></div>
        <input type="range" id="rolar" min="0" max="1000" value="0" aria-label="Rolar a linha do tempo">
        <div id="lista" class="man-trechos"></div>
      </div>
      <div class="man-lado">
        ${d.transcricao ? `<h2 style="margin-top:0">Transcrição</h2><p class="ajuda" style="margin-top:-6px">Toca na primeira e na última frase do trecho. O tempo à esquerda leva o vídeo até ali.</p>
          <input class="input" id="busca" placeholder="Buscar uma palavra"><div class="man-frases" id="frases"></div>`
          : '<div class="dica"><u-i class=i-bulb></u-i><div>Esse vídeo não tem transcrição. Marque o trecho pelo vídeo e pelas ondas do som.</div></div>'}
        <h2>Título no topo</h2><input class="input" id="g" maxlength="60" placeholder="ex.: ELE NÃO ESPERAVA ISSO" value="${esc(st.gancho || "")}">
        <h2>Enquadramento</h2>${pilulas("enq", [...o.enquadramentos.map((x) => [x.codigo, x.nome]), ["manual", "Arrastar o recorte"]], st.enq)}
        <p class="ajuda oculto" id="enq-dica">Arraste o retângulo no vídeo: é o que aparece no celular.</p>
        <h2>Legenda</h2>${legendasHTML(o, st.modelo, st.pos, CONTA.estilo.cor)}
        <h2>Título</h2>${pilulas("pos", o.posicoes.map((x) => [x.codigo, x.nome]), st.pos)}
        <h2>Qualidade</h2>${qualidadeHTML(o, st.qualidade)}
        <label class="check" style="margin-top:12px"><input type="checkbox" id="lg" ${CONTA.estilo.legenda === false ? "" : "checked"}> Legenda ligada</label>
      </div>
    </div>
    <div class="acao-fixa"><button class="btn pri bloco" id="gerar">Gerar corte</button></div>`;
  // ---- player
  let player = null;
  const agora = () => { try { return player ? (player.getCurrentTime ? player.getCurrentTime() : player.currentTime) || 0 : st.t; } catch { return st.t; } };
  const ir = (t) => { st.t = Math.max(0, Math.min(DUR, t)); try { if (player && player.seekTo) player.seekTo(st.t, true); else if (player) player.currentTime = st.t; } catch {} desenhar(); };
  if (d.youtube) carregarYT().then((YT) => { if (!$("#ytp")) return; player = new YT.Player("ytp", { videoId: d.youtube, width: "100%", height: "100%", playerVars: { playsinline: 1, rel: 0, modestbranding: 1 } }); });
  else if ($("#vid")) player = $("#vid");
  // ---- recorte arrastável (enquadramento manual)
  const rec = $("#rec"), mt = $("#mtela");
  const posRec = () => { const W = mt.clientWidth, H = mt.clientHeight, w = H * 9 / 16; rec.style.width = w + "px"; rec.style.left = Math.max(0, Math.min(W - w, st.rx * W - w / 2)) + "px"; };
  rec.onpointerdown = (e) => { e.preventDefault(); rec.setPointerCapture(e.pointerId); const W = mt.clientWidth, x0 = e.clientX, r0 = st.rx;
    rec.onpointermove = (ev) => { st.rx = Math.max(0, Math.min(1, r0 + (ev.clientX - x0) / W)); posRec(); }; rec.onpointerup = () => (rec.onpointermove = null); };
  const mostrarRec = () => { rec.classList.toggle("oculto", st.enq !== "manual"); $("#enq-dica").classList.toggle("oculto", st.enq !== "manual"); posRec(); };
  window.addEventListener("resize", posRec);
  // ---- linha do tempo
  const cv = $("#tl"), cx = cv.getContext("2d"), frases = d.frases || [];
  const snap = (t, lado) => { let m = null, dm = 1.6; for (const f of frases) { const x = lado === "ini" ? f.a : f.b; const dd = Math.abs(x - t); if (dd < dm) { dm = dd; m = x; } } return m == null ? t : m; };
  const px = (t) => ((t - st.v0) / st.span) * cv.clientWidth, tt = (x) => st.v0 + (x / cv.clientWidth) * st.span;
  function desenhar() {
    const W = cv.clientWidth, H = 96, r = devicePixelRatio || 1;
    if (cv.width !== Math.round(W * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
    cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, W, H);
    cx.fillStyle = "#170d26"; cx.fillRect(0, 0, W, H);
    // trechos
    st.trechos.forEach(([a, b], i) => { const x1 = px(a), x2 = px(b); if (x2 < 0 || x1 > W) return; cx.fillStyle = i === st.sel ? "rgba(255,45,149,.38)" : "rgba(255,45,149,.2)"; cx.fillRect(x1, 0, x2 - x1, H); });
    // ondas (1 valor por segundo)
    const ond = d.ondas, passo = Math.max(1, Math.floor(st.span / W));
    cx.fillStyle = "#8a74a3";
    for (let x = 0; x < W; x += 2) { const s0 = Math.floor(tt(x)); if (s0 < 0 || s0 >= ond.length) continue; let v = 0; for (let k = 0; k < passo; k++) v = Math.max(v, ond[s0 + k] || 0); const h = 6 + v * (H - 30); cx.fillRect(x, (H - h) / 2, 1.5, h); }
    // alças por cima das ondas (senão o cliente não vê onde arrastar)
    st.trechos.forEach(([a, b]) => { const x1 = px(a), x2 = px(b); if (x2 < 0 || x1 > W) return;
      cx.fillStyle = "#ff2d95"; cx.fillRect(x1 - 2, 0, 4, H); cx.fillRect(x2 - 2, 0, 4, H); cx.fillRect(x1 - 7, H / 2 - 14, 14, 28); cx.fillRect(x2 - 7, H / 2 - 14, 14, 28);
      cx.fillStyle = "#fff"; cx.fillRect(x1 - 1, H / 2 - 8, 2, 16); cx.fillRect(x2 - 1, H / 2 - 8, 2, 16); });
    // régua
    cx.fillStyle = "#c9b6dc"; cx.font = "11px Inter, sans-serif"; const marca = [1, 5, 10, 30, 60, 300, 600, 1800, 3600].find((m) => st.span / m <= 8) || 3600;
    for (let t = Math.ceil(st.v0 / marca) * marca; t <= st.v0 + st.span; t += marca) { const x = px(t); cx.fillRect(x, H - 10, 1, 10); cx.fillText(hms(t), x + 3, H - 2); }
    if (st.marca != null) { cx.fillStyle = "#19e3ff"; cx.fillRect(px(st.marca) - 1, 0, 2, H); }
    cx.fillStyle = "#fff"; cx.fillRect(px(st.t) - 1, 0, 2, H);
    $("#rolar").value = DUR > st.span ? Math.round((st.v0 / (DUR - st.span)) * 1000) : 0;
    $("#tempo").textContent = hms(st.t) + " / " + hms(DUR);
  }
  function lista() {
    const tot = st.trechos.reduce((a, [x, y]) => a + (y - x), 0);
    $("#lista").innerHTML = st.trechos.length ? st.trechos.map(([a, b], i) => `<button type="button" class="pilula ${i === st.sel ? "sel" : ""}" data-i="${i}">${hms(a)}–${hms(b)} · ${Math.round(b - a)} s</button>`).join("")
      + `<button type="button" class="pilula" id="tirar" ${st.sel < 0 ? "disabled" : ""}>Remover</button><span class="ajuda ${tot < 5 || tot > 180 ? "erro-txt" : ""}">Total ${Math.round(tot)} s ${tot < 5 ? "(mínimo 5 s)" : tot > 180 ? "(máximo 3 min)" : ""}</span>`
      : '<span class="ajuda">Nenhum trecho ainda. Toque em "[ Início aqui" e depois em "Fim aqui ]", ou marque as frases na transcrição.</span>';
    $$("#lista [data-i]").forEach((b) => (b.onclick = () => { st.sel = +b.dataset.i; ir(st.trechos[st.sel][0]); lista(); }));
    const t = $("#tirar"); if (t) t.onclick = () => { if (st.sel >= 0) { st.trechos.splice(st.sel, 1); st.sel = -1; lista(); desenhar(); } };
    desenhar();
  }
  const juntar = () => { st.trechos.sort((x, y) => x[0] - y[0]); const out = []; for (const t of st.trechos) { if (out.length && t[0] <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], t[1]); else out.push(t); } st.trechos = out; };
  const novo = (a, b) => { a = snap(Math.max(0, a), "ini"); b = snap(Math.min(DUR, b), "fim"); if (b - a < 1) return toast("O trecho ficou curto demais", true); st.trechos.push([a, b]); juntar(); st.sel = st.trechos.findIndex((x) => x[0] <= a && x[1] >= b);
    // leva a linha do tempo e o vídeo até o trecho novo (quem marcou pela transcrição não estava vendo esse ponto)
    if (a < st.v0 || b > st.v0 + st.span) { st.span = Math.min(DUR, Math.max(st.span, (b - a) * 2)); st.v0 = Math.max(0, Math.min(DUR - st.span, a - (st.span - (b - a)) / 2)); }
    ir(a); lista(); };
  $("#b-ini").onclick = () => { st.marca = agora(); desenhar(); toast("Início marcado. Agora toque em Fim aqui."); };
  $("#b-fim").onclick = () => { const t = agora(); if (st.marca == null) return toast("Marque o início primeiro", true); const [a, b] = [Math.min(st.marca, t), Math.max(st.marca, t)]; st.marca = null; novo(a, b); };
  $("#b-30").onclick = () => { const t = agora(); novo(t, t + 30); };
  // zoom e rolagem
  const zoom = (f) => { const c = st.v0 + st.span / 2; st.span = Math.max(10, Math.min(DUR, st.span * f)); st.v0 = Math.max(0, Math.min(DUR - st.span, c - st.span / 2)); desenhar(); };
  $("#zmenos").onclick = () => zoom(2); $("#zmais").onclick = () => zoom(0.5);
  $("#rolar").oninput = (e) => { st.v0 = (DUR - st.span) * (+e.target.value / 1000); desenhar(); };
  cv.onwheel = (e) => { e.preventDefault(); if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoom(e.deltaY > 0 ? 1.25 : 0.8); else { st.v0 = Math.max(0, Math.min(DUR - st.span, st.v0 + (e.deltaX / cv.clientWidth) * st.span)); desenhar(); } };
  // arrastar: alça do trecho muda a borda; no vazio rola; toque rápido leva o vídeo até ali
  cv.onpointerdown = (e) => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left; cv.setPointerCapture(e.pointerId);
    let alvo = null;
    st.trechos.forEach(([a, b], i) => { if (Math.abs(px(a) - x) < 14) alvo = { i, lado: 0 }; else if (Math.abs(px(b) - x) < 14) alvo = { i, lado: 1 }; });
    const x0 = x, v00 = st.v0; let mexeu = false;
    cv.onpointermove = (ev) => { const xx = ev.clientX - r.left; if (Math.abs(xx - x0) > 4) mexeu = true;
      if (alvo) { const tr = st.trechos[alvo.i]; tr[alvo.lado] = Math.max(0, Math.min(DUR, tt(xx))); if (tr[1] - tr[0] < 1) tr[alvo.lado] = tr[1 - alvo.lado] + (alvo.lado ? 1 : -1); st.sel = alvo.i; desenhar(); }
      else { st.v0 = Math.max(0, Math.min(DUR - st.span, v00 - ((xx - x0) / cv.clientWidth) * st.span)); desenhar(); } };
    cv.onpointerup = (ev) => { cv.onpointermove = null;
      if (alvo) { const tr = st.trechos[alvo.i]; tr[alvo.lado] = snap(tr[alvo.lado], alvo.lado ? "fim" : "ini"); juntar(); lista(); ir(tr[0]); }
      else if (!mexeu) { const t = tt(ev.clientX - r.left), i = st.trechos.findIndex(([a, b]) => t >= a && t <= b); st.sel = i; ir(t); lista(); } };
  };
  // transcrição: 1º toque = começo, 2º toque = fim
  let fIni = null;
  const pintarFrases = (filtro = "") => {
    const el = $("#frases"); if (!el) return;
    const f = filtro.trim().toLowerCase();
    el.innerHTML = frases.map((x, i) => (!f || x.t.toLowerCase().includes(f)) ? `<div class="fr ${fIni === i ? "ini" : ""} ${st.trechos.some(([a, b]) => x.a >= a - 0.3 && x.b <= b + 0.3) ? "dentro" : ""}" data-i="${i}">
      <button type="button" class="ir" data-t="${x.a}">${hms(x.a)}</button><span>${esc(x.t)}</span></div>` : "").join("") || '<p class="ajuda">Nada encontrado.</p>';
    $$("#frases .ir").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); ir(+b.dataset.t); }));
    $$("#frases .fr").forEach((b) => (b.onclick = () => { const i = +b.dataset.i;
      if (fIni == null) { fIni = i; toast("Agora toque na última frase do trecho"); }
      else { const [a, z] = [Math.min(fIni, i), Math.max(fIni, i)]; fIni = null; novo(frases[a].a, frases[z].b); }
      pintarFrases($("#busca").value); }));
  };
  if ($("#busca")) { let tm; $("#busca").oninput = () => { clearTimeout(tm); tm = setTimeout(() => pintarFrases($("#busca").value), 200); }; pintarFrases(); }
  // opções
  ligarPilulas("enq", (v) => { st.enq = v; mostrarRec(); });
  ligarLegendas((v) => (st.modelo = v)); ligarPilulas("pos", (v) => { st.pos = v; trocarPosicaoPrevias(v, CONTA.estilo.cor); }); ligarQualidade((v) => (st.qualidade = v));
  mostrarRec(); lista();
  // ponteiro acompanha o vídeo
  const laco = () => { if (!document.body.contains(cv)) return; const t = agora(); if (player && Math.abs(t - st.t) > 0.05) { st.t = t; if (t < st.v0 || t > st.v0 + st.span) st.v0 = Math.max(0, Math.min(DUR - st.span, t - st.span * 0.1)); desenhar(); } requestAnimationFrame(laco); };
  requestAnimationFrame(laco);
  new ResizeObserver(() => { desenhar(); posRec(); }).observe(cv);
  $("#gerar").onclick = async () => {
    const b = $("#gerar"); const tot = st.trechos.reduce((a, [x, y]) => a + (y - x), 0);
    if (!st.trechos.length) return toast("Marque pelo menos um trecho", true);
    if (tot < 5 || tot > 180) return toast("O corte precisa ter entre 5 segundos e 3 minutos", true);
    b.disabled = true; b.textContent = "Enviando…";
    try {
      const n = await api("/api/manual/gerar", { json: { chave, trechos: st.trechos, gancho: $("#g").value, qualidade: st.qualidade, modelo_legenda: st.modelo, posicao_titulo: st.pos,
        enquadramento: st.enq, recorte_x: st.rx, legenda: $("#lg").checked, de: st.de } });
      location.hash = "#/pedido/" + n.id;
    } catch (e) { toast(e.message, true); b.disabled = false; b.textContent = "Gerar corte"; }
  };
}

window.paywall = paywall; window.folhaMoedas = folhaMoedas; window.fecharFolha = fecharFolha;
if (location.pathname === "/entrar" && !location.hash) {
  try { if (location.search.includes("entrar=1")) sessionStorage.setItem("aba", "entrar"); } catch {}
  history.replaceState(null, "", "/app" + location.search + "#/entrar");  // mantém ?redefinir= e ?link=invalido
}
rotear();
