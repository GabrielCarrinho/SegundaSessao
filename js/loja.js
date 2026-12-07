/* ================================================================
   FUNCIONAMENTO DA LOJA: páginas, sacola, descontos, frete e Pix
   Normalmente não é preciso mexer aqui.
   Textos das páginas: procure por viewHome (Início), viewHow (Como comprar)
   e viewAbout (A coleção).
   ================================================================ */

const GRADES = [
  ["Lacrado", "Nunca aberto, no plástico original."],
  ["Ótimo", "Disco sem riscos aparentes. Caixa e encarte completos e sem danos."],
  ["Muito bom", "Marcas leves de uso que não afetam a reprodução."],
  ["Bom", "Sinais visíveis de uso. Reproduz normalmente."],
];

/* ================================================================ */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const round = v => Math.round(v * 100) / 100;
const money = v => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const icon = id => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const digits = s => String(s || "").replace(/\D/g, "");
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
function priceHTML(v) {
  if (v == null) return "A combinar";
  const [r, c] = v.toFixed(2).split(".");
  return `R$ ${Number(r).toLocaleString("pt-BR")}${c !== "00" ? `<sup>${c}</sup>` : ""}`;
}

let FILMS = [];
let IS_DEMO = true;
let cart = store.get("ss-sacola", []);
let cupom = store.get("ss-cupom", "");
const st = { q: "", formato: new Set(), genero: new Set(), decada: new Set(), pmin: "", pmax: "", disp: false, ofertas: false, ordem: "az", limit: CONFIG.porPagina };

/* ---------------- dados ---------------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const num = v => { const x = parseFloat(String(v ?? "").replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")); return isNaN(x) ? null : x; };
const txt = v => String(v ?? "").trim();
function toFilm(o) {
  const s = norm(o.status);
  const preco = num(o.preco), antigo = num(o.preco_antigo);
  return {
    id: txt(o.codigo), titulo: txt(o.titulo), original: txt(o.titulo_original),
    ano: parseInt(o.ano, 10) || null, direcao: txt(o.direcao),
    formato: /blu|bd/i.test(o.formato) ? "Blu-ray" : "DVD",
    genero: txt(o.genero), preco, precoAntigo: antigo && preco != null && antigo > preco ? antigo : null,
    status: s.startsWith("vend") ? "vendido" : s.startsWith("reserv") ? "reservado" : "disponivel",
    fotos: txt(o.fotos).split(/[|;]/).map(x => x.trim()).filter(Boolean).map(f => /^https?:\/\//.test(f) ? f : CONFIG.pastaFotos + f),
    capa: txt(o.capa) ? (/^https?:\/\//.test(txt(o.capa)) ? txt(o.capa) : CONFIG.pastaFotos + txt(o.capa)) : "",
    disco: txt(o.estado_disco) || "Ótimo", caixa: txt(o.estado_caixa) || "Ótimo",
    duracao: txt(o.duracao), audio: txt(o.audio), legendas: txt(o.legendas), sinopse: txt(o.sinopse),
    selo: txt(o.selo), destaque: /^(s|sim|x|1|true)$/i.test(txt(o.destaque)), obs: txt(o.observacao),
  };
}
async function load() {
  renderShell();
  $("#view").innerHTML = `<div class="grid">${Array.from({ length: 8 }, () => `<div class="skel" aria-hidden="true"><div class="s1"></div><div class="s2"></div><div class="s3"></div></div>`).join("")}</div>`;
  if (CONFIG.planilhaCSV) {
    try {
      const res = await fetch(CONFIG.planilhaCSV, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      const rows = parseCSV(await res.text());
      const head = rows[0].map(h => norm(h).replace(/\s+/g, "_"));
      const films = rows.slice(1).map(r => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ""]))).map(toFilm).filter(f => f.id && f.titulo);
      if (films.length) { FILMS = films; IS_DEMO = false; }
    } catch (e) { console.warn("Planilha indisponível; usando a demonstração.", e); }
  }
  if (IS_DEMO) FILMS = DEMO.map(toFilm);
  const ok = new Set(FILMS.filter(isAvail).map(f => f.id));
  cart = cart.filter(id => ok.has(id)); store.set("ss-sacola", cart);
  buildFacets(); hideEmptyPresets(); updateBadge(false); bind(); route();
}
/* Esconde atalhos do menu e do rodapé que levariam a uma lista vazia (ex.: Blu-ray sem nenhum Blu-ray) */
function hideEmptyPresets() {
  const avail = FILMS.filter(isAvail);
  const count = { bluray: avail.filter(f => f.formato === "Blu-ray").length, ofertas: avail.filter(f => f.precoAntigo).length, ate25: avail.filter(f => f.preco != null && f.preco <= 25).length };
  $$("a[data-preset]").forEach(a => { const n = count[a.dataset.preset]; if (n === 0) (a.closest("li") || a).hidden = true; });
}

/* ---------------- regras de preço, desconto e frete ---------------- */
const isAvail = f => f.status === "disponivel";
const semPreco = f => f.preco == null;
const buyable = f => isAvail(f) && !semPreco(f);
const byId = id => FILMS.find(f => f.id === id);
const inCart = id => cart.includes(id);
const cartFilms = () => cart.map(byId).filter(f => f && buyable(f));
const pctOff = f => f.precoAntigo ? Math.round((1 - f.preco / f.precoAntigo) * 100) : 0;
const tiers = () => [...(CONFIG.descontos.progressivo || [])].sort((a, b) => a.minimo - b.minimo);
const tierFor = n => tiers().filter(t => n >= t.minimo).pop() || null;
const nextTier = n => tiers().find(t => n < t.minimo) || null;
function cupomInfo(code, subtotal) {
  code = String(code || "").toUpperCase().replace(/\s/g, "");
  if (!code) return null;
  const def = Object.entries(CONFIG.descontos.cupons || {}).find(([k]) => k.toUpperCase() === code)?.[1];
  if (!def) return { code, erro: "Cupom não encontrado. Confira se digitou certo." };
  if (def.minimo && subtotal < def.minimo) return { code, erro: `Este cupom vale para compras a partir de ${money(def.minimo)}.` };
  const valor = round(def.pct ? subtotal * def.pct / 100 : Math.min(def.valor, subtotal));
  return { code, valor, desc: def.pct ? `${def.pct}% de desconto` : `${money(def.valor)} de desconto` };
}
function quote(films, envio) {
  const subtotal = round(films.reduce((s, f) => s + (f.preco || 0), 0));
  const tier = tierFor(films.length);
  const prog = tier ? round(subtotal * tier.pct / 100) : 0;
  const c = cupomInfo(cupom, subtotal);
  let desconto = prog, descLabel = tier ? `Leve ${tier.minimo} ou mais (${tier.pct}%)` : "", cupomUsado = false;
  if (c && !c.erro && c.valor > prog) { desconto = c.valor; descLabel = `Cupom ${c.code}`; cupomUsado = true; }
  const base = round(subtotal - desconto);
  let frete = envio ? envio.valor : 0;
  if (envio && CONFIG.frete.gratisAcima && base >= CONFIG.frete.gratisAcima) frete = 0;
  return { subtotal, desconto, descLabel, cupom: c, cupomUsado, tier, frete, total: round(base + frete) };
}
/* Frete: consulta /api/frete (Melhor Envio, preço real dos Correios). Guarda o resultado por CEP e quantidade. */
const shipCache = {};
const COMBINAR = { tipo: "COMBINAR", nome: "Frete a combinar pelo WhatsApp", valor: 0, prazo: "Calculamos o frete e você paga à parte, antes da postagem" };
function shipState(cep, n) { const d = digits(cep); return d.length === 8 ? shipCache[`${d}|${n}`] : null; }
function shipOptions(cep, n) {
  const s = shipState(cep, n);
  if (!s || s.status === "loading") return [];
  return s.status === "ok" ? s.opts : [COMBINAR];
}
async function fetchShip(cep, n) {
  const d = digits(cep); if (d.length !== 8) return;
  const key = `${d}|${n}`;
  if (shipCache[key] && shipCache[key].status !== "erro") return;
  shipCache[key] = { status: "loading" };
  try {
    const r = await fetch(`${CONFIG.frete.api}?cep=${d}&n=${n}`);
    const j = await r.json();
    if (!r.ok || !j.opcoes?.length) throw new Error(j.erro || r.status);
    shipCache[key] = { status: "ok", opts: j.opcoes.map(o => ({ tipo: o.tipo, nome: o.nome, valor: o.valor, prazo: o.dias ? `${o.dias} ${o.dias == 1 ? "dia útil" : "dias úteis"} após a postagem` : "" })) };
  } catch (e) {
    console.warn("Frete indisponível:", e.message);
    shipCache[key] = { status: "erro", motivo: String(e.message) };
  }
  if (current === "checkout" && $("#ship-opts")) { if (!shipOptions(co.cep, cartFilms().length).some(o => o.tipo === co.envio)) co.envio = ""; renderShip(); renderCoSum(); }
  if (current.startsWith("filme-") && $("#calc-out")) calcShip();
}

/* ---------------- Pix (BR Code estático, padrão do Banco Central) ---------------- */
const tlv = (id, v) => id + String(v.length).padStart(2, "0") + v;
function crc16(s) {
  let c = 0xFFFF;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) { c = (c & 0x8000) ? ((c << 1) ^ 0x1021) : (c << 1); c &= 0xFFFF; } }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
const pixText = (s, n) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().trim().slice(0, n);
/* Nome do recebedor tem limite de 25 letras no Pix: abrevia os nomes do meio (MARIA DO CARMO F DE SOUZA) */
function pixNome(n) {
  let p = pixText(n, 99).split(/\s+/).filter(Boolean);
  for (let i = p.length - 2; i > 0 && p.join(" ").length > 25; i--) if (!["DA", "DE", "DO", "DAS", "DOS", "E"].includes(p[i])) p[i] = p[i][0];
  return p.join(" ").slice(0, 25);
}
const PIX_DEMO_KEY = "00000000-0000-0000-0000-000000000000";
/* Ajusta a chave ao formato que os bancos exigem: celular com +55, CPF/CNPJ só números, e-mail e chave aleatória em minúsculas */
function cpfValido(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); if ((s * 10) % 11 % 10 !== +d[n]) return false; }
  return true;
}
function pixKey(raw) {
  const s = String(raw || "").trim();
  if (s.includes("@")) return s.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return s.toLowerCase();
  const d = digits(s);
  if (s.startsWith("+")) return "+" + d;
  if (d.length === 14) return d;                                   // CNPJ
  if (d.length === 11 && cpfValido(d)) return d;                   // CPF (para celular, escreva com +55 na config)
  if (d.length === 13 && d.startsWith("55")) return "+" + d;       // 55 + DDD + número
  if (d.length === 10 || d.length === 11) return "+55" + d;        // celular escrito sem +55
  return s;
}
const pixReady = () => !!(CONFIG.pix.chave && CONFIG.pix.nome);
function pixPayload(valor, txid, info) {
  const chave = pixReady() ? pixKey(CONFIG.pix.chave) : PIX_DEMO_KEY;
  const nome = pixReady() ? CONFIG.pix.nome : "SEGUNDA SESSAO DEMO";
  let mai = tlv("00", "br.gov.bcb.pix") + tlv("01", chave);
  if (info) { const m2 = mai + tlv("02", pixText(info, 40)); if (m2.length <= 99) mai = m2; }
  const p = tlv("00", "01") + tlv("26", mai) + tlv("52", "0000") + tlv("53", "986") + tlv("54", valor.toFixed(2)) +
    tlv("58", "BR") + tlv("59", pixNome(nome)) + tlv("60", pixText(CONFIG.pix.cidade || "BRASIL", 15)) +
    tlv("62", tlv("05", pixText(txid, 25).replace(/ /g, "") || "***")) + "6304";
  return p + crc16(p);
}
function qrSVG(text) {
  try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: "QR code Pix" }); }
  catch { return `<p class="qr-fallback">Não foi possível desenhar o QR code. Use o código “copia e cola”.</p>`; }
}

