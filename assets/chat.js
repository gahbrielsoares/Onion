/* Onion · Chat com o gerente
 * Em vez de ir de escritório em escritório, a pessoa conversa: escreve a ideia (e pode anexar fotos ou um vídeo),
 * o gerente pergunta só o que falta, com opções pra tocar, e a equipe produz tudo. O parque continua vivo ao fundo,
 * com o gerente andando de prédio em prédio. Os escritórios continuam abrindo pelo mapa, pra quem quiser mexer à mão. */
(() => {
  const CH = { msgs: [], waiting: null, files: [], running: false, min: false };
  window.ONION_CHAT = CH;
  const $ = q => document.querySelector(q);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const e = s => esc(s);

  /* ================== interface ================== */
  const box = document.createElement("section");
  box.className = "chat"; box.id = "chat"; box.setAttribute("aria-label", "Conversa com o gerente da Onion");
  box.innerHTML = `
    <header class="ch-h"><span class="ch-av">${onionSvg(26)}</span><div><b>Gerente da Onion</b><small id="chStatus">online</small></div>
      <button class="ch-min" id="chMin" aria-label="Minimizar a conversa" title="Ver o parque">▾</button></header>
    <div class="ch-list" id="chList" role="log" aria-live="polite"></div>
    <div class="ch-files" id="chFiles" hidden></div>
    <form class="ch-in" id="chForm" autocomplete="off">
      <label class="ch-clip" title="Anexar fotos ou vídeo" aria-label="Anexar fotos ou vídeo">📎<input type="file" id="chFile" accept="image/*,video/*" multiple hidden></label>
      <textarea id="chText" rows="1" placeholder="Escreva sua ideia…" aria-label="Mensagem"></textarea>
      <button class="ch-send" id="chSend" aria-label="Enviar">➤</button>
    </form>`;
  document.body.appendChild(box);
  document.body.classList.add("has-chat");
  const list = $("#chList"), txt = $("#chText"), form = $("#chForm");

  function onionSvg(s) { return `<svg width="${s}" height="${s}" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 3c1 3 1 4 0 6" stroke="#7cc95a" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M17 9c-7 3-12 8-12 14 0 5 5 8 12 8s12-3 12-8c0-6-5-11-12-14z" fill="#8a2f7c"/><path d="M17 10v21" stroke="#e3a8d8" stroke-width="1.4"/></svg>`; }
  $("#chMin").onclick = () => { CH.min = !CH.min; box.classList.toggle("min", CH.min); $("#chMin").textContent = CH.min ? "▴" : "▾"; $("#chMin").setAttribute("aria-label", CH.min ? "Abrir a conversa" : "Minimizar a conversa"); if (!CH.min) scroll(); };
  box.querySelector(".ch-h").addEventListener("click", ev => { if (CH.min && !ev.target.closest("#chMin")) $("#chMin").click(); });
  txt.addEventListener("input", () => { txt.style.height = "auto"; txt.style.height = Math.min(120, txt.scrollHeight) + "px"; });
  txt.addEventListener("keydown", ev => { if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); form.requestSubmit(); } });
  $("#chFile").onchange = ev => { for (const f of ev.target.files) CH.files.push(f); ev.target.value = ""; drawFiles(); };
  function drawFiles() {
    const fb = $("#chFiles"); fb.hidden = !CH.files.length;
    fb.innerHTML = CH.files.map((f, i) => `<span class="ch-file">${f.type.startsWith("video") ? "🎬" : `<img src="${URL.createObjectURL(f)}" alt="">`}<em>${e(f.name)}</em><button type="button" data-rm="${i}" aria-label="Tirar ${e(f.name)}">×</button></span>`).join("");
    fb.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { CH.files.splice(+b.dataset.rm, 1); drawFiles(); });
  }
  form.onsubmit = ev => {
    ev.preventDefault();
    const t = txt.value.trim(), files = CH.files.slice();
    if (!t && !files.length) return;
    if (!CH.waiting || (!CH.waiting.text && !files.length)) { if (CH.waiting && CH.waiting.chips) toast("Toque numa das opções ou escreva sua resposta"); return; }
    txt.value = ""; txt.style.height = "auto"; CH.files = []; drawFiles();
    answer({ text: t, files, label: t });
  };
  function scroll() { requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; }); }
  function setStatus(s) { $("#chStatus").textContent = s; }

  // mensagens
  function add(role, html, extra = {}) {
    const m = document.createElement("div"); m.className = "ch-m " + role + (extra.cls ? " " + extra.cls : "");
    m.innerHTML = role === "bot" ? `<span class="ch-av sm">${onionSvg(18)}</span><div class="ch-b">${html}</div>` : `<div class="ch-b">${html}</div>`;
    list.appendChild(m); scroll(); return m;
  }
  const say = async (html, extra) => { typing(true); await wait(Math.min(900, 250 + html.length * 6)); typing(false); return add("bot", html, extra); };
  let tyEl = null;
  function typing(on) { if (on && !tyEl) { tyEl = add("bot", `<span class="ch-dots"><i></i><i></i><i></i></span>`, { cls: "ty" }); } else if (!on && tyEl) { tyEl.remove(); tyEl = null; } }
  function userMsg(a) {
    const thumbs = (a.files || []).map(f => f.type.startsWith("video") ? `<span class="ch-vid">🎬 ${e(f.name)}</span>` : `<img src="${URL.createObjectURL(f)}" alt="">`).join("");
    add("user", `${a.label ? `<p>${e(a.label)}</p>` : ""}${thumbs ? `<div class="ch-thumbs">${thumbs}</div>` : ""}`);
  }

  // pergunta com opções; a pessoa toca numa ou escreve a sua
  // opts: {chips:[{v,label,sub,img,sample}], text:true|false, placeholder}
  function ask(html, opts = {}) {
    return new Promise(async res => {
      const m = await say(html);
      let cbox = null;
      if (opts.chips && opts.chips.length) {
        cbox = document.createElement("div"); cbox.className = "ch-chips" + (opts.cards ? " cards" : "");
        cbox.innerHTML = opts.chips.map((c, i) => `<button type="button" class="ch-chip${c.main ? " main" : ""}" data-i="${i}" data-v="${e(String(c.v))}">${c.img ? `<img src="${c.img}" alt="">` : ""}<span>${e(c.label)}${c.sub ? `<small>${e(c.sub)}</small>` : ""}</span>${c.sample ? `<i class="ch-play" data-play="${i}" role="button" aria-label="Ouvir ${e(c.label)}">▶</i>` : ""}</button>`).join("");
        m.querySelector(".ch-b").appendChild(cbox);
        cbox.querySelectorAll(".ch-chip").forEach(b => b.onclick = async ev => {
          const c = opts.chips[+b.dataset.i];
          if (ev.target.closest("[data-play]")) { ev.stopPropagation(); const pl = ev.target.closest("[data-play]"); pl.textContent = "…"; try { await c.sample(); } catch (er) { toast(er.message || "Não deu pra tocar"); } pl.textContent = "▶"; return; }
          answer({ v: c.v, label: c.label, chip: c });
        });
        scroll();
      }
      CH.waiting = { res, chips: cbox, text: opts.text !== false };
      txt.placeholder = opts.placeholder || (opts.text === false ? "Toque numa opção acima" : opts.chips ? "Ou escreva outra resposta…" : "Escreva aqui…");
      txt.disabled = opts.text === false;
      if (!CH.min && innerWidth > 720) txt.focus();
    });
  }
  function answer(a) {
    const w = CH.waiting; if (!w) return;
    CH.waiting = null; txt.disabled = false; txt.placeholder = "Escreva aqui…";
    if (w.chips) w.chips.querySelectorAll("button").forEach(b => { b.disabled = true; });
    userMsg(a); w.res(a);
  }
  // mensagem de trabalho: mostra o que a equipe está fazendo enquanto roda
  function work(label) {
    const m = add("bot", `<div class="ch-work"><span class="spin"></span><span class="t">${e(label)}…</span></div><div class="ch-bar"><i></i></div>`);
    const t = m.querySelector(".t"), bar = m.querySelector(".ch-bar i");
    setStatus("trabalhando");
    const iv = setInterval(() => { if (busy && busy.action) t.textContent = busy.action + "…"; const P = S.project; if (P && P.renderProg != null) bar.style.width = (P.renderProg * 100) + "%"; else if (busy) bar.style.width = ""; }, 300);
    return { done(html) { clearInterval(iv); setStatus("online"); m.querySelector(".ch-b").innerHTML = html || `✓ ${e(label)}`; scroll(); }, fail(msg) { clearInterval(iv); setStatus("online"); m.querySelector(".ch-b").innerHTML = `<span class="ch-err">⚠ ${e(msg)}</span>`; } };
  }

  /* ================== conversa ================== */
  const KIND = { short: "Short (vertical, 1 min)", long: "Vídeo longo", combo: "Vídeo longo + Short" };
  const VIS = Object.fromEntries(VISUAIS.map(v => [v[0], v[1]]));
  const firstName = () => "";

  async function needKey() {
    if (AI.ready()) return;
    const a = await ask(`Oi! 👋 Eu sou o gerente da <b>Onion</b>. Pra equipe começar a trabalhar, preciso ligar uma IA. A do Google é <b>grátis</b> e leva 1 minutinho.`,
      { chips: [{ v: "key", label: "🔑 Ligar a IA grátis", main: true }], text: false });
    freeKeyModal();
    while (!AI.ready()) { await wait(500); if (!$(".modal #fkKey") && !AI.ready()) { const b = await ask("Ainda falta colar a chave. Quer abrir de novo?", { chips: [{ v: "key", label: "🔑 Abrir de novo", main: true }], text: false }); freeKeyModal(); } }
    await say("IA ligada! ✓ A equipe já pode trabalhar.");
  }

  // a IA lê a ideia e separa o que dá pra aproveitar
  async function understand(text, nPhotos) {
    const cfg = S.config;
    const prompt = `Você é o gerente de uma produtora de vídeos para redes sociais (YouTube, Shorts, Reels, Stories). Uma pessoa escreveu a ideia do vídeo dela.
Ideia: """${text}"""
${nPhotos ? `Ela anexou ${nPhotos} foto(s) pra usar no vídeo.` : ""}
Canal/marca já configurado: ${cfg ? `assunto "${cfg.nicho}", público "${cfg.publico}", idioma ${cfg.idioma}, estilo visual ${cfg.visual}` : "nenhum ainda"}.
Extraia o que der da ideia. Deixe vazio o que não dá pra saber.
- tema: título curto do tema do vídeo (até 70 caracteres)
- objetivo: o que ela quer transmitir, em 1 frase
- tipo: "short", "long", "combo" ou "" se ela não disse
- duracao: minutos se ela disse, senão 0
- assunto: assunto do canal ou da marca (ex.: "Loja de roupas femininas", "Curiosidades", "Clínica de estética")
- publico: pra quem é o vídeo, se der pra deduzir
- formato: o mais adequado entre: ${FORMATOS.join(" | ")}
- visual: o estilo visual mais adequado entre: ${VISUAIS.map(v => v[0] + " (" + v[1] + ")").join(", ")} (promocional pra vender produto ou serviço; documentario pra histórias e curiosidades)
- idioma: idioma do vídeo (Português se ela escreveu em português e não pediu outro)
- reacao: uma frase curta, calorosa e animada, reagindo à ideia (sem perguntas)
- sugestoes_assunto: 3 opções curtas de assunto do canal que combinam com a ideia
- sugestoes_publico: 3 opções curtas de público
Responda só com JSON: {"tema":"","objetivo":"","tipo":"","duracao":0,"assunto":"","publico":"","formato":"","visual":"","idioma":"","reacao":"","sugestoes_assunto":[],"sugestoes_publico":[]}`;
    try { return await AI.json(prompt, { tier: "quick" }); } catch (er) { return { tema: text.slice(0, 70), objetivo: text, reacao: "Boa ideia!" }; }
  }
  const chipList = (arr, extra = []) => [...new Set(arr.filter(Boolean))].slice(0, 4).map(x => ({ v: x, label: x })).concat(extra);

  async function askIdea() {
    const a = await ask(S.library.length || S.config
      ? "Que vídeo vamos criar agora? Me conta a ideia do seu jeito. Se tiver fotos do produto ou um vídeo seu, pode anexar no 📎."
      : "Me conta: que vídeo você quer criar? Escreva a ideia do seu jeito, como se estivesse falando comigo. Se tiver <b>fotos</b> do produto ou um <b>vídeo seu</b>, pode anexar no 📎.",
      { placeholder: "Ex.: um vídeo mostrando a promoção de Natal da minha loja…" });
    return a;
  }

  async function plan(a) {
    const photos = (a.files || []).filter(f => f.type.startsWith("image"));
    typing(true); setStatus("lendo sua ideia");
    const r = await understand(a.text || "um vídeo usando as fotos que enviei", photos.length);
    typing(false); setStatus("online");
    const p = { tema: (r.tema || a.text || "").trim().slice(0, 90), objetivo: r.objetivo || a.text || "", tipo: ["short", "long", "combo"].includes(r.tipo) ? r.tipo : "",
      duracao: +r.duracao || 0, formato: FORMATOS.includes(r.formato) ? r.formato : FORMATOS[0], visual: VIS[r.visual] ? r.visual : "", photos, idioma: IDIOMAS.some(i => i[0] === r.idioma) ? r.idioma : "Português" };
    await say(e(r.reacao || "Boa ideia!") + (photos.length ? ` Vou usar as suas ${photos.length > 1 ? photos.length + " fotos" : "foto"} no vídeo. 📸` : ""));
    // canal: só na primeira vez
    if (!S.config) {
      const as = await ask("Sobre o que é o seu <b>canal</b> ou a sua <b>marca</b>? (Pergunto só desta vez.)", { chips: chipList([r.assunto, ...(r.sugestoes_assunto || [])]) });
      const pu = await ask("E pra <b>quem</b> são os seus vídeos?", { chips: chipList([r.publico, ...(r.sugestoes_publico || []), "Público geral"]) });
      S.config = { nicho: as.v || as.text, publico: pu.v || pu.text, formato: p.formato, gancho: "", voz: "", duracao: 10, idioma: p.idioma, visual: p.visual || "documentario", ipm: 3 }; save(); renderProd();
    }
    if (!p.visual) {
      const vi = await ask("Qual <b>estilo visual</b> combina mais?", { chips: VISUAIS.map(v => ({ v: v[0], label: v[1] })).concat([{ v: "", label: "✨ Escolha por mim" }]) });
      p.visual = vi.v || (VISUAIS.find(v => v[1].toLowerCase() === (vi.text || "").toLowerCase()) || [S.config.visual])[0] || "documentario";
    }
    if (!p.tipo) {
      const ti = await ask("Que <b>tipo</b> de vídeo?", { chips: [{ v: "short", label: "📱 Short / Reels / Stories", sub: "vertical, até 1 min" }, { v: "long", label: "🎬 Vídeo longo", sub: "horizontal, YouTube" }, { v: "combo", label: "✨ Os dois", sub: "longo + Short do mesmo tema" }], text: false });
      p.tipo = ti.v;
    }
    if (p.tipo !== "short" && !p.duracao) {
      const du = await ask("Quanto tempo o vídeo longo deve ter?", { chips: [3, 5, 8, 10, 15].map(n => ({ v: n, label: n + " min" })) });
      p.duracao = +du.v || Math.max(1, Math.min(60, parseInt(du.text, 10) || 8));
    }
    // resumo e confirmação
    for (;;) {
      const c = await ask(`Fechado! Vou fazer ${p.tipo === "combo" ? "um <b>vídeo longo + Short</b>" : p.tipo === "short" ? "um <b>Short</b>" : `um <b>vídeo de ${p.duracao} min</b>`} sobre <b>“${e(p.tema)}”</b>, no estilo <b>${e(VIS[p.visual] || p.visual)}</b>, pra ${e(S.config.publico)}.`,
        { chips: [{ v: "go", label: "▶ Começar", main: true }, { v: "edit", label: "✏️ Mudar algo" }], text: false });
      if (c.v === "go") break;
      const w = await ask("O que você quer mudar?", { chips: [{ v: "tema", label: "O tema" }, { v: "tipo", label: "O tipo" }, { v: "visual", label: "O estilo visual" }, { v: "publico", label: "O público" }], text: false });
      if (w.v === "tema") { const t = await ask("Qual o tema, então?", {}); p.tema = t.text.slice(0, 90); p.objetivo = t.text; }
      if (w.v === "tipo") { const t = await ask("Que tipo?", { chips: [{ v: "short", label: "📱 Short" }, { v: "long", label: "🎬 Longo" }, { v: "combo", label: "✨ Os dois" }], text: false }); p.tipo = t.v; if (p.tipo !== "short" && !p.duracao) p.duracao = 8; }
      if (w.v === "visual") { const t = await ask("Qual estilo?", { chips: VISUAIS.map(v => ({ v: v[0], label: v[1] })), text: false }); p.visual = t.v; }
      if (w.v === "publico") { const t = await ask("Pra quem é?", {}); S.config.publico = t.text; save(); }
    }
    return p;
  }

  async function start(p) {
    S.config = { ...S.config, visual: p.visual, formato: p.formato, idioma: p.idioma || S.config.idioma, duracao: p.tipo === "short" ? S.config.duracao : p.duracao }; save();
    const idea = { id: Date.now() + Math.random(), tema: p.tema, angulo: "", origem: "Conversa", intencao: p.objetivo, comeco: "", meio: "", fim: "", mural: null };
    S.project = newProject(idea, p.tipo === "combo" ? "long" : p.tipo);
    S.project.chat = { combo: p.tipo === "combo" };
    save(); renderProd(); window.onionTrack && onionTrack("projeto");
    CH.photos = p.photos || [];
    courier("ideias", "titulos");
  }

  /* ---------- produção, etapa por etapa ---------- */
  async function step(label, fn, ok, tries = 2) {
    for (let t = 1; ; t++) {
      const w = work(label);
      try { await fn(); } catch (er) { if (er && (er.code === "stopped" || er.code === "cancelled")) { w.fail("parado"); throw er; } }
      if (ok()) { w.done(); return; }
      const msg = firstErr() || `${label}: não deu certo`;
      w.fail(msg);
      if (t < tries) continue;
      const a = await ask("Deu um problema nessa etapa. O que fazemos?", { chips: [{ v: "again", label: "🔁 Tentar de novo", main: true }, { v: "open", label: "Abrir o escritório" }], text: false });
      if (a.v === "open") { openPanel(panelOf(label)); await ask("Quando terminar por lá, me avisa.", { chips: [{ v: "ok", label: "Pronto, continuar" }], text: false }); if (ok()) return; }
      t = 0;
    }
  }
  const panelOf = l => /t[ií]tulo/i.test(l) ? "titulos" : /roteiro/i.test(l) ? "roteiro" : /descri/i.test(l) ? "descricao" : /imag|capa|lista/i.test(l) ? "imagens" : /narra|voz/i.test(l) ? "narracao" : "montagem";
  const go = async (k, s) => { try { await walk(k, s); } catch (er) {} };

  async function doTitulos(P) {
    if (P.done.titulos) return;
    await go("titulos", "indo pra Torre dos Títulos");
    await step("A Torre dos Títulos está criando 10 títulos", () => runTitulos(), () => P.titles.length > 0 && !ui.titErr);
    const top = P.titles.slice(0, 5);
    const a = await ask("Escolha o <b>título</b>. Ele define o vídeo inteiro:", { chips: top.map((t, i) => ({ v: i, label: t.titulo, sub: t.gatilho })).concat([{ v: "more", label: "Ver mais opções" }, { v: "auto", label: "✨ Escolha por mim" }]), cards: true, placeholder: "Ou escreva o seu título…" });
    let title = null;
    if (a.v === "more") { const b = await ask("Mais opções:", { chips: P.titles.slice(5).map((t, i) => ({ v: i + 5, label: t.titulo, sub: t.gatilho })), cards: true }); title = b.chip ? P.titles[b.v].titulo : b.text; }
    else if (a.v === "auto") { const d = await decide(`Qual título usar para o vídeo sobre “${P.idea.tema}”?`, P.titles.map(t => t.titulo)); title = P.titles[d.i].titulo; await say(`Fui de <b>“${e(title)}”</b>. ${e(d.motivo)}`); }
    else title = a.chip ? P.titles[a.v].titulo : a.text;
    P.title = title; P.done.titulos = true; save(); renderProd(); courier("titulos", "roteiro");
  }
  async function doRoteiro(P) {
    if (P.done.roteiro) return;
    await go("roteiro", "indo pro Escritório de Roteiros");
    await step("O Escritório de Roteiros está escrevendo", () => runRoteiro(), () => P.script.length >= nBlocks() && !ui.rotErr, 3);
    for (;;) {
      const full = scriptText(), short = full.length > 420 ? full.slice(0, 400).replace(/\s+\S*$/, "") + "…" : full;
      const a = await ask(`Roteiro pronto (${wc(full)} palavras). O começo:<blockquote>${e(short)}</blockquote>`, { chips: [{ v: "ok", label: "👍 Aprovar", main: true }, { v: "read", label: "📄 Ler inteiro" }, { v: "change", label: "✏️ Pedir mudança" }], placeholder: "Ou escreva o que mudar…" });
      if (a.v === "ok") break;
      if (a.v === "read") { await say(`<details open><summary>Roteiro completo</summary><div class="ch-script">${e(full).replace(/\n/g, "<br>")}</div></details>`); continue; }
      const instr = a.v === "change" ? (await ask("O que você quer mudar no roteiro?", { placeholder: "Ex.: deixa o começo mais forte e fala do preço no final" })).text : a.text;
      if (!instr) continue;
      await step("Reescrevendo o roteiro", async () => { for (let i = 0; i < P.script.length; i++) await rewriteBlock(i, instr); }, () => !ui.rotErr);
    }
    P.done.roteiro = true; save(); renderProd(); courier("roteiro", "descricao");
  }
  async function doDescricao(P) {
    if (P.done.descricao) return;
    await go("descricao", "indo pra Redação");
    await step("A Redação está escrevendo a descrição e as hashtags", () => runDescricao(), () => !!(P.description || "").trim() && !ui.desErr);
    P.done.descricao = true; save(); renderProd(); courier("descricao", "imagens");
  }
  async function doCapa(P) {
    if (P.done.capa || P.kind === "short") return;
    await go("imagens", "criando a capa");
    await step("O Marketing está criando a capa", () => runCapa(), () => (P.thumbs || []).length > 0);
    const ok = P.thumbs.map((_, i) => i).filter(i => !AI.stageReady("image") || P.thumbImg[i] === "ok");
    if (!ok.length) { P.thumbSel = 0; P.done.capa = true; save(); return; }
    const chips = [];
    for (const i of ok) { const b = await Store.get(mkey(P.id, "thumb", i)); chips.push({ v: i, label: P.thumbs[i], img: b ? URL.createObjectURL(b) : null }); }
    const a = await ask("Qual <b>capa</b> você prefere?", { chips: chips.concat([{ v: "auto", label: "✨ Escolha por mim" }]), cards: true, text: false });
    P.thumbSel = a.v === "auto" ? ok[0] : a.v; P.done.capa = true; save(); renderProd();
  }
  async function doImagens(P) {
    if (P.done.imagens) return;
    await go("imagens", "indo pra Imagens e Marketing");
    if (isColagem(P)) {
      if (!P.board) await step("A equipe está lendo o roteiro e listando as imagens", () => runColagem(), () => !!P.board);
      // as fotos da pessoa entram primeiro
      if (CH.photos && CH.photos.length) {
        const slots = P.board.assets.filter(a => a.img !== "ok");
        for (let i = 0; i < Math.min(slots.length, CH.photos.length); i++) await saveOwn(P, slots[i], CH.photos[i]);
        save(); await say(`📸 Coloquei as suas ${CH.photos.length > 1 ? CH.photos.length + " fotos" : "foto"} no vídeo.`); CH.photos = [];
      }
      const miss = () => P.board.assets.filter(a => a.img !== "ok").map(a => a.id);
      if (miss().length) await step(`Buscando ${miss().length} imagens grátis`, async () => { for (let t = 0; t < 2 && miss().length; t++) await drawAssets(miss(), "auto"); }, () => P.board.assets.some(a => a.img === "ok"));
    } else {
      if (!P.scenes.length) await step("Planejando as cenas", () => runImagens(), () => P.scenes.length > 0);
      if (AI.stageReady("image")) await step("Desenhando as cenas", async () => { for (let t = 0; t < 2 && P.scenes.some(s => s.img !== "ok"); t++) await drawScenes(P.scenes.map((s, i) => i).filter(i => P.scenes[i].img !== "ok")); }, () => P.scenes.some(s => s.img === "ok"));
    }
    // mostra as imagens
    const urls = [];
    if (isColagem(P)) { for (const a of P.board.assets.slice(0, 12)) { if (a.img !== "ok") continue; const b = await Store.get(mkey(P.id, "asset", a.id)); if (b) urls.push(URL.createObjectURL(b)); } }
    else { for (let i = 0; i < Math.min(12, P.scenes.length); i++) { const b = await Store.get(mkey(P.id, "scene", i)); if (b) urls.push(URL.createObjectURL(b)); } }
    const a = await ask(`Imagens prontas:${urls.length ? `<div class="ch-grid">${urls.map(u => `<img src="${u}" alt="">`).join("")}</div>` : ""}`,
      { chips: [{ v: "ok", label: "👍 Ficaram boas", main: true }, { v: "open", label: "🔁 Quero trocar alguma" }], text: false });
    if (a.v === "open") { openPanel("imagens"); await ask("Troque no escritório e me avise quando terminar.", { chips: [{ v: "ok", label: "Pronto, continuar", main: true }], text: false }); closePanel(); }
    P.done.imagens = true; save(); renderProd(); courier("imagens", "narracao");
  }
  const MOODS = [["empolgante", "🔥 Empolgante", "animada, enérgica, empolgada, vibrante"], ["emocionante", "🎭 Emocionante", "emotiva, dramática, profunda, intensa"], ["calma", "😌 Calma", "calma, suave, tranquila, leve"], ["seria", "🎙 Séria / documentário", "firme, grave, informativa, séria"]];
  async function doNarracao(P) {
    if (P.done.narracao) return;
    await go("narracao", "indo pro Estúdio de Narração");
    if (!P.voice) {
      const prov = AI.get().voice.provider;
      let vs = voiceCache[prov]; if (!vs) { try { vs = await Voice.list(); voiceCache[prov] = vs; } catch (er) { vs = []; } }
      const m = await ask("Que tipo de <b>voz</b> combina com esse vídeo?", { chips: MOODS.map(x => ({ v: x[0], label: x[1] })).concat([{ v: "auto", label: "✨ Escolha por mim" }]), placeholder: "Ou descreva a voz…" });
      const g = await ask("Masculina ou feminina?", { chips: [{ v: "masculina", label: "Masculina" }, { v: "feminina", label: "Feminina" }, { v: "", label: "Tanto faz" }], text: false });
      let pool = vs.filter(v => !g.v || v.gender === g.v || v.gender === "neutra"); if (!pool.length) pool = vs;
      const mood = m.v === "auto" ? "a que combina melhor com o tema" : (MOODS.find(x => x[0] === m.v) || [0, 0, m.text])[2];
      let pick = [];
      if (pool.length > 3) {
        try { const r = await AI.json(`Escolha as 3 vozes que combinam melhor com: ${mood}. Vídeo: “${P.title}”. Vozes:\n${pool.slice(0, 60).map((v, i) => `${i + 1}. ${v.name} (${v.gender}; ${v.desc})`).join("\n")}\nResponda só com JSON: {"escolhas":[números]}`, { tier: "quick" });
          pick = (r.escolhas || []).map(n => pool[(+n || 1) - 1]).filter(Boolean); } catch (er) {}
      }
      if (!pick.length) pick = pool.slice(0, 3);
      const sample = v => async () => {
        stopAudio(); const c = AI.get(), skey = `sample:${c.voice.provider}:${c.voice.model}:${v.id}:${P.config.idioma}`;
        let url = v.preview || sampleUrls[skey]; if (!url) { const cached = await Store.get(skey); if (cached) url = sampleUrls[skey] = URL.createObjectURL(cached); }
        if (!url) { const r = await Voice.synth("Olá! Esta é a minha voz, e é assim que eu vou narrar o seu vídeo.", { voiceId: v.id, speed: 1, lang: LANG_EN[P.config.idioma], idioma: P.config.idioma }); await Store.put(skey, r.blob); url = sampleUrls[skey] = URL.createObjectURL(r.blob); }
        playing = new Audio(url); await playing.play();
      };
      const a = await ask("Separei estas. Toque no ▶ pra ouvir e escolha:", { chips: pick.slice(0, 3).map(v => ({ v: v.id, label: v.name, sub: v.desc, sample: sample(v) })), text: false });
      stopAudio();
      const v = pick.find(x => x.id === a.v) || pick[0]; P.voice = v.id; P.voiceName = v.name; save();
    }
    await step("O Estúdio está gravando a narração", () => (P.narr && P.narr.voiceId === P.voice && P.narr.chunks.some(c => c.st === "ok")) ? runNarracao(true) : runNarracao(false), () => !!P.narration, 3);
    P.done.narracao = true; save(); renderProd(); courier("narracao", "montagem");
  }
  async function doMontagem(P) {
    const w = work("O OnionCut está montando e renderizando o vídeo");
    try { await apMontagem(); } catch (er) { w.fail(er.message || "A montagem falhou"); throw er; }
    w.done("✓ Vídeo montado e renderizado");
  }
  async function deliver() {
    const L = S.library[0]; if (!L) return;
    const b = L.render && L.render.stored ? await Store.get(mkey(L.id, "video", 0)) : null;
    const m = await say(`🎉 <b>Seu vídeo está pronto!</b>${b ? `<video controls playsinline src="${URL.createObjectURL(b)}" class="ch-video ${L.kind === "short" ? "v" : ""}"></video>` : ""}<p class="ch-mini">“${e(L.title)}” · guardado na Biblioteca</p>`);
    const a = await ask("E agora?", { chips: [b ? { v: "dl", label: "⬇ Baixar o vídeo", main: true } : null, { v: "pack", label: "📦 Baixar tudo (vídeo, capa, descrição)" }, { v: "copy", label: "📋 Copiar a descrição" }, { v: "new", label: "➕ Criar outro vídeo" }].filter(Boolean), text: false });
    if (a.v === "dl") saveBlob(b, `${slug(L.title)}.mp4`);
    if (a.v === "pack") downloadPack(L, document.createElement("button"));
    if (a.v === "copy") navigator.clipboard?.writeText(`${L.title}\n\n${L.description || ""}\n\n${(L.hashtags || []).join(" ")}`).then(() => toast("Descrição copiada"));
    if (a.v !== "new") { await ask("Quando quiser, é só me chamar.", { chips: [{ v: "new", label: "➕ Criar outro vídeo", main: true }], text: false }); }
  }

  async function produce() {
    let P = S.project;
    await doTitulos(P); await doRoteiro(P); await doDescricao(P); await doCapa(P); await doImagens(P); await doNarracao(P);
    const combo = P.chat && P.chat.combo;
    await doMontagem(P);
    if (combo && S.library[0] && S.library[0].kind !== "short") {
      await say("Agora o <b>Short</b> do mesmo tema. Esse eu faço sozinho, com a mesma voz. 😉");
      const L = S.library[0]; await apDerivedShort(L); P = S.project; Object.assign(P, { voice: L.voice, voiceName: L.voiceName });
      for (const [lab, f] of [["Títulos do Short", apTitulos], ["Roteiro do Short", apRoteiro], ["Descrição do Short", apDescricao], ["Imagens do Short", apImagens], ["Narração do Short", apNarracao], ["Montando o Short", apMontagem]]) { const w = work(lab); try { await f(); w.done(); } catch (er) { w.fail(er.message || "falhou"); throw er; } }
      if (S.library[0] && S.library[0].kind === "short" && S.library[1] && S.library[1].kind !== "short") { const sh = S.library.shift(); S.library[0].sub = sh; save(); }
    }
  }

  async function storyFlow(a) {
    const vid = a.files.find(f => f.type.startsWith("video")), media = a.files.filter(f => f !== vid);
    await say("Recebi o seu vídeo! 🎬 Vou editar ele pra você: cortar as pausas, colocar legendas, textos de destaque e trilha.");
    const T = story(); Object.assign(T, { hasSrc: true, srcName: vid.name, study: null, result: null, desc: a.text || "", media: [] });
    await Store.put(`st${T.id}:src`, vid);
    for (const [i, f] of media.entries()) { const id = "m" + (i + 1); await Store.put(`st${T.id}:${id}`, f); T.media.push({ id, name: f.name, type: f.type || "image/jpeg" }); }
    if (!T.desc) { const d = await ask("O que você quer transmitir com esse vídeo?", { placeholder: "Ex.: propaganda do nosso sérum, chamar pro WhatsApp no final" }); T.desc = d.text; }
    const dd = await ask("Pra onde vai esse vídeo?", { chips: DESTINOS.map(d => ({ v: d, label: d })), text: false }); T.dest = dd.v; save();
    if (!AI.get().keys.google) { await say("Pra assistir e entender o vídeo, a equipe usa o Gemini do Google. Vamos ligar:"); freeKeyModal(); while (!AI.get().keys.google) await wait(500); }
    await go("stories", "indo pro Estúdio de Stories");
    const w = work("A equipe está assistindo o seu vídeo"); await runStudy();
    if (!T.study) { w.fail(ui.stErr || "o estudo falhou"); return; }
    w.done(`✓ Entendi o vídeo: ${e(T.study.resumo || "")}`);
    const ok = await ask("Posso montar?", { chips: [{ v: "go", label: "🎬 Montar o vídeo", main: true }, { v: "open", label: "Ajustar antes (abre o estúdio)" }], text: false });
    if (ok.v === "open") { openPanel("stories"); return; }
    const w2 = work("Montando o seu vídeo"); await runStoryRender();
    if (!T.result) { w2.fail(ui.stErr || "a montagem falhou"); return; }
    w2.done("✓ Vídeo montado");
    const b = await Store.get(mkey(T.id, "video", 0));
    await say(`🎉 <b>Pronto!</b>${b ? `<video controls playsinline src="${URL.createObjectURL(b)}" class="ch-video ${T.result.W > T.result.H ? "" : "v"}"></video>` : ""}${T.study.legenda_post ? `<p class="ch-mini">Legenda sugerida: ${e(T.study.legenda_post)}</p>` : ""}`);
    if (b) { const x = await ask("Quer baixar?", { chips: [{ v: "dl", label: "⬇ Baixar o vídeo", main: true }, { v: "no", label: "Depois" }], text: false }); if (x.v === "dl") saveBlob(b, "story.mp4"); }
  }

  async function main() {
    if (CH.running) return; CH.running = true; AP.stop = false;
    for (;;) {
      try {
        await needKey();
        if (S.project) {
          const P = S.project, a = await ask(`Você tem um vídeo em produção: <b>“${e(P.title || P.idea.tema)}”</b>. Continuamos de onde parou?`, { chips: [{ v: "go", label: "▶ Continuar", main: true }, { v: "new", label: "🗑 Começar outro" }], text: false });
          if (a.v === "new") { Store.delPrefix(`p${P.id}:`); S.project = null; save(); renderProd(); }
        }
        if (!S.project) {
          const a = await askIdea();
          if ((a.files || []).some(f => f.type.startsWith("video"))) { await storyFlow(a); continue; }
          const p = await plan(a); await start(p);
          await say("Bora! 🚀 Acompanhe a equipe trabalhando no parque. Eu te chamo quando precisar decidir algo.");
        }
        await produce();
        await deliver();
      } catch (er) {
        if (er && er.code === "stopped") { await say("Parei. Quando quiser, continuamos."); }
        else { await say(`<span class="ch-err">⚠ ${e((er && er.message) || "Algo deu errado.")}</span>`); }
        await ask("O que fazemos?", { chips: [{ v: "go", label: "🔁 Tentar de novo", main: true }], text: false });
      }
    }
  }
  window.onionChat = { main, ask, say, answer, state: CH };
  // começa sozinho (a demonstração chama quando quer)
  if (!window.ONION_DEMO) setTimeout(main, 600);
})();
