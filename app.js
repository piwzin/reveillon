import { acertar } from "./calc.js?v=8";
const API = "https://vznessvujwfmgdtdrgqi.supabase.co/functions/v1/rv";
const $ = (s, el = document) => el.querySelector(s);
const app = $("#app"), dlg = $("#dlg");
const reais = (c) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const centavos = (t) => { t = String(t).replace(/[^\d,.-]/g, ""); if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); return Math.round(Number(t) * 100); };
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
let senha = ler("rv_senha") || "", dados = null, aba = "despesas", timer;
const abertos = new Set();

function avisar(t) {
  const a = $("#aviso"); (dlg.open ? dlg : document.body).append(a);
  a.textContent = t; a.style.display = "block";
  clearTimeout(timer); timer = setTimeout(() => (a.style.display = "none"), 4000);
}
async function api(acao, extra = {}) {
  let r, j;
  // Só as leituras têm limite de tempo: cortar uma gravação no meio poderia duplicar a despesa.
  const signal = acao === "status" || acao === "carregar" ? AbortSignal.timeout(20000) : undefined;
  try {
    r = await fetch(API, { signal, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao, senha, ...extra }) });
    j = await r.json().catch((e) => { if (signal?.aborted) throw e; return {}; });
  } catch { throw Object.assign(new Error("Não consegui conectar. Confira o sinal ou troque entre Wi-Fi e 4G."), { rede: true }); }
  if (!r.ok) { if (r.status === 401 && dados) sair(); throw new Error(j.erro || "Algo deu errado."); }
  return j;
}
// Executa uma ação travando o botão e mostrando o erro, se houver.
async function tentar(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { avisar(e.message); } finally { if (btn) btn.disabled = false; }
}
async function carregar() { dados = await api("carregar"); desenhar(); }
function falhou(e) { app.innerHTML = `<p class="vazio">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Tentar de novo</button>`; }
function sair() { senha = ""; dados = null; gravar("rv_senha", null); dlg.close(); entrar(); }

async function entrar() {
  $("#nav").hidden = $("#mais").hidden = $("#caixaTotal").hidden = true;
  let temSenha;
  try { ({ temSenha } = await api("status")); }
  catch (e) { return falhou(e); }
  app.innerHTML = `<form class="card"><h2>${temSenha ? "Entrar" : "Crie a senha do grupo"}</h2>
    <small>${temSenha ? "Peça a senha pra quem te mandou o link." : "Ela protege o site. Mande junto com o link só pra galera."}</small>
    <label for="s">Senha do grupo</label><input id="s" type="password" minlength="6" required autocomplete="current-password">
    <button class="btn">${temSenha ? "Entrar" : "Criar e entrar"}</button></form>`;
  $("form", app).onsubmit = (ev) => {
    ev.preventDefault();
    tentar($(".btn", app), async () => {
      senha = $("#s").value;
      if (!temSenha) await api("criarSenha");
      await carregar(); gravar("rv_senha", senha);
    });
  };
}

const nome = (id) => esc(dados.pessoas.find((p) => p.id === id)?.nome ?? "?");
const soma = (d) => d.itens.reduce((s, i) => s + i.valor, 0);