/* ---------------- pedaços de interface ---------------- */
const miniSrc = src => src.startsWith(CONFIG.pastaFotos) ? CONFIG.pastaFotos + "mini/" + src.slice(CONFIG.pastaFotos.length) : src;
const miniImg = (src, extra = "") => `<img src="${esc(miniSrc(src))}" ${extra} onerror="if(!this.dataset.full){this.dataset.full=1;this.src='${esc(src)}'}">`;
const phHTML = f => `<span class="ph ${f.formato === "Blu-ray" ? "ph--bd" : ""}" role="img" aria-label="Foto em breve">${icon("disc")}<span>Foto em breve</span></span>`;
function imgHTML(f, i = 0, lazy = true, mini = false) {
  if (!f.fotos[i]) return phHTML(f);
  const alt = `alt="Foto do exemplar de ${esc(f.titulo)}" ${lazy ? 'loading="lazy"' : ""}`;
  return mini ? miniImg(f.fotos[i], alt) : `<img src="${esc(f.fotos[i])}" ${alt} onerror="this.outerHTML='<span class=&quot;muted&quot;>Foto indisponível</span>'">`;
}
/* Capa de vitrine: a imagem ilustrativa (coluna "capa") aparece só nos cards; a página do filme mostra as fotos reais */
const coverSrc = f => f.capa || f.fotos[0] || "";
function coverHTML(f, extra = 'loading="lazy"') {
  const src = coverSrc(f); if (!src) return phHTML(f);
  return miniImg(src, `alt="${f.capa ? "Capa ilustrativa" : "Foto do exemplar"} de ${esc(f.titulo)}" ${extra}`);
}
function overHTML(f) {
  if (f.status === "vendido") return `<span class="sold-over"><span>Vendido</span></span>`;
  if (f.status === "reservado") return `<span class="sold-over sold-over--res"><span>Reservado</span></span>`;
  return "";
}
const condText = f => f.disco === "Lacrado" ? "Lacrado" : `Usado · disco ${f.disco.toLowerCase()}`;
function addLabel(f) {
  if (f.status === "vendido") return "Vendido";
  if (f.status === "reservado") return "Reservado";
  if (semPreco(f)) return "Preço em breve";
  return inCart(f.id) ? "✓ Na sacola" : "Adicionar à sacola";
}
function priceBox(f, off) {
  const pct = off ? 0 : pctOff(f);
  if (semPreco(f)) return `<div class="price-box"><span class="price price--tbd">Preço em breve</span></div>`;
  return `<div class="price-box">${pct ? `<s class="old">${money(f.precoAntigo)}</s>` : ""}<span class="price">${priceHTML(f.preco)}</span>${pct ? `<span class="pct">${pct}% OFF</span>` : ""}</div>`;
}
const filmHref = f => `#filme-${encodeURIComponent(f.id)}`;
function cardHTML(f) {
  const off = !isAvail(f), pct = off ? 0 : pctOff(f);
  return `<article class="card ${off ? "is-off" : ""}">
    <a class="card-link" href="${filmHref(f)}">
      <div class="thumb ${!f.capa && f.fotos[1] ? "has-alt" : ""} ${f.capa ? "has-ilustr" : ""}">${coverHTML(f)}${!f.capa && f.fotos[1] ? miniImg(f.fotos[1], 'class="alt" alt="" loading="lazy"') : ""}
        ${f.capa ? `<span class="ilustr">Imagem ilustrativa</span>` : ""}
        <span class="tags"><span class="tag ${f.formato === "Blu-ray" ? "tag--bd" : ""}">${f.formato}</span>${pct ? `<span class="tag tag--off">-${pct}%</span>` : ""}</span>
        ${f.selo && !off ? `<span class="selo">${esc(f.selo)}</span>` : ""}${overHTML(f)}</div>
      <div class="card-body">
        <span class="cond">${condText(f)}</span>
        <h3 class="card-title">${esc(f.titulo)}</h3>
        <p class="card-meta">${[f.ano, esc(f.direcao)].filter(Boolean).join(" · ")}</p>
        ${priceBox(f, off)}
        ${off || semPreco(f) ? "" : `<span class="offer">Aceita ofertas</span>`}
      </div>
    </a>
    <div class="card-foot"><button type="button" class="add" data-add="${esc(f.id)}" aria-pressed="${inCart(f.id)}" ${buyable(f) ? "" : "disabled"}>${addLabel(f)}</button></div>
  </article>`;
}
const demoNote = () => FILMS.some(f => isAvail(f) && semPreco(f)) ? `<p class="demo">Prévia do catálogo: alguns preços ainda estão sendo definidos.</p>` : "";
const emptyBox = (msg, extra = "") => `<div class="empty">${icon("bag")}<p>${msg}</p>${extra || `<a class="btn" href="#filmes" data-preset="todos">Ver filmes</a>`}</div>`;
const LOGO_SRC = "img/logo-marca.png";
const logoHTML = () => `<img class="logo-icon" src="${LOGO_SRC}" alt="" width="53" height="46"><span class="logo-name"><span class="logo-word">${esc(CONFIG.nome)}</span></span>`;
function renderShell() {
  $("#logo").innerHTML = logoHTML(); $("#logo-foot").innerHTML = logoHTML();
  $("#wa-foot").textContent = CONFIG.whatsappTexto;
  const t = tiers()[0];
  $("#strip-msg").innerHTML = t ? `<b>Leve ${t.minimo} filmes e ganhe ${t.pct}% de desconto</b>` : "<b>Pagamento por Pix</b>";
}
function updateBadge(anim = true) {
  const b = $("#cart-n"); b.textContent = cartFilms().length;
  if (anim) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
}
const wa = text => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
let toastT;
function toast(html) {
  const slot = $("#toast-slot"); clearTimeout(toastT);
  slot.innerHTML = `<div class="toast">${html}</div>`;
  toastT = setTimeout(() => slot.innerHTML = "", 3600);
}
function setCart(id, want) {
  const f = byId(id); if (!f || !buyable(f)) return false;
  if (want === inCart(id)) return false;
  cart = want ? [...cart, id] : cart.filter(x => x !== id);
  store.set("ss-sacola", cart); updateBadge();
  $$(`[data-add="${CSS.escape(id)}"]`).forEach(b => { b.setAttribute("aria-pressed", want); b.textContent = addLabel(f); });
  const pb = $("#p-add"); if (pb && pb.dataset.id === id) pb.textContent = want ? "Remover da sacola" : "Adicionar à sacola";
  return true;
}
function toggleCart(id) {
  const f = byId(id), adding = !inCart(id);
  if (!setCart(id, adding)) return;
  const n = cartFilms().length, nt = nextTier(n), t = tierFor(n);
  const extra = !adding ? "" : nt ? ` Falta${nt.minimo - n > 1 ? "m" : ""} ${plural(nt.minimo - n, "filme", "filmes")} para ${nt.pct}% de desconto.` : t ? ` Desconto de ${t.pct}% aplicado.` : "";
  toast(`<span>${esc(adding ? `“${f.titulo}” está na sacola.` : `“${f.titulo}” saiu da sacola.`)}${extra}</span>${adding ? `<a href="#sacola">Ver sacola</a>` : ""}`);
}
async function copyText(text, btn, ok, fallbackEl) {
  try {
    await navigator.clipboard.writeText(text);
    const o = btn.innerHTML; btn.innerHTML = `${icon("check")} ${ok}`; setTimeout(() => btn.innerHTML = o, 2000);
  } catch {
    if (fallbackEl) { fallbackEl.focus(); fallbackEl.select(); }
    toast("<span>Não foi possível copiar sozinho. O texto está selecionado: use Copiar no menu do aparelho.</span>");
  }
}

/* ---------------- roteamento por páginas ---------------- */
let current = "", navClick = false;
const scrolls = {};
const VIEWS = () => ({ inicio: viewHome, filmes: viewCatalog, sacola: viewCart, checkout: viewCheckout, pedido: viewOrder, "como-comprar": viewHow, sobre: viewAbout, privacidade: viewPrivacy });
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || "inicio";
  if (current) scrolls[current] = scrollY;
  const prev = current; current = h;
  const isFilm = h.startsWith("filme-");
  if (isFilm) viewProduct(h.slice(6)); else (VIEWS()[h] || viewNotFound)();
  markNav();
  const v = $("#view"); v.classList.remove("view-in"); void v.offsetWidth; v.classList.add("view-in");
  const restore = !navClick && scrolls[h] != null && prev !== h;
  scrollTo(0, restore ? scrolls[h] : 0);
  if (navClick) v.focus({ preventScroll: true });
  navClick = false;
}
function markNav() {
  $$(".nav a").forEach(a => a.removeAttribute("aria-current"));
  const base = current.startsWith("filme-") ? "" : current;
  const el = base === "filmes" ? $(`.nav a[data-preset="${presetName()}"]`) : $(`.nav a[data-nav="${base}"]`);
  el?.setAttribute("aria-current", "page");
}
function presetName() {
  if (st.q || st.genero.size || st.decada.size || st.disp || st.pmin) return "";
  const fmt = [...st.formato].join();
  if (fmt === "Blu-ray" && !st.pmax && !st.ofertas) return "bluray";
  if (!fmt && st.pmax === "25" && !st.ofertas) return "ate25";
  if (!fmt && !st.pmax && st.ofertas) return "ofertas";
  if (!fmt && !st.pmax && !st.ofertas) return "todos";
  return "";
}
function go(h) { navClick = true; if ((location.hash.slice(1) || "inicio") === h) route(); else location.hash = h; }
function resetFilters() {
  Object.assign(st, { q: "", pmin: "", pmax: "", disp: false, ofertas: false, limit: CONFIG.porPagina });
  st.formato.clear(); st.genero.clear(); st.decada.clear(); $("#q").value = "";
}
function applyPreset(p, genre) {
  resetFilters();
  if (p === "bluray") st.formato.add("Blu-ray");
  if (p === "ate25") st.pmax = "25";
  if (p === "ofertas") st.ofertas = true;
  if (genre) st.genero.add(genre);
}
const setTitle = t => document.title = t ? `${t} · ${CONFIG.nome}` : CONFIG.nome;
const row = (title, list, link) => list.length ? `<section class="sec"><div class="sec-head"><h2>${title}</h2>${link || ""}</div><div class="row">${list.map(cardHTML).join("")}</div></section>` : "";

/* ---------------- página: Início ---------------- */
function viewHome() {
  setTitle("");
  const avail = FILMS.filter(isAvail);
  const uniq = arr => [...new Map(arr.map(f => [f.id, f])).values()];
  const featured = uniq([...avail.filter(f => f.destaque), ...avail.filter(f => f.selo || f.precoAntigo), ...avail]).slice(0, 5);
  const bd = avail.filter(f => f.formato === "Blu-ray").slice(0, 5);
  const cheap = avail.filter(f => (f.preco ?? 1e9) <= 25).sort((a, b) => a.preco - b.preco).slice(0, 5);
  const offers = avail.filter(f => f.precoAntigo).slice(0, 5);
  const genres = {}; avail.forEach(f => f.genero && (genres[f.genero] = (genres[f.genero] || 0) + 1));
  const covers = featured.slice(0, 3).map(f => `<a class="case" href="${filmHref(f)}" aria-label="${esc(f.titulo)}"><span class="case-art">${coverHTML(f, "")}</span></a>`).join("");
  const see = p => `<a class="see-all" href="#filmes" data-preset="${p}">Ver todos</a>`;
  const t = tiers();
  $("#view").innerHTML = `${demoNote()}
    ${CONFIG.banner ? `<h1 class="sr">${esc(CONFIG.nome)}</h1><a href="#filmes" data-preset="todos"><img class="hero-img" src="${esc(CONFIG.banner)}" alt="${esc(CONFIG.nome)}: ver todos os filmes"></a>` : `
    <section class="hero">
      <div>
        <p class="eyebrow">Coleção particular · DVD e Blu-ray</p>
        <h1>Clássicos do cinema em ótimo estado, com fotos do próprio disco</h1>
        <p>${plural(avail.length, "filme disponível", "filmes disponíveis")}, conferidos um a um. Pague por Pix e receba pelos Correios.</p>
        <div class="hero-cta"><a class="btn btn--action" href="#filmes" data-preset="todos">Ver todos os filmes</a><a class="btn btn--on-dark" href="#como-comprar">Como comprar</a></div>
      </div>
      <div class="stack">${covers}</div>
    </section>`}
    ${t.length ? `<div class="tiers"><span class="tiers-ico">${icon("tag")}</span><span class="tiers-txt"><b>Desconto progressivo</b>${t.map(x => `Leve ${x.minimo} ou mais e ganhe ${x.pct}%`).join(" · ")}. O desconto entra sozinho na sacola.</span><a class="btn btn--sm btn--ghost" href="#filmes" data-preset="todos">Escolher filmes</a></div>` : ""}
    ${row("Destaques da coleção", featured, see("todos"))}
    ${row("Ofertas", offers, see("ofertas"))}
    <section class="sec"><div class="sec-head"><h2>Navegue por gênero</h2></div>
      <div class="genres">${Object.entries(genres).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR")).map(([g, n]) =>
        `<a class="genre" href="#filmes" data-genre="${esc(g)}"><span><b>${esc(g)}</b><span>${plural(n, "filme", "filmes")}</span></span>${icon("arrow")}</a>`).join("")}</div>
    </section>
    ${row("Em Blu-ray", bd, see("bluray"))}
    ${row("Até R$ 25", cheap, see("ate25"))}
    <section class="trust" aria-label="Por que comprar aqui">
      <div>${icon("camera")}<span><b>Foto do exemplar real</b>O disco que aparece no anúncio é o que você recebe.</span></div>
      <div>${icon("pix")}<span><b>Pix com QR code</b>O valor já vem no código. É só escanear no app do banco.</span></div>
      <div>${icon("shield")}<span><b>Defeito não informado?</b>Trocamos ou devolvemos o valor.</span></div>
    </section>`;
}