function desenhar() {
  const { pessoas, despesas } = dados, quitacoes = dados.quitacoes ?? [], c = acertar(pessoas, despesas, quitacoes);
  $("#nav").hidden = $("#caixaTotal").hidden = false;
  $("#mais").hidden = aba !== "despesas";
  $("#total").textContent = reais(c.total);
  $("#resumo").textContent = `${despesas.length} despesa(s)\n${pessoas.length} pessoa(s)`;
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.aba === aba));

  if (aba === "despesas") {
    app.innerHTML = `<h2>Despesas</h2>` + (despesas.map((d) => `<div class="card" data-id="${d.id}">
      <div class="linha"><div><b>${esc(d.titulo)}</b><br><small>${nome(d.pagador_id)} pagou · ${d.itens.length} item(ns)${d.foto ? " · 📷" : ""}</small></div>
      <span class="valor">${reais(soma(d))}</span></div></div>`).join("")
      || `<p class="vazio">Nada lançado ainda.<br>${pessoas.length ? "Toque no + pra fotografar uma nota." : "Comece cadastrando a turma em Galera."}</p>`);
    app.querySelectorAll("[data-id]").forEach((el) => (el.onclick = () => editarDespesa(despesas.find((d) => d.id === el.dataset.id))));
  }
  if (aba === "pessoas") {
    app.innerHTML = `<h2>Galera</h2>` + (pessoas.map((p) => `<div class="card linha" data-id="${p.id}"><div><b>${esc(p.nome)}</b><br>
      <small>${p.pix ? "Pix: " + esc(p.pix) : "Sem Pix"}</small></div><span class="fraco">editar</span></div>`).join("")
      || `<p class="vazio">Cadastre todo mundo que vai rachar.</p>`) + `<button class="btn" id="novaP">Adicionar pessoa</button>`;
    app.querySelectorAll("[data-id]").forEach((el) => (el.onclick = () => editarPessoa(pessoas.find((p) => p.id === el.dataset.id))));
    $("#novaP").onclick = () => editarPessoa();
  }
  if (aba === "acerto") {
    // Quem está neste aparelho: só essa pessoa vê os botões de quitar o que tem a receber.
    const sou = ler("rv_sou");
    const linha = (id, t, sinal = 1) => `<div class="linha det"><b>${nome(id)}</b><span class="valor">${reais(t.valor)}</span></div>` +
      t.detalhes.map((x) => `<small class="linha"><span>${esc(x.titulo)}${x.valor * sinal < 0 ? " (abate)" : ""}</span><span>${reais(x.valor)}</span></small>`).join("");
    app.innerHTML = `<h2>Acerto</h2><p class="fraco">Toque no nome pra ver os Pix.</p>
      <label for="sou">Quem é você?</label><select id="sou" style="margin-bottom:12px"><option value="">Escolha pra quitar o que você recebe…</option>${pessoas.map((p) => `<option value="${p.id}" ${p.id === sou ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>` + pessoas.map((p) => {
      const paga = c.pix.filter((t) => t.de === p.id), recebe = c.pix.filter((t) => t.para === p.id);
      const soma = (l) => l.reduce((s, t) => s + t.valor, 0);
      const saldo = soma(recebe) - soma(paga);
      const status = paga.length && recebe.length ? `paga ${reais(soma(paga))} · recebe ${reais(soma(recebe))}` : saldo < 0 ? `paga ${reais(-saldo)}` : saldo > 0 ? `recebe ${reais(saldo)}` : "tudo certo ✓";
      const corpo = paga.map((t) => {
        const chave = pessoas.find((x) => x.id === t.para)?.pix;
        return `<small>Passar para</small>${linha(t.para, t)}` + (chave ? `<button class="btn sec" data-pix="${esc(chave)}">Copiar Pix de ${nome(t.para)}</button>` : `<small>Sem Pix cadastrado</small>`);
      }).join("") + (recebe.length ? `<small>Vai receber de</small>${recebe.map((t) => linha(t.de, t) + (p.id === sou ? `<button class="btn" data-quitar="${t.de}|${t.para}|${t.valor}">✓ Recebi de ${nome(t.de)}</button>` : "")).join("")}` : "") +
        quitacoes.filter((q) => q.para_id === p.id).map((q) => `<div class="linha quitado"><span>✓ Recebido de ${nome(q.de_id)} · ${reais(q.valor)}</span>${p.id === sou ? `<button class="desfazer" data-desfazer="${q.id}">Desfazer</button>` : ""}</div>`).join("") +
        quitacoes.filter((q) => q.de_id === p.id).map((q) => `<div class="quitado">✓ Pago a ${nome(q.para_id)} · ${reais(q.valor)}</div>`).join("");
      return `<details class="card" data-p="${p.id}" ${abertos.has(p.id) ? "open" : ""}><summary class="linha"><b>${esc(p.nome)}</b><span class="status">${status}</span></summary>
        <div class="corpo">${corpo || "<small>Não precisa passar nada.</small>"}<small>Parte no rateio: ${reais(c.porPessoa[p.id].deve)} · Pagou: ${reais(c.porPessoa[p.id].pagou)}</small></div></details>`;
    }).join("") + (pessoas.length ? `<button class="btn" id="zap">Mandar resumo no WhatsApp</button>` : `<p class="vazio">Cadastre a galera primeiro.</p>`);
    if (pessoas.length) $("#sou").onchange = (e) => { gravar("rv_sou", e.target.value || null); if (e.target.value) abertos.add(e.target.value); desenhar(); };
    app.querySelectorAll("details").forEach((el) => (el.ontoggle = () => (el.open ? abertos.add(el.dataset.p) : abertos.delete(el.dataset.p))));
    app.querySelectorAll("[data-pix]").forEach((b) => (b.onclick = () => tentar(b, async () => { await navigator.clipboard.writeText(b.dataset.pix); avisar("Pix copiado."); })));
    app.querySelectorAll("[data-quitar]").forEach((b) => (b.onclick = () => {
      const [de, para, valor] = b.dataset.quitar.split("|");
      const n = (id) => pessoas.find((x) => x.id === id).nome;
      if (confirm(`${n(para)}, confirma que recebeu ${reais(+valor)} de ${n(de)}?`)) tentar(b, async () => { await api("quitar", { de, para, valor: +valor }); await carregar(); avisar("Dívida quitada."); });
    }));
    app.querySelectorAll("[data-desfazer]").forEach((b) => (b.onclick = () => confirm("Desfazer essa quitação? A dívida volta a aparecer.") && tentar(b, async () => { await api("desfazerQuitacao", { id: b.dataset.desfazer }); await carregar(); })));
    if (pessoas.length)
    $("#zap").onclick = () => {
      const n = (id) => pessoas.find((p) => p.id === id).nome;
      const msg = [`*Réveillon — total ${reais(c.total)}*`, "", ...c.pix.map((t) => `${n(t.de)} → ${n(t.para)}: ${reais(t.valor)}`)].join("\n");
      open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
    };
  }
  if (aba === "ajustes") {
    app.innerHTML = `<h2>Ajustes</h2><form class="card"><b>Leitura de notas (Gemini)</b><br>
      <small>${dados.temChave ? "✅ Chave salva. Cole outra só se quiser trocar." : "Crie uma chave em aistudio.google.com/apikey e cole aqui."}</small>
      <label for="k">Chave da API</label><input id="k" type="password" autocomplete="off" required>
      <button class="btn">Salvar chave</button></form>
      <button class="btn sec" id="att">Atualizar dados</button><button class="btn perigo" id="sair">Sair deste aparelho</button>`;
    $("form", app).onsubmit = (ev) => { ev.preventDefault(); tentar($(".btn", app), async () => { await api("salvarChave", { chave: $("#k").value }); await carregar(); avisar("Chave salva."); }); };
    $("#att").onclick = (e) => tentar(e.target, async () => { await carregar(); avisar("Atualizado."); });
    $("#sair").onclick = sair;
  }
}

function abrir(html) {
  dlg.innerHTML = `<div class="topo"><button type="button" class="fechar" data-fechar aria-label="Fechar">×</button></div>` + html;
  dlg.showModal(); dlg.scrollTop = 0;
  dlg.querySelectorAll("[data-fechar]").forEach((f) => (f.onclick = () => dlg.close()));
}

function editarPessoa(p) {
  abrir(`<form><h2>${p ? "Editar pessoa" : "Nova pessoa"}</h2>
    <label for="n">Nome</label><input id="n" required value="${esc(p?.nome)}">
    <label for="px">Chave Pix (opcional)</label><input id="px" value="${esc(p?.pix)}">
    <button class="btn">Salvar</button>${p ? `<button type="button" class="btn perigo" id="del">Remover</button>` : ""}
    <button type="button" class="btn sec" data-fechar>Cancelar</button></form>`);
  const feito = async () => { dlg.close(); await carregar(); };
  $("form", dlg).onsubmit = (ev) => { ev.preventDefault(); tentar($(".btn", dlg), async () => { await api("salvarPessoa", { id: p?.id, nome: $("#n").value, dias: p?.dias ?? 1, pix: $("#px").value }); await feito(); }); };
  if (p) $("#del").onclick = (e) => confirm(`Remover ${p.nome}?`) && tentar(e.target, async () => { await api("apagarPessoa", { id: p.id }); await feito(); });
}

function novaDespesa() {
  if (!dados.pessoas.length) { aba = "pessoas"; desenhar(); return avisar("Cadastre as pessoas primeiro."); }
  abrir(`<h2>Nova despesa</h2><button class="btn" id="cam">📷 Fotografar nota fiscal</button>
    <button class="btn sec" id="mao">Lançar à mão</button><button class="btn perigo" data-fechar>Cancelar</button>`);
  $("#cam").onclick = () => { if (!dados.temChave) return avisar("Coloque a chave do Gemini em Ajustes."); $("#foto").click(); };
  $("#mao").onclick = () => editarDespesa();
}

// Reduz a foto antes de enviar, pra subir rápido no 4G.
async function comprimir(arquivo) {
  const img = await createImageBitmap(arquivo);
  const e = Math.min(1, 2000 / Math.max(img.width, img.height));
  const cv = Object.assign(document.createElement("canvas"), { width: img.width * e, height: img.height * e });
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", 0.82).split(",")[1];
}
$("#foto").onchange = async (ev) => {
  const arquivo = ev.target.files[0]; ev.target.value = "";
  if (!arquivo) return;
  abrir(`<p class="vazio">Lendo a nota… pode levar alguns segundos.</p>`);
  try {
    const imagem = await comprimir(arquivo);
    const n = await api("lerNota", { imagem });
    if (!dlg.open) return;
    if (!n.itens.length) throw new Error("Não achei itens. Tire outra foto, mais de perto e com luz.");
    editarDespesa({ titulo: n.loja || "Nota fiscal", origem: "nota", imagem, totalNota: n.total, itens: n.itens.map((i) => ({ ...i, todos: true, pessoas: [] })) });
  } catch (e) { dlg.close(); avisar(e.message); }
};

function editarDespesa(d) {
  const itens = d ? d.itens.map((i) => ({ ...i, pessoas: [...i.pessoas], txt: (i.valor / 100).toFixed(2).replace(".", ",") })) : [{ nome: "", txt: "", todos: true, pessoas: [] }];
  const eu = d?.pagador_id ?? ler("rv_eu");
  if (dlg.open) dlg.close();
  abrir(`<form novalidate><h2>${d?.id ? "Editar despesa" : d?.imagem ? "Confira a nota" : "Nova despesa"}</h2>
    <label for="t">Descrição</label><input id="t" placeholder="Faxineira, docinhos, água…" value="${esc(d?.titulo)}">
    <label for="pg">Quem pagou</label><select id="pg"><option value="">Escolha…</option>${dados.pessoas.map((p) => `<option value="${p.id}" ${p.id === eu ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>
    ${d?.foto ? `<button type="button" class="btn sec" id="ver">Ver foto da nota</button>` : ""}
    <div id="itens"></div><button type="button" class="btn sec" id="add">+ Outro item</button>
    <p class="linha" style="margin-top:16px"><span id="conf" class="fraco"></span><span class="valor" id="sub"></span></p>
    <button class="btn" id="ok">Salvar despesa</button>${d?.id ? `<button type="button" class="btn perigo" id="del">Apagar despesa</button>` : ""}
    <button type="button" class="btn sec" data-fechar>Cancelar</button></form>`);
  const caixa = $("#itens", dlg);
  const subtotal = () => {
    const s = itens.reduce((t, i) => t + (centavos(i.txt) || 0), 0);
    $("#sub").textContent = reais(s);
    $("#conf").textContent = d?.totalNota && Math.abs(d.totalNota - s) > 1 ? `⚠️ A nota diz ${reais(d.totalNota)}. Confira os itens.` : "Soma dos itens";
  };
  const pintar = () => {
    caixa.innerHTML = itens.map((i, n) => `<div class="item" data-n="${n}"><div class="campos">
      <input class="nm" aria-label="Item" placeholder="Item" value="${esc(i.nome)}"><input class="vl" aria-label="Valor em reais" placeholder="0,00" inputmode="decimal" value="${esc(i.txt)}">
      <button type="button" class="x" aria-label="Remover item">×</button></div>
      <div class="chips"><button type="button" class="chip" data-p="todos" aria-pressed="${i.todos}">Todos</button>${dados.pessoas.map((p) => `<button type="button" class="chip" data-p="${p.id}" aria-pressed="${!i.todos && i.pessoas.includes(p.id)}">${esc(p.nome)}</button>`).join("")}</div></div>`).join("");
    subtotal();
  };
  pintar();
  caixa.oninput = (e) => { const i = itens[e.target.closest(".item").dataset.n]; if (e.target.matches(".nm")) i.nome = e.target.value; else i.txt = e.target.value; subtotal(); };
  caixa.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const n = +b.closest(".item").dataset.n, i = itens[n], p = b.dataset.p;
    if (!p) itens.splice(n, 1);
    else if (p === "todos") { i.todos = !i.todos; i.pessoas = []; }
    else { i.todos = false; i.pessoas = i.pessoas.includes(p) ? i.pessoas.filter((x) => x !== p) : [...i.pessoas, p]; }
    pintar();
  };
  $("#add").onclick = () => { itens.push({ nome: "", txt: "", todos: true, pessoas: [] }); pintar(); };
  $("form", dlg).onsubmit = (ev) => {
    ev.preventDefault();
    tentar($("#ok"), async () => {
      const titulo = $("#t").value.trim();
      const lista = itens.map((i) => ({ nome: i.nome.trim() || (itens.length === 1 ? titulo : ""), valor: centavos(i.txt), todos: i.todos, pessoas: i.pessoas }));
      await api("salvarDespesa", { id: d?.id, titulo, pagador_id: $("#pg").value, origem: d?.origem, imagem: d?.imagem, itens: lista });
      gravar("rv_eu", $("#pg").value); dlg.close(); await carregar(); avisar("Despesa salva.");
    });
  };
  if (d?.id) $("#del").onclick = (e) => confirm("Apagar essa despesa?") && tentar(e.target, async () => { await api("apagarDespesa", { id: d.id }); dlg.close(); await carregar(); });
  if (d?.foto) $("#ver").onclick = (e) => tentar(e.target, async () => { const { url } = await api("verFoto", { id: d.id }); e.target.outerHTML = `<img src="${esc(url)}" alt="Foto da nota" style="width:100%;border-radius:16px;margin-top:12px">`; });
}

$("#nav").onclick = (e) => { if (e.target.dataset.aba) { aba = e.target.dataset.aba; desenhar(); scrollTo(0, 0); } };
$("#mais").onclick = novaDespesa;
// Recarrega ao voltar pro site, pra ver o que os outros lançaram.
document.addEventListener("visibilitychange", () => { if (!document.hidden && dados && !dlg.open) carregar().catch(() => {}); });
window.iniciou = true;
if (senha) carregar().catch((e) => (e.rede ? falhou(e) : entrar())); else entrar();