/* ---------------- página: Catálogo ---------------- */
const decadeOf = f => f.ano ? Math.floor(f.ano / 10) * 10 : null;
const decadeLabel = d => `Anos ${String(d).slice(2)}${d < 1950 ? ` (${d})` : ""}`;
let FACETS;
function buildFacets() {
  const uniq = (fn, sort) => [...new Set(FILMS.map(fn).filter(Boolean))].sort(sort);
  FACETS = {
    formato: ["DVD", "Blu-ray"].filter(v => FILMS.some(f => f.formato === v)),
    genero: uniq(f => f.genero, (a, b) => a.localeCompare(b, "pt-BR")),
    decada: uniq(f => decadeOf(f), (a, b) => a - b).map(String),
  };
}
function passes(f, skip) {
  const q = norm(st.q);
  if (q && !norm(`${f.titulo} ${f.original} ${f.direcao} ${f.genero}`).includes(q)) return false;
  if (skip !== "formato" && st.formato.size && !st.formato.has(f.formato)) return false;
  if (skip !== "genero" && st.genero.size && !st.genero.has(f.genero)) return false;
  if (skip !== "decada" && st.decada.size && !st.decada.has(String(decadeOf(f)))) return false;
  if ((st.pmin !== "" || st.pmax !== "") && semPreco(f)) return false;
  if (st.pmin !== "" && f.preco < +st.pmin) return false;
  if (st.pmax !== "" && f.preco > +st.pmax) return false;
  if (st.disp && !isAvail(f)) return false;
  if (st.ofertas && !(f.precoAntigo && isAvail(f))) return false;
  return true;
}
function results() {
  const az = (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR", { sensitivity: "base" });
  const off = f => isAvail(f) ? 0 : 1;
  const by = {
    az: (a, b) => off(a) - off(b) || az(a, b),
    menor: (a, b) => off(a) - off(b) || (a.preco ?? 1e9) - (b.preco ?? 1e9) || az(a, b),
    maior: (a, b) => off(a) - off(b) || (b.preco ?? -1) - (a.preco ?? -1) || az(a, b),
    desconto: (a, b) => off(a) - off(b) || pctOff(b) - pctOff(a) || az(a, b),
    antigo: (a, b) => off(a) - off(b) || (a.ano || 9999) - (b.ano || 9999) || az(a, b),
    novo: (a, b) => off(a) - off(b) || (b.ano || 0) - (a.ano || 0) || az(a, b),
  };
  return FILMS.filter(f => passes(f)).sort(by[st.ordem]);
}
function facetHTML(key, label = v => v) {
  const counts = {};
  FILMS.filter(f => passes(f, key)).forEach(f => { const v = key === "decada" ? String(decadeOf(f)) : f[key]; if (v && v !== "null") counts[v] = (counts[v] || 0) + 1; });
  return FACETS[key].map((v, i) => {
    const n = counts[v] || 0, on = st[key].has(v);
    return `<label class="opt ${n || on ? "" : "is-zero"}"><input type="checkbox" id="f-${key}-${i}" data-facet="${key}" value="${esc(v)}" ${on ? "checked" : ""}> ${esc(label(v))}<span class="n">${n}</span></label>`;
  }).join("");
}
function viewCatalog() {
  $("#view").innerHTML = `${demoNote()}
    <p class="crumbs" id="crumbs"></p>
    <div class="list-head">
      <div><h1 class="page-title" id="list-title">Filmes</h1><p id="count"></p></div>
      <div class="sort">
        <button type="button" class="btn-filter" id="open-filters">${icon("filter")}Filtrar <span class="n" id="filter-n" hidden></span></button>
        <label for="ordem">Ordenar por</label>
        <select id="ordem">
          <option value="az">Ordem alfabética</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option>
          <option value="desconto">Maior desconto</option><option value="antigo">Mais antigos</option><option value="novo">Mais recentes</option>
        </select>
      </div>
    </div>
    <div class="layout">
      <aside class="filters" id="filters" aria-label="Filtros">
        <div class="filters-head"><h2>Filtrar</h2><button type="button" class="x" id="close-filters" aria-label="Fechar filtros">${icon("x")}</button></div>
        <div class="fgroup"><h2>Formato</h2><div id="f-formato"></div></div>
        <div class="fgroup"><h2>Gênero</h2><div id="f-genero"></div></div>
        <div class="fgroup"><h2>Década</h2><div id="f-decada"></div></div>
        <div class="fgroup"><h2>Preço</h2><div class="price-row">
          <label class="sr" for="pmin">Preço mínimo</label><input id="pmin" type="number" inputmode="numeric" placeholder="Mín." min="0" value="${esc(st.pmin)}">
          <span class="muted">–</span>
          <label class="sr" for="pmax">Preço máximo</label><input id="pmax" type="number" inputmode="numeric" placeholder="Máx." min="0" value="${esc(st.pmax)}"></div></div>
        <div class="fgroup">
          <label class="opt"><input type="checkbox" id="ofertas" ${st.ofertas ? "checked" : ""}> Só ofertas</label>
          <label class="opt"><input type="checkbox" id="disp" ${st.disp ? "checked" : ""}> Só disponíveis</label>
        </div>
      </aside>
      <section aria-labelledby="list-title">
        <div class="chips" id="chips"></div>
        <div class="grid" id="grid"></div>
        <div id="empty" hidden>${emptyBox("Nenhum filme encontrado com esses filtros.", `<button type="button" class="btn btn--ghost btn--sm" data-clear>Limpar filtros</button>`)}</div>
        <div class="more" id="more" hidden><button type="button" class="btn btn--ghost" id="more-btn"></button></div>
      </section>
    </div>`;
  $("#ordem").value = st.ordem;
  updateResults();
}
function activeChips() {
  const c = [];
  if (st.q) c.push(["q", "", `“${st.q}”`]);
  st.formato.forEach(v => c.push(["formato", v, v]));
  st.genero.forEach(v => c.push(["genero", v, v]));
  st.decada.forEach(v => c.push(["decada", v, decadeLabel(+v)]));
  if (st.pmin !== "" || st.pmax !== "") c.push(["preco", "", st.pmin !== "" && st.pmax !== "" ? `R$ ${st.pmin} a R$ ${st.pmax}` : st.pmax !== "" ? `Até R$ ${st.pmax}` : `A partir de R$ ${st.pmin}`]);
  if (st.ofertas) c.push(["ofertas", "", "Só ofertas"]);
  if (st.disp) c.push(["disp", "", "Só disponíveis"]);
  return c;
}
function updateResults() {
  if (!$("#grid")) return;
  const focused = document.activeElement?.id;
  const list = results(), shown = list.slice(0, st.limit);
  $("#grid").innerHTML = shown.map(cardHTML).join("");
  $("#empty").hidden = list.length > 0;
  $("#more").hidden = list.length <= st.limit;
  $("#more-btn").textContent = `Mostrar mais filmes (${Math.max(0, list.length - st.limit)})`;
  const avail = list.filter(isAvail).length;
  $("#count").textContent = `${plural(list.length, "resultado", "resultados")} · ${plural(avail, "disponível", "disponíveis")}`;
  const chips = activeChips();
  $("#chips").innerHTML = chips.map(([k, v, t]) => `<button type="button" class="chip" data-chip="${k}" data-v="${esc(v)}" aria-label="Remover filtro ${esc(t)}">${esc(t)}${icon("x")}</button>`).join("")
    + (chips.length > 1 ? `<button type="button" class="chip chip--clear" data-clear>Limpar tudo</button>` : "");
  $("#filter-n").hidden = !chips.length; $("#filter-n").textContent = chips.length;
  const g = [...st.genero], p = presetName();
  const title = st.q ? `Resultados para “${st.q}”` : g.length === 1 && !st.formato.size ? g[0] : p === "bluray" ? "Blu-ray" : p === "ate25" ? "Até R$ 25" : p === "ofertas" ? "Ofertas" : "Todos os filmes";
  $("#list-title").textContent = title; setTitle(title);
  $("#crumbs").innerHTML = `<a href="#inicio">Início</a> › <a href="#filmes" data-preset="todos">Filmes</a>${title !== "Todos os filmes" ? " › " + esc(title) : ""}`;
  $("#f-formato").innerHTML = facetHTML("formato");
  $("#f-genero").innerHTML = facetHTML("genero");
  $("#f-decada").innerHTML = facetHTML("decada", v => decadeLabel(+v));
  if (focused && focused.startsWith("f-")) $("#" + focused)?.focus();
  markNav();
}

/* ---------------- página: Produto ---------------- */
function viewProduct(id) {
  const f = byId(id); if (!f) return viewNotFound();
  setTitle(f.titulo);
  const off = !isAvail(f);
  const thumbs = f.fotos.length > 1 ? `<div class="thumbs">${f.fotos.map((src, i) => `<button type="button" data-ph="${i}" aria-current="${i === 0}" aria-label="Ver foto ${i + 1}">${miniImg(src, 'alt=""')}</button>`).join("")}</div>` : "";
  const t1 = tiers()[0];
  const offer = wa(`Olá! Quero fazer uma oferta pelo Nº ${f.id} – ${f.titulo} (${f.formato}), ${semPreco(f) ? "anunciado" : `anunciado por ${money(f.preco)}`} no site ${CONFIG.nome}. Minha oferta é: R$ `);
  const ask = wa(`Olá! Tenho uma dúvida sobre o Nº ${f.id} – ${f.titulo} (${f.formato}), anunciado no site ${CONFIG.nome}.`);
  const specs = [["Título original", f.original && f.original !== f.titulo ? f.original : ""], ["Ano", f.ano], ["Direção", f.direcao], ["Gênero", f.genero], ["Duração", f.duracao],
    ["Áudio", f.audio], ["Legendas", f.legendas], ["Formato", f.formato], ["Estado do disco", f.disco], ["Estado da caixa e encarte", f.caixa], ["Observações", f.obs], ["Código do anúncio", "Nº " + f.id]];
  const others = FILMS.filter(x => x.id !== f.id && isAvail(x));
  const same = f.direcao ? others.filter(x => x.direcao === f.direcao).slice(0, 5) : [];
  const gen = others.filter(x => x.genero === f.genero && !same.includes(x)).slice(0, 5);
  const cep = co.cep || "";
  $("#view").innerHTML = `${demoNote()}
    <p class="crumbs"><a href="#inicio">Início</a> › <a href="#filmes" data-preset="todos">Filmes</a>${f.genero ? ` › <a href="#filmes" data-genre="${esc(f.genero)}">${esc(f.genero)}</a>` : ""}</p>
    <div class="pdp-main">
      <div class="gallery ${thumbs ? "has-thumbs" : ""}">${thumbs}
        <div class="stage" id="stage">${imgHTML(f, 0, false)}${overHTML(f)}${f.fotos[0] ? `<span class="zoom-hint">Passe o mouse para ampliar</span>` : ""}</div>
        ${f.capa && f.fotos[0] ? `<p class="real-note">Fotos do exemplar que será enviado. A capa da vitrine é meramente ilustrativa.</p>` : ""}
      </div>
      <div class="buy">
        <span class="cond">${condText(f)} · caixa ${f.caixa.toLowerCase()} · Nº ${esc(f.id)}</span>
        <h1>${esc(f.titulo)}</h1>
        ${f.original && f.original !== f.titulo ? `<p class="orig">${esc(f.original)}</p>` : ""}
        <div class="pills"><span class="pill pill--dark">${f.formato}</span>${f.selo ? `<span class="pill">${esc(f.selo)}</span>` : ""}${f.ano ? `<span class="pill">${f.ano}</span>` : ""}${f.duracao ? `<span class="pill">${esc(f.duracao)}</span>` : ""}</div>
        ${priceBox(f, off)}
        ${!off && t1 && f.preco ? `<div class="tier-hint">Levando ${t1.minimo} filmes, este sai por ${money(round(f.preco * (1 - t1.pct / 100)))}.</div>` : ""}
        <p class="status-line ${off ? "off" : "ok"}">${off ? (f.status === "vendido" ? "Este exemplar já foi vendido" : "Reservado para outro comprador") : "Disponível · 1 unidade"}</p>
        ${off ? `<a class="btn btn--ghost" href="#filmes" data-genre="${esc(f.genero)}">Ver filmes parecidos</a>` : semPreco(f) ? `
        <div class="buy-btns">
          <a class="btn btn--action" href="${ask}" target="_blank" rel="noopener">${icon("chat")} Perguntar o preço</a>
          <a class="btn btn--ghost" href="${offer}" target="_blank" rel="noopener">${icon("tag")} Fazer uma oferta</a>
        </div>` : `
        <div class="buy-btns">
          <button type="button" class="btn btn--action" data-buy="${esc(f.id)}">${icon("pix")} Comprar agora</button>
          <button type="button" class="btn btn--sec" id="p-add" data-id="${esc(f.id)}">${inCart(f.id) ? "Remover da sacola" : "Adicionar à sacola"}</button>
          <a class="btn btn--ghost" href="${offer}" target="_blank" rel="noopener">${icon("tag")} Fazer uma oferta</a>
        </div>`}
        <div class="box">
          <div class="box-row">${icon("truck")}<span><b>Calcular frete</b><span>Envio pelos Correios saindo de São José dos Campos.</span></span></div>
          <form class="calc" id="ship-calc"><label class="sr" for="calc-cep">CEP</label><input id="calc-cep" inputmode="numeric" placeholder="Seu CEP" maxlength="9" autocomplete="postal-code" value="${esc(cep)}"><button class="btn btn--ghost btn--sm" type="submit">Calcular</button></form>
          <div class="calc-out" id="calc-out" aria-live="polite"></div>
        </div>
        <div class="seller"><span class="av">${icon("disc")}</span><span><b>Coleção particular</b>Disco original, conferido antes do envio · <a class="link" href="${ask}" target="_blank" rel="noopener">Perguntar ao vendedor</a></span></div>
      </div>
      <div class="details">
        <div>
          ${f.sinopse ? `<h2>Sinopse</h2><p>${esc(f.sinopse)}</p>` : ""}
          <h2>Estado do exemplar</h2>
          <p>Disco: <b>${esc(f.disco)}</b> · Caixa e encarte: <b>${esc(f.caixa)}</b>${f.obs ? `. ${esc(f.obs)}.` : "."}</p>
          <div class="grade">${GRADES.map(([g, d]) => `<div class="${g === f.disco ? "on" : ""}"><b>${g}</b><span>${d}</span></div>`).join("")}</div>
        </div>
        <div><h2>Características</h2><table class="specs"><tbody>${specs.filter(r => r[1]).map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table></div>
      </div>
    </div>
    ${row(`Mais de ${esc(f.direcao)}`, same)}
    ${row(`Outros filmes de ${esc(f.genero.toLowerCase())}`, gen, `<a class="see-all" href="#filmes" data-genre="${esc(f.genero)}">Ver todos</a>`)}`;
  const stage = $("#stage");
  if (f.fotos[0] && matchMedia("(hover: hover)").matches) {
    stage.addEventListener("mousemove", e => { const r = stage.getBoundingClientRect(), img = stage.querySelector("img"); if (img) img.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; });
    stage.addEventListener("mouseenter", () => stage.classList.add("zoom"));
    stage.addEventListener("mouseleave", () => stage.classList.remove("zoom"));
  }
  if (digits(cep).length === 8) calcShip();
}
function calcShip() {
  const cep = $("#calc-cep").value, out = $("#calc-out");
  if (digits(cep).length !== 8) { out.innerHTML = `<span class="err">Digite um CEP com 8 números.</span>`; return; }
  const s = shipState(cep, 1);
  if (!s) { out.innerHTML = `<span class="muted">Calculando o frete…</span>`; fetchShip(cep, 1); return; }
  if (s.status === "loading") { out.innerHTML = `<span class="muted">Calculando o frete…</span>`; return; }
  if (s.status === "erro") { out.innerHTML = `<span class="muted" style="font-size:13px">Não conseguimos calcular agora. Você pode finalizar o pedido e combinamos o frete pelo WhatsApp.</span>`; return; }
  out.innerHTML = s.opts.map(o => `<div><span>${o.nome}${o.prazo ? ` · ${o.prazo.replace(" após a postagem", "")}` : ""}</span><b>${money(o.valor)}</b></div>`).join("")
    + `<span class="muted" style="font-size:12.5px">Preço dos Correios para 1 disco. Com mais filmes no pedido, o valor é recalculado no checkout.</span>`;
}

/* ---------------- página: Sacola ---------------- */
function viewCart() {
  setTitle("Sacola");
  const films = cartFilms();
  if (!films.length) { $("#view").innerHTML = `<h1 class="page-title" style="margin-bottom:16px">Sacola</h1>${emptyBox("Sua sacola está vazia.")}`; return; }
  const q = quote(films), n = films.length, nt = nextTier(n), t = tierFor(n);
  const maxMin = tiers().length ? tiers()[tiers().length - 1].minimo : 1;
  const nego = `Olá! Montei esta sacola no site ${CONFIG.nome} e gostaria de negociar:\n\n${films.map(f => `• Nº ${f.id} – ${f.titulo} (${f.formato}) – ${money(f.preco)}`).join("\n")}\n\nTotal: ${money(q.subtotal)}`;
  const cmsg = !q.cupom ? "" : q.cupom.erro ? `<p class="coupon-msg bad">${esc(q.cupom.erro)}</p>`
    : q.cupomUsado ? `<p class="coupon-msg ok">Cupom ${esc(q.cupom.code)} aplicado: ${q.cupom.desc}. <button type="button" class="link" data-uncupom>Remover</button></p>`
    : `<p class="coupon-msg ok">O desconto progressivo é maior e foi mantido. Os descontos não se somam. <button type="button" class="link" data-uncupom>Remover cupom</button></p>`;
  $("#view").innerHTML = `
    <div class="steps-bar" aria-label="Etapas"><span class="on" data-n="1">Sacola</span><i></i><span data-n="2">Dados e entrega</span><i></i><span data-n="3">Pagamento Pix</span></div>
    <h1 class="page-title" style="margin-bottom:16px">Sacola <span class="muted" style="font-weight:400;font-size:16px">(${plural(n, "filme", "filmes")})</span></h1>
    <div class="two">
      <div class="panel">
        ${tiers().length ? `<div class="prog">${nt ? `Adicione mais ${plural(nt.minimo - n, "filme", "filmes")} e ganhe <b>${nt.pct}% de desconto</b>${t ? ` (hoje: ${t.pct}%)` : ""}.` : `Você ganhou o desconto máximo de <b>${t.pct}%</b>.`}<div class="prog-bar"><i style="width:${Math.min(100, n / maxMin * 100)}%"></i></div></div>` : ""}
        <div class="lines">${films.map(f => `<div class="line">
          <a class="mini" href="${filmHref(f)}" aria-hidden="true" tabindex="-1">${coverHTML(f, "")}</a>
          <span><a class="line-t" href="${filmHref(f)}">${esc(f.titulo)}</a><span class="line-m">${f.formato}${f.ano ? " · " + f.ano : ""} · ${condText(f)}</span></span>
          <span class="line-r">${f.precoAntigo ? `<s>${money(f.precoAntigo)}</s>` : ""}<b>${money(f.preco)}</b><button type="button" class="rm" data-rm="${esc(f.id)}">Remover</button></span>
        </div>`).join("")}</div>
      </div>
      <aside class="aside panel">
        <h2 class="panel-h">Resumo</h2>
        <div class="sum">
          <div><span>Produtos (${n})</span><span>${money(q.subtotal)}</span></div>
          ${q.desconto ? `<div class="neg"><span>${esc(q.descLabel)}</span><span>− ${money(q.desconto)}</span></div>` : ""}
          <div class="muted"><span>Frete</span><span>no próximo passo</span></div>
          <div class="tot"><span>Total</span><span>${money(q.total)}</span></div>
        </div>
        <form class="coupon" id="coupon-form"><label class="sr" for="cupom">Cupom de desconto</label><input id="cupom" placeholder="Cupom de desconto" value="${esc(cupom)}" autocomplete="off"><button class="btn btn--ghost btn--sm" type="submit">Aplicar</button></form>
        ${cmsg}
        <a class="btn btn--action btn--wide" href="#checkout">Continuar para o pagamento</a>
        <a class="btn btn--ghost btn--wide" href="${wa(nego)}" target="_blank" rel="noopener">${icon("chat")} Negociar pelo WhatsApp</a>
        <p class="note">Pagamento por Pix. O código é gerado no último passo.</p>
      </aside>
    </div>`;
}

/* ---------------- página: Checkout ---------------- */
let co = Object.assign({ nome: "", whats: "", cep: "", rua: "", num: "", comp: "", bairro: "", cidade: "", uf: "", envio: "", cepEnd: "" }, store.get("ss-dados", {}));
const saveCo = () => store.set("ss-dados", co);
function viewCheckout() {
  setTitle("Finalizar compra");
  if (!cartFilms().length) { $("#view").innerHTML = `<h1 class="page-title" style="margin-bottom:16px">Finalizar compra</h1>${emptyBox("Sua sacola está vazia.")}`; return; }
  const fld = (id, label, cls, attrs = "") => `<div class="field ${cls}"><label for="co-${id}">${label}</label><input id="co-${id}" name="${id}" value="${esc(co[id])}" ${attrs}><span class="err" id="err-${id}" hidden></span></div>`;
  $("#view").innerHTML = `
    <div class="steps-bar" aria-label="Etapas"><span class="done" data-n="✓">Sacola</span><i></i><span class="on" data-n="2">Dados e entrega</span><i></i><span data-n="3">Pagamento Pix</span></div>
    <h1 class="page-title" style="margin-bottom:16px">Finalizar compra</h1>
    <form class="two" id="co-form" novalidate>
      <div>
        <section class="panel co-sec"><h2 class="panel-h">Seus dados</h2>
          <p class="priv-note">Usamos estes dados só para montar e entregar o seu pedido. Eles ficam salvos neste aparelho e só chegam até nós quando você envia a mensagem pelo WhatsApp. <a href="#privacidade">Política de privacidade</a></p>
          <div class="form-grid">
            ${fld("nome", "Nome completo", "c4", 'autocomplete="name"')}
            ${fld("whats", "WhatsApp <small>com DDD</small>", "c2", 'inputmode="tel" autocomplete="tel" placeholder="(12) 99999-9999"')}
          </div>
        </section>
        <section class="panel co-sec"><h2 class="panel-h">Entrega</h2>
          <div class="form-grid">
            ${fld("cep", "CEP", "c2", 'inputmode="numeric" autocomplete="postal-code" placeholder="00000-000" maxlength="9"')}
            <p class="c4 cep-hint" id="cep-hint" style="margin:0"></p>
          </div>
          <div class="ship-opts" id="ship-opts"></div>
          <span class="err" id="err-envio" hidden></span>
          <div class="form-grid addr" id="addr">
            ${fld("rua", "Endereço", "c4", 'autocomplete="address-line1"')}
            ${fld("num", "Número", "c2", 'inputmode="numeric"')}
            ${fld("comp", "Complemento <small>opcional</small>", "c3", 'autocomplete="address-line2"')}
            ${fld("bairro", "Bairro", "c3")}
            ${fld("cidade", "Cidade", "c4", 'autocomplete="address-level2"')}
            ${fld("uf", "UF", "c2", 'maxlength="2" autocomplete="address-level1" style="text-transform:uppercase"')}
          </div>
        </section>
        <section class="panel co-sec"><h2 class="panel-h">Pagamento</h2>
          <div class="pay-pix">${icon("pix")}<span><b>Pix</b><span>O QR code e o código “copia e cola” aparecem no próximo passo, já com o valor.</span></span></div>
        </section>
      </div>
      <aside class="aside panel" id="co-sum"></aside>
    </form>`;
  renderShip(); renderCoSum();
}
function currentShip() {
  const opts = shipOptions(co.cep, cartFilms().length);
  return { opts, sel: opts.find(o => o.tipo === co.envio) || null };
}
function renderShip() {
  const n = cartFilms().length, s = shipState(co.cep, n), { opts, sel } = currentShip();
  $("#cep-hint").textContent = digits(co.cep).length !== 8 ? "Informe o CEP para calcular o frete dos Correios."
    : !s || s.status === "loading" ? "Calculando o frete nos Correios…"
    : s.status === "ok" ? `Preço dos Correios para ${plural(n, "disco", "discos")}, saindo de São José dos Campos.`
    : "Não conseguimos calcular o frete agora.";
  $("#ship-opts").innerHTML = opts.map(o => `<label class="ship-opt"><input type="radio" name="envio" value="${o.tipo}" ${sel?.tipo === o.tipo ? "checked" : ""}><span><b>${o.nome}</b><span class="m">${esc(o.prazo)}</span></span><span class="v">${o.tipo === "COMBINAR" ? "à parte" : money(o.valor)}</span></label>`).join("");
  if (digits(co.cep).length === 8 && !s) fetchShip(co.cep, n);
}
function renderCoSum() {
  const films = cartFilms(), { sel } = currentShip(), q = quote(films, sel);
  $("#co-sum").innerHTML = `<h2 class="panel-h">Resumo do pedido</h2>
    <div class="mini-lines">${films.map(f => `<div><span>${esc(f.titulo)}</span><span>${money(f.preco)}</span></div>`).join("")}</div>
    <div class="sum">
      <div><span>Produtos (${films.length})</span><span>${money(q.subtotal)}</span></div>
      ${q.desconto ? `<div class="neg"><span>${esc(q.descLabel)}</span><span>− ${money(q.desconto)}</span></div>` : ""}
      <div class="${sel ? "" : "muted"}"><span>Frete${sel && sel.tipo !== "COMBINAR" ? ` (${sel.tipo})` : ""}</span><span>${sel ? (sel.tipo === "COMBINAR" ? "a combinar" : q.frete ? money(q.frete) : "Grátis") : "escolha a entrega"}</span></div>
      <div class="tot"><span>Total</span><span>${money(q.total)}</span></div>
    </div>
    <button type="submit" class="btn btn--action btn--wide">${icon("pix")} Gerar Pix de ${money(q.total)}</button>
    <a class="btn btn--ghost btn--wide" href="#sacola">Voltar à sacola</a>
    <p class="note">Seus dados vão só na mensagem do pedido pelo WhatsApp. O site não guarda nada em servidor.</p>`;
}
/* Endereço pelo CEP (ViaCEP). CEP novo = endereço anterior apagado e preenchido de novo,
   para não sobrar rua, número ou cidade de outro CEP. */
const ADDR = ["rua", "num", "comp", "bairro", "cidade", "uf"];
function clearAddr() {
  ADDR.forEach(k => { co[k] = ""; const el = $("#co-" + k); if (el) { el.value = ""; el.removeAttribute("aria-invalid"); } const er = $("#err-" + k); if (er) er.hidden = true; });
}
async function lookupCep() {
  const d = digits(co.cep); if (d.length !== 8) return;
  if (co.cepEnd !== d) clearAddr();
  co.cepEnd = d; saveCo();
  const er = $("#err-cep"); if (er) er.hidden = true;
  try {
    const j = await (await fetch(`https://viacep.com.br/ws/${d}/json/`)).json();
    if (digits(co.cep) !== d) return;                        // a pessoa já digitou outro CEP: ignora esta resposta
    if (j.erro) { if (er) { er.textContent = "CEP não encontrado. Confira os números ou preencha o endereço."; er.hidden = false; } return; }
    for (const [k, v] of Object.entries({ rua: j.logradouro, bairro: j.bairro, cidade: j.localidade, uf: j.uf })) {
      co[k] = v || ""; const el = $("#co-" + k); if (el) { el.value = co[k]; el.removeAttribute("aria-invalid"); }
      const ek = $("#err-" + k); if (ek && v) ek.hidden = true;
    }
    saveCo();
    const next = !co.rua ? "#co-rua" : "#co-num";               // CEP geral de cidade pequena não traz a rua
    if (document.activeElement?.id === "co-cep") $(next)?.focus();
  } catch { /* sem consulta automática de CEP: a pessoa preenche o endereço */ }
}
function validateCheckout() {
  const errs = {};
  if (co.nome.trim().split(/\s+/).length < 2) errs.nome = "Informe nome e sobrenome.";
  if (digits(co.whats).length < 10) errs.whats = "Informe o WhatsApp com DDD.";
  if (!co.envio) errs.envio = digits(co.cep).length === 8 ? (shipOptions(co.cep, cartFilms().length).length ? "Escolha uma opção de envio dos Correios." : "Aguarde o cálculo do frete.") : "Informe o CEP para calcular o frete.";
  {
    if (digits(co.cep).length !== 8) errs.cep = "CEP com 8 números.";
    if (!co.rua.trim()) errs.rua = "Informe o endereço.";
    if (!co.num.trim()) errs.num = "Informe o número ou “s/n”.";
    if (!co.bairro.trim()) errs.bairro = "Informe o bairro.";
    if (!co.cidade.trim()) errs.cidade = "Informe a cidade.";
    if (!/^[A-Za-z]{2}$/.test(co.uf.trim())) errs.uf = "Sigla com 2 letras.";
  }
  $$("#co-form .err").forEach(e => { e.hidden = true; e.textContent = ""; });
  $$("#co-form [aria-invalid]").forEach(i => i.removeAttribute("aria-invalid"));
  for (const [k, m] of Object.entries(errs)) {
    const e = $("#err-" + k); if (e) { e.hidden = false; e.textContent = m; }
    $("#co-" + k)?.setAttribute("aria-invalid", "true");
  }
  const first = Object.keys(errs)[0];
  if (first) { const el = $("#co-" + first) || $("#err-envio"); el.scrollIntoView({ block: "center" }); $("#co-" + first)?.focus({ preventScroll: true }); }
  return !first;
}
function createOrder() {
  const films = cartFilms(), { sel } = currentShip(), q = quote(films, sel);
  const d = new Date(), p = n => String(n).padStart(2, "0");
  const id = `SS-${p(d.getDate())}${p(d.getMonth() + 1)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const order = {
    id, criado: d.toISOString(), demo: !pixReady(),
    itens: films.map(f => ({ id: f.id, titulo: f.titulo, formato: f.formato, preco: f.preco })),
    subtotal: q.subtotal, desconto: q.desconto, descLabel: q.descLabel, frete: q.frete, envio: sel, total: q.total,
    cliente: { ...co, uf: co.uf.toUpperCase() },
  };
  order.pix = pixPayload(order.total, id.replace(/-/g, ""), `Pedido ${id}`);
  store.set("ss-pedido", order);
  cart = []; cupom = ""; store.set("ss-sacola", cart); store.del("ss-cupom"); updateBadge(false);
  go("pedido");
}

/* ---------------- página: Pedido e Pix ---------------- */
function orderMessage(o) {
  const c = o.cliente;
  const end = `${c.rua}, ${c.num}${c.comp ? ", " + c.comp : ""} – ${c.bairro} – ${c.cidade}/${c.uf} – CEP ${c.cep}`;
  return [
    `Olá! Fiz o pedido ${o.id} no site ${CONFIG.nome} e paguei por Pix.`, "",
    ...o.itens.map(i => `• Nº ${i.id} – ${i.titulo} (${i.formato}) – ${money(i.preco)}`), "",
    `Produtos: ${money(o.subtotal)}`,
    o.desconto ? `Desconto (${o.descLabel}): − ${money(o.desconto)}` : null,
    o.envio?.tipo === "COMBINAR" ? "Frete: a combinar (pago à parte, me passem o valor)" : `Frete (${o.envio?.nome || "—"}): ${o.frete ? money(o.frete) : "grátis"}`,
    `Total pago${o.envio?.tipo === "COMBINAR" ? " (sem o frete)" : ""}: ${money(o.total)}`, "",
    `Entrega: ${end}`, `Nome: ${c.nome}`, `WhatsApp: ${c.whats}`, "",
    "Segue o comprovante do Pix.",
  ].filter(x => x !== null).join("\n");
}
function viewOrder() {
  setTitle("Pagamento Pix");
  const o = store.get("ss-pedido", null);
  if (!o) { $("#view").innerHTML = `<h1 class="page-title" style="margin-bottom:16px">Meu pedido</h1>${emptyBox("Nenhum pedido feito neste aparelho.")}`; return; }
  const msg = orderMessage(o);
  const qr = typeof qrcode === "function" ? qrSVG(o.pix) : `<p class="qr-fallback">QR code indisponível agora. Use o código “copia e cola”.</p>`;
  $("#view").innerHTML = `
    <div class="steps-bar" aria-label="Etapas"><span class="done" data-n="✓">Sacola</span><i></i><span class="done" data-n="✓">Dados e entrega</span><i></i><span class="on" data-n="3">Pagamento Pix</span></div>
    ${o.demo ? `<div class="alert alert--danger">Código de demonstração: a chave Pix ainda não foi configurada no site. Não pague este código.</div>` : ""}
    <div class="order-head"><span class="ok-ico">${icon("check")}</span><div><h1 class="page-title">Pedido ${esc(o.id)} criado</h1><p>Falta o pagamento. Pague pelo Pix e envie o comprovante pelo WhatsApp.</p></div></div>
    <div class="two">
      <div class="stack-v">
        <section class="panel">
          <div class="pix">
            <div class="qr">${qr}</div>
            <div>
              <p class="pix-total">${money(o.total)}</p>
              <p class="pix-to">Para ${esc(o.demo ? "SEGUNDA SESSAO DEMO" : CONFIG.pix.nome)} · Pix</p>
              <label class="code-label" for="pix-code">Pix copia e cola</label>
              <textarea class="code" id="pix-code" readonly>${esc(o.pix)}</textarea>
              <div class="pix-actions"><button type="button" class="btn" id="copy-pix">${icon("copy")} Copiar código Pix</button></div>
            </div>
          </div>
        </section>
        <section class="panel"><h2 class="panel-h">Próximos passos</h2>
          <ol class="next">
            <li><span><b>Pague no app do seu banco</b>Escaneie o QR code ou cole o código na opção Pix copia e cola. Confira o valor de ${money(o.total)} e o nome de quem recebe antes de confirmar.</span></li>
            <li><span><b>Envie o comprovante pelo WhatsApp</b>O botão abaixo já leva o número do pedido, os filmes e o endereço.</span></li>
            <li><span><b>Postagem e rastreio</b>${o.envio?.tipo === "COMBINAR" ? "Pelo WhatsApp passamos o valor do frete dos Correios. Depois do pagamento do frete, postamos e enviamos o código de rastreio." : `Postamos ${esc(CONFIG.postagem)} e enviamos o código de rastreio.`}</span></li>
          </ol>
          <div class="btn-row">
            <a class="btn btn--action" href="${wa(msg)}" target="_blank" rel="noopener">${icon("chat")} Enviar comprovante pelo WhatsApp</a>
            <button type="button" class="btn btn--ghost" id="copy-msg">${icon("copy")} Copiar mensagem</button>
          </div>
          <p class="muted" style="font-size:13px;margin:12px 0 0">WhatsApp ${esc(CONFIG.whatsappTexto)}. O pedido é confirmado quando recebemos o comprovante. Se algum filme tiver sido vendido nesse meio-tempo, devolvemos o valor dele.</p>
        </section>
      </div>
      <aside class="aside panel"><h2 class="panel-h">Resumo</h2>
        <div class="mini-lines">${o.itens.map(i => `<div><span>${esc(i.titulo)}</span><span>${money(i.preco)}</span></div>`).join("")}</div>
        <div class="sum">
          <div><span>Produtos</span><span>${money(o.subtotal)}</span></div>
          ${o.desconto ? `<div class="neg"><span>${esc(o.descLabel)}</span><span>− ${money(o.desconto)}</span></div>` : ""}
          <div><span>Frete${o.envio?.tipo && o.envio.tipo !== "COMBINAR" ? ` (${esc(o.envio.tipo)})` : ""}</span><span>${o.envio?.tipo === "COMBINAR" ? "a combinar" : o.frete ? money(o.frete) : "Grátis"}</span></div>
          <div class="tot"><span>Total</span><span>${money(o.total)}</span></div>
        </div>
        <p class="note">Pedido feito em ${new Date(o.criado).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
      </aside>
    </div>`;
  $("#copy-pix").addEventListener("click", e => copyText(o.pix, e.currentTarget, "Código copiado", $("#pix-code")));
  $("#copy-msg").addEventListener("click", e => copyText(msg, e.currentTarget, "Mensagem copiada"));
}

/* ---------------- páginas: Como comprar e A coleção ---------------- */
function viewHow() {
  setTitle("Como comprar");
  const t = tiers();
  $("#view").innerHTML = `
    <p class="crumbs"><a href="#inicio">Início</a> › Como comprar</p>
    <h1 class="page-title" style="margin-bottom:16px">Como comprar</h1>
    <div class="two">
      <div class="stack-v">
        <section class="panel"><h2>Passo a passo</h2>
          <ol class="next">
            <li><span><b>Escolha os filmes</b>Adicione à sacola. Cada anúncio é um exemplar único, com foto do próprio disco.</span></li>
            <li><span><b>Informe seus dados e o CEP</b>O frete aparece na hora, com o preço real dos Correios. Não há retirada pessoal: todos os pedidos vão pelos Correios.</span></li>
            <li><span><b>Pague por Pix</b>O site gera o QR code e o código “copia e cola” com o valor exato do pedido.</span></li>
            <li><span><b>Envie o comprovante pelo WhatsApp</b>Conferimos o pagamento e postamos ${esc(CONFIG.postagem)}, com código de rastreio.</span></li>
          </ol>
        </section>
        <section class="panel"><h2>Frete e prazos</h2>
          <p class="ref-note">Enviamos pelos Correios, saindo de São José dos Campos (SP). O frete é calculado na hora pelo seu CEP, com o preço real dos Correios (PAC, SEDEX ou Mini Envios, conforme o destino) para a quantidade de filmes do pedido. Não fazemos entrega nem retirada pessoal. Vários filmes vão no mesmo pacote, então o frete não se multiplica.${CONFIG.frete.gratisAcima ? ` Frete grátis em compras a partir de ${money(CONFIG.frete.gratisAcima)}.` : ""}</p>
          <p class="ref-note" style="margin:0">Os filmes vão em envelope com plástico-bolha. Postamos ${esc(CONFIG.postagem)}; o prazo dos Correios conta a partir da postagem.</p>
        </section>
        <section class="panel"><h2>Estado dos discos</h2>
          <div class="grade">${GRADES.map(([g, d]) => `<div><b>${g}</b><span>${d}</span></div>`).join("")}</div>
        </section>
      </div>
      <div class="stack-v">
        ${t.length ? `<section class="panel"><h2>Descontos</h2><table class="ref"><tbody>${t.map(x => `<tr><td>Leve ${x.minimo} ou mais filmes</td><td style="text-align:right;color:var(--positive);font-weight:600">${x.pct}% de desconto</td></tr>`).join("")}</tbody></table>
          <p class="ref-note" style="margin:12px 0 0;font-size:13px">O desconto entra sozinho na sacola. Cupons não se somam ao desconto progressivo: vale o maior.</p></section>` : ""}
        <section class="panel"><h2>Perguntas frequentes</h2>
          <details><summary>Os filmes são originais?</summary><p>Sim. São DVDs e Blu-rays originais de uma coleção particular, guardados em casa e conferidos um a um.</p></details>
          <details><summary>As fotos são do próprio disco?</summary><p>Na vitrine, a capa pode ser uma imagem meramente ilustrativa. Na página de cada filme, as fotos são do próprio exemplar que será enviado: capa, contracapa e disco.</p></details>
          <details><summary>Posso fazer uma oferta?</summary><p>Pode. Use “Fazer uma oferta” na página do filme ou “Negociar pelo WhatsApp” na sacola.</p></details>
          <details><summary>Como sei que o Pix vai para a pessoa certa?</summary><p>Antes de confirmar, o app do banco mostra o nome de quem recebe. Ele deve ser o mesmo da página de pagamento.</p></details>
          <details><summary>E se o filme for vendido enquanto eu pago?</summary><p>Cada filme tem uma unidade só. Se outra pessoa pagar antes, devolvemos o valor daquele filme no mesmo dia.</p></details>
          <details><summary>E se o disco chegar com problema?</summary><p>Se houver defeito que não foi informado no anúncio, trocamos ou devolvemos o valor.</p></details>
        </section>
      </div>
    </div>`;
}
function viewAbout() {
  setTitle("A coleção");
  const years = FILMS.map(f => f.ano).filter(Boolean);
  $("#view").innerHTML = `
    <p class="crumbs"><a href="#inicio">Início</a> › A coleção</p>
    <div class="two">
      <section class="panel prose">
        <h1 class="page-title" style="margin-bottom:14px">A coleção</h1>
        <p>Estes filmes fizeram parte de uma coleção particular montada ao longo de muitos anos e guardada em ordem alfabética numa estante de casa. Agora uma parte dela procura novos donos.</p>
        <p>São principalmente clássicos, em DVD e Blu-ray, todos originais e bem conservados. Na página de cada filme estão as fotos do próprio exemplar, para você ver o estado do disco, da caixa e do encarte.</p>
        <h2>Como cuidamos dos pedidos</h2>
        <p>O atendimento é feito pela própria família, pelo WhatsApp ${esc(CONFIG.whatsappTexto)}. Os discos saem de São José dos Campos embalados com plástico bolha, e você recebe o código de rastreio dos Correios.</p>
        <div class="hero-cta"><a class="btn" href="#filmes" data-preset="todos">Ver os filmes</a><a class="btn btn--ghost" href="#como-comprar">Como comprar</a></div>
      </section>
      <aside class="aside panel">
        <h2 class="panel-h">Em números</h2>
        <div class="sum">
          <div><span>Filmes no catálogo</span><span>${FILMS.length}</span></div>
          <div><span>Disponíveis agora</span><span>${FILMS.filter(isAvail).length}</span></div>
          <div><span>Em Blu-ray</span><span>${FILMS.filter(f => f.formato === "Blu-ray").length}</span></div>
          ${years.length ? `<div><span>Lançamentos de</span><span>${Math.min(...years)} a ${Math.max(...years)}</span></div>` : ""}
        </div>
      </aside>
    </div>`;
}
/* ---------------- Política de privacidade (LGPD) ----------------
   Os dados do responsável vêm de CONFIG.privacidade, em js/config.js.
   O texto pode ser editado aqui, mas mantenha as seções exigidas pela LGPD. */
function viewPrivacy() {
  setTitle("Política de privacidade");
  const P = CONFIG.privacidade || {};
  const fill = (v, campo) => v ? esc(v) : `<mark class="todo">[preencher em js/config.js: privacidade.${campo}]</mark>`;
  const tools = P.ferramentas || [];
  const contato = `${P.email ? `pelo e-mail <a href="mailto:${esc(P.email)}">${esc(P.email)}</a> ou ` : ""}pelo WhatsApp <a href="${wa("Olá! Tenho um pedido sobre meus dados pessoais.")}" target="_blank" rel="noopener">${esc(CONFIG.whatsappTexto)}</a>`;
  const sec = (id, t, html) => `<section id="p-${id}"><h2>${t}</h2>${html}</section>`;
  const toc = [["controlador", "Quem é o responsável"], ["dados", "Quais dados coletamos"], ["finalidade", "Para que usamos e com qual base legal"], ["cookies", "Cookies e armazenamento no navegador"], ["compartilhamento", "Com quem compartilhamos"], ["prazo", "Por quanto tempo guardamos"], ["direitos", "Seus direitos"], ["seguranca", "Como protegemos os dados"], ["outros", "Menores de idade e mudanças nesta política"]];
  $("#view").innerHTML = `
    <p class="crumbs"><a href="#inicio">Início</a> › Política de privacidade</p>
    <div class="two">
      <article class="panel prose priv">
        <h1 class="page-title">Política de privacidade</h1>
        <p class="muted" style="margin-top:6px">Atualizada em ${fill(P.atualizada, "atualizada")}</p>
        <p>Esta página explica, em linguagem simples, quais dados pessoais o site ${esc(CONFIG.nome)} usa, para quê e quais são os seus direitos, de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, a LGPD).</p>
        <p><b>Resumo:</b> pedimos só o necessário para vender e entregar o filme (nome, WhatsApp e endereço). Não vendemos dados, não mandamos propaganda e não recebemos dados de cartão ou de conta bancária.</p>

        ${sec("controlador", "1. Quem é o responsável pelos seus dados", `
          <p>O responsável (o “controlador”, na linguagem da LGPD) é quem vende os filmes deste site:</p>
          <table class="ref"><tbody>
            <tr><th>Responsável</th><td>${fill(P.controlador, "controlador")}</td></tr>
            ${P.documento ? `<tr><th>CPF ou CNPJ</th><td>${esc(P.documento)}</td></tr>` : ""}
            <tr><th>E-mail</th><td>${fill(P.email, "email")}</td></tr>
            <tr><th>WhatsApp</th><td>${esc(CONFIG.whatsappTexto)}</td></tr>
            <tr><th>Encarregado (DPO)</th><td>${P.encarregado || P.emailEncarregado ? `${esc(P.encarregado)}${P.emailEncarregado ? ` · <a href="mailto:${esc(P.emailEncarregado)}">${esc(P.emailEncarregado)}</a>` : ""}` : "O próprio responsável atende os pedidos sobre dados pessoais, pelos contatos acima."}</td></tr>
          </tbody></table>`)}

        ${sec("dados", "2. Quais dados coletamos", `
          <p><b>Dados que você informa ao fazer um pedido</b></p>
          <ul><li>Nome completo e número de WhatsApp.</li><li>CEP e endereço de entrega (rua, número, complemento, bairro, cidade e estado).</li><li>Os filmes escolhidos, o valor, a forma de entrega e o número do pedido.</li><li>O comprovante do Pix e as mensagens que você enviar pelo WhatsApp.</li></ul>
          <p>O formulário fica salvo no seu próprio navegador. Esses dados só chegam até nós quando você toca em “Enviar comprovante pelo WhatsApp” e envia a mensagem.</p>
          <p><b>Dados de navegação</b></p>
          <ul><li>Como em qualquer site, o serviço de hospedagem registra dados técnicos de acesso: endereço IP, tipo de navegador, data, hora e página visitada.</li><li>${tools.length ? `Também usamos as ferramentas listadas na seção 4, que coletam dados de uso do site.` : `Não usamos ferramentas de análise de visitas nem de publicidade.`}</li></ul>
          <p><b>O que não coletamos:</b> CPF, dados de cartão, senha ou dados da sua conta bancária. O Pix é pago no aplicativo do seu banco, fora deste site.</p>`)}

        ${sec("finalidade", "3. Para que usamos e com qual base legal", `
          <p>A LGPD só permite usar dados pessoais com uma justificativa prevista em lei (a “base legal”, art. 7º). Estas são as nossas:</p>
          <div class="ref-wrap"><table class="ref"><thead><tr><th>Para quê</th><th>Dados</th><th>Base legal</th></tr></thead><tbody>
            <tr><td>Calcular o frete, montar o pedido, gerar o Pix e combinar a entrega</td><td>Nome, WhatsApp, CEP, endereço e itens do pedido</td><td>Execução do contrato de compra e venda e dos passos anteriores a ele (art. 7º, V)</td></tr>
            <tr><td>Confirmar o pagamento e postar nos Correios</td><td>Comprovante, nome e endereço</td><td>Execução do contrato (art. 7º, V)</td></tr>
            <tr><td>Atender trocas, devoluções e eventuais reclamações</td><td>Registro do pedido e conversas</td><td>Exercício regular de direitos (art. 7º, VI)</td></tr>
            <tr><td>Manter o site no ar e protegido contra abusos</td><td>Dados técnicos de acesso</td><td>Legítimo interesse (art. 7º, IX)</td></tr>
            ${tools.length ? `<tr><td>Medir visitas e uso do site</td><td>Dados de navegação coletados pelas ferramentas da seção 4</td><td>Consentimento (art. 7º, I)</td></tr>` : ""}
          </tbody></table></div>
          <p>Não usamos seus dados para propaganda, não vendemos dados e não tomamos decisões automáticas sobre você.</p>`)}

        ${sec("cookies", "4. Cookies e armazenamento no navegador", `
          <p>Cookies são pequenos arquivos que os sites gravam no seu navegador. <b>Este site não usa cookies próprios.</b></p>
          <p>Ele usa o <b>armazenamento local</b> do navegador para guardar, só no seu aparelho: a sacola, o cupom digitado, os dados do formulário de entrega e o último pedido. Assim você não perde a sacola ao fechar a página nem precisa digitar o endereço de novo. Nada disso é enviado para nós automaticamente.</p>
          ${tools.length ? `<p><b>Ferramentas de terceiros em uso:</b></p><ul>${tools.map(t => `<li><b>${esc(t.nome)}</b>: ${esc(t.finalidade || "")}${t.link ? `. <a href="${esc(t.link)}" target="_blank" rel="noopener">Política de privacidade da ferramenta</a>` : ""}</li>`).join("")}</ul>` : `<p><b>Ferramentas de terceiros:</b> nenhuma ferramenta de análise de visitas (como o Google Analytics) ou de publicidade está ativa. Se alguma for adicionada, esta política será atualizada antes, e pediremos sua autorização quando a lei exigir.</p>`}
          <p>Você pode apagar o que está salvo neste aparelho a qualquer momento:</p>
          <p><button type="button" class="btn btn--ghost btn--sm" data-limpar>Apagar meus dados deste aparelho</button></p>`)}

        ${sec("compartilhamento", "5. Com quem compartilhamos", `
          <p>Só compartilhamos o necessário para a compra acontecer:</p>
          <ul>
            <li><b>Correios e Melhor Envio</b> (serviço que calcula o frete e emite a etiqueta): o CEP, para calcular o frete na hora; e, na postagem, nome e endereço, para a entrega.</li>
            <li><b>Bancos:</b> o Pix é processado pelo seu banco e pelo banco de quem recebe. Nós só vemos o valor, o nome e o comprovante.</li>
            <li><b>WhatsApp (Meta):</b> as conversas e o comprovante passam pelo aplicativo.</li>
            <li><b>ViaCEP:</b> recebe só o CEP digitado, para preencher o endereço automaticamente.</li>
            <li><b>Vercel</b> (hospedagem do site) e <b>jsDelivr</b> (biblioteca que desenha o QR code do Pix): recebem os dados técnicos de acesso.</li>
            ${tools.map(t => `<li><b>${esc(t.nome)}</b>: dados de navegação, para ${esc(t.finalidade || "a finalidade indicada na seção 4")}.</li>`).join("")}
            <li><b>Autoridades públicas</b>, somente quando houver ordem judicial ou obrigação legal.</li>
          </ul>
          <p>Alguns desses serviços (Vercel, WhatsApp e jsDelivr) guardam dados em servidores fora do Brasil. Essa transferência é permitida pela LGPD quando necessária para executar o contrato de compra (art. 33, IX), e esses serviços adotam suas próprias garantias de proteção.</p>`)}

        ${sec("prazo", "6. Por quanto tempo guardamos", `
          <ul>
            <li><b>Dados salvos no seu navegador:</b> até você apagar, pelo botão acima ou pelas configurações do navegador.</li>
            <li><b>Pedidos e conversas:</b> pelo tempo necessário para concluir a venda e, depois, por até 5 anos, para atender trocas, reclamações e a defesa de direitos. Passado esse prazo, são apagados.</li>
            <li><b>Dados técnicos de acesso:</b> pelo prazo definido pelo serviço de hospedagem.</li>
          </ul>`)}

        ${sec("direitos", "7. Seus direitos", `
          <p>O artigo 18 da LGPD garante que você pode, a qualquer momento e de graça:</p>
          <ol class="rights">
            <li>Confirmar se usamos dados seus.</li>
            <li>Ter acesso aos dados que temos.</li>
            <li>Corrigir dados incompletos, errados ou desatualizados.</li>
            <li>Pedir a anonimização, o bloqueio ou a eliminação de dados desnecessários, excessivos ou usados em desacordo com a lei.</li>
            <li>Pedir a portabilidade dos dados para outro fornecedor.</li>
            <li>Pedir a eliminação dos dados usados com base no seu consentimento.</li>
            <li>Saber com quem compartilhamos seus dados.</li>
            <li>Saber que pode não dar consentimento e o que acontece se não der.</li>
            <li>Revogar o consentimento dado.</li>
          </ol>
          <p>Você também pode se opor a um uso que considere irregular e reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em <a href="https://www.gov.br/anpd" target="_blank" rel="noopener">gov.br/anpd</a>.</p>
          <p><b>Como pedir:</b> fale conosco ${contato}. Respondemos em até 15 dias. Alguns dados podem continuar guardados mesmo depois do pedido de eliminação, quando a lei permitir, como o registro de uma venda dentro do prazo de reclamação.</p>`)}

        ${sec("seguranca", "8. Como protegemos os dados", `
          <ul>
            <li>O site funciona só com conexão segura (HTTPS, o cadeado do navegador).</li>
            <li>O site não tem banco de dados: o que você digita fica no seu aparelho até você mesmo enviar pelo WhatsApp.</li>
            <li>O pagamento acontece no aplicativo do seu banco. O site nunca tem acesso a senhas ou dados bancários.</li>
            <li>Os pedidos e conversas ficam com a família responsável pela venda, sem acesso de outras pessoas.</li>
            <li>Se acontecer um incidente de segurança que possa causar risco ou dano relevante, avisaremos você e a ANPD.</li>
          </ul>
          <p><b>Dica de segurança:</b> antes de confirmar o Pix, confira no app do banco se o nome de quem recebe é o mesmo informado na página de pagamento. Nunca pedimos senhas ou códigos recebidos por SMS.</p>`)}

        ${sec("outros", "9. Menores de idade e mudanças nesta política", `
          <p>O site não é voltado a menores de 18 anos. Compras de menores devem ser feitas por um responsável.</p>
          <p>Esta política pode ser atualizada, por exemplo se o site passar a usar uma nova ferramenta. A data no topo da página mostra a versão em vigor.</p>`)}
      </article>
      <aside class="aside panel priv-toc">
        <h2 class="panel-h">Nesta página</h2>
        <ol>${toc.map(([id, t]) => `<li><a href="#privacidade" data-goto="p-${id}">${t}</a></li>`).join("")}</ol>
        <p class="muted" style="font-size:13px;margin:14px 0 0">Dúvidas sobre seus dados? Fale conosco ${contato}.</p>
      </aside>
    </div>`;
}
function viewNotFound() {
  setTitle("Página não encontrada");
  $("#view").innerHTML = emptyBox("Não encontramos esta página. O filme pode ter saído do catálogo.");
}

/* ---------------- eventos (delegados) ---------------- */
function bind() {
  window.addEventListener("hashchange", route);
  document.addEventListener("click", e => {
    const gt = e.target.closest("[data-goto]");
    if (gt) { e.preventDefault(); document.getElementById(gt.dataset.goto)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const a = e.target.closest("a[href^='#']");
    if (a) {
      navClick = true;
      if (a.dataset.preset || a.dataset.genre) { applyPreset(a.dataset.preset, a.dataset.genre); if (location.hash === "#filmes") { e.preventDefault(); route(); } }
      return;
    }
    const add = e.target.closest("[data-add]");
    if (add) return toggleCart(add.dataset.add);
    const buy = e.target.closest("[data-buy]");
    if (buy) { setCart(buy.dataset.buy, true); return go("checkout"); }
    const pa = e.target.closest("#p-add");
    if (pa) return toggleCart(pa.dataset.id);
    const rm = e.target.closest("[data-rm]");
    if (rm) { setCart(rm.dataset.rm, false); return viewCart(); }
    if (e.target.closest("[data-limpar]")) {
      ["ss-sacola", "ss-cupom", "ss-dados", "ss-pedido"].forEach(k => store.del(k));
      cart = []; cupom = ""; Object.keys(co).forEach(k => co[k] = ""); updateBadge(false);
      return toast("Dados apagados deste aparelho: sacola, cupom, endereço e último pedido.");
    }
    if (e.target.closest("[data-uncupom]")) { cupom = ""; store.del("ss-cupom"); return viewCart(); }
    const chip = e.target.closest("[data-chip]");
    if (chip) {
      const k = chip.dataset.chip, v = chip.dataset.v;
      if (k === "q") { st.q = ""; $("#q").value = ""; } else if (k === "preco") { st.pmin = st.pmax = ""; }
      else if (k === "disp" || k === "ofertas") st[k] = false; else st[k].delete(v);
      st.limit = CONFIG.porPagina; return viewCatalog();
    }
    if (e.target.closest("[data-clear]")) { resetFilters(); return viewCatalog(); }
    if (e.target.closest("#more-btn")) { st.limit += CONFIG.porPagina; return updateResults(); }
    if (e.target.closest("#open-filters")) return $("#filters").classList.add("open");
    if (e.target.closest("#close-filters")) return $("#filters").classList.remove("open");
    const ph = e.target.closest("[data-ph]");
    if (ph) {
      const f = byId(current.slice(6)), i = +ph.dataset.ph;
      $("#stage img")?.replaceWith(Object.assign(document.createElement("img"), { src: f.fotos[i], alt: `Foto ${i + 1} do exemplar de ${f.titulo}` }));
      $$("[data-ph]").forEach(b => b.setAttribute("aria-current", b === ph));
    }
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.facet) { const s = st[t.dataset.facet]; t.checked ? s.add(t.value) : s.delete(t.value); st.limit = CONFIG.porPagina; return updateResults(); }
    if (t.id === "disp" || t.id === "ofertas") { st[t.id] = t.checked; st.limit = CONFIG.porPagina; return updateResults(); }
    if (t.id === "ordem") { st.ordem = t.value; return updateResults(); }
    if (t.name === "envio") { co.envio = t.value; saveCo(); $("#err-envio").hidden = true; return renderCoSum(); }
  });
  let qt;
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "q") { clearTimeout(qt); qt = setTimeout(() => { st.q = t.value.trim(); st.limit = CONFIG.porPagina; if (current === "filmes") updateResults(); }, 200); }
    if (t.id === "pmin" || t.id === "pmax") { st[t.id] = t.value; updateResults(); }
    if (t.id === "co-cep" || t.id === "calc-cep") { const d = digits(t.value).slice(0, 8); t.value = d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d; }
    if (t.id?.startsWith("co-")) {
      const k = t.id.slice(3); co[k] = t.value; saveCo();
      t.removeAttribute("aria-invalid"); const er = $("#err-" + k); if (er) er.hidden = true;
      if (k === "cep") {
        if (!shipOptions(co.cep, cartFilms().length).some(o => o.tipo === co.envio)) co.envio = "";
        renderShip(); renderCoSum(); if (digits(co.cep).length === 8) { lookupCep(); fetchShip(co.cep, cartFilms().length); }
      }
    }
  });
  document.addEventListener("submit", e => {
    e.preventDefault();
    const id = e.target.id;
    if (id === "search-form") { st.q = $("#q").value.trim(); st.limit = CONFIG.porPagina; go("filmes"); }
    if (id === "coupon-form") { cupom = $("#cupom").value.trim().toUpperCase(); store.set("ss-cupom", cupom); viewCart(); }
    if (id === "ship-calc") { co.cep = $("#calc-cep").value; saveCo(); calcShip(); }
    if (id === "co-form" && validateCheckout()) createOrder();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("#filters")?.classList.remove("open"); });
}

load();
