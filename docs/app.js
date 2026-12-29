"use strict";
const $ = (s) => document.querySelector(s);

// ---------- Toast no estilo do app (pílula gradiente) ----------
let toastTimer = null;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
}

// ---------- Barra de porcentagem suave (igual ao app) ----------
// Avança conforme as etapas reais, persegue o alvo sem pular,
// trava no teto da etapa até a resposta chegar e nunca volta.
class Progresso {
  constructor(id) {
    this.el = $(id);
    this.fill = this.el.querySelector(".prog-fill");
    this.pct = this.el.querySelector(".prog-pct");
    this.etapa = this.el.querySelector(".prog-etapa");
    this.detalhe = this.el.querySelector(".prog-detalhe");
    this.barra = this.el.querySelector(".barra");
    this.atual = 0; this.alvo = 0; this.timer = null;
  }
  iniciar(etapa) {
    this.el.hidden = false; this.el.classList.remove("erro");
    this.atual = 0; this.alvo = 6; this.detalhe.textContent = "";
    this.etapa.textContent = etapa;
    this.desenhar();
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (this.atual < this.alvo) {
        const passo = Math.max(0.35, (this.alvo - this.atual) * 0.09);
        this.atual = Math.min(this.alvo, this.atual + passo);
        this.desenhar();
      }
    }, 90);
  }
  avancar(alvo, etapa, detalhe) {
    this.alvo = Math.max(this.alvo, Math.min(95, alvo));
    if (etapa) this.etapa.textContent = etapa;
    if (detalhe !== undefined) this.detalhe.textContent = detalhe;
  }
  real(pct, etapa, detalhe) { // progresso medido de verdade (download/modelo)
    const v = Math.max(0, Math.min(99, pct));
    this.alvo = Math.max(this.alvo, v);
    this.atual = Math.max(this.atual, Math.min(v, this.atual + 14));
    if (etapa) this.etapa.textContent = etapa;
    if (detalhe !== undefined) this.detalhe.textContent = detalhe;
    this.desenhar();
  }
  concluir(etapa) {
    clearInterval(this.timer);
    this.atual = 100; this.alvo = 100;
    if (etapa) this.etapa.textContent = etapa;
    this.desenhar();
    setTimeout(() => { this.el.hidden = true; }, 1400);
  }
  falhar(etapa) {
    clearInterval(this.timer);
    this.el.classList.add("erro");
    this.etapa.textContent = etapa || "Algo deu errado 😕";
    this.desenhar();
    setTimeout(() => { this.el.hidden = true; }, 4200);
  }
  desenhar() {
    const v = Math.round(this.atual);
    this.fill.style.width = this.atual + "%";
    this.pct.textContent = v + "%";
    this.barra.setAttribute("aria-valuenow", v);
  }
}
const progBuscar = new Progresso("#prog-buscar");
const progDownload = new Progresso("#prog-download");
const progTranscrever = new Progresso("#prog-transcrever");

// ---------- Abas ----------
const abaBaixar = $("#aba-baixar"), abaTranscrever = $("#aba-transcrever");
function mostrarAba(baixar) {
  abaBaixar.classList.toggle("on", baixar);
  abaTranscrever.classList.toggle("on", !baixar);
  abaBaixar.setAttribute("aria-selected", baixar);
  abaTranscrever.setAttribute("aria-selected", !baixar);
  $("#painel-baixar").hidden = !baixar;
  $("#painel-transcrever").hidden = baixar;
}
abaBaixar.onclick = () => mostrarAba(true);
abaTranscrever.onclick = () => mostrarAba(false);

// ---------- Histórico local (igual ao app, salvo no navegador) ----------
const CHAVE_HIST = "vozly-historico";
function lerHistorico() {
  try { return JSON.parse(localStorage.getItem(CHAVE_HIST)) || []; } catch { return []; }
}
function salvarHistorico(item) {
  const lista = lerHistorico();
  lista.unshift({ ...item, data: Date.now() });
  try { localStorage.setItem(CHAVE_HIST, JSON.stringify(lista.slice(0, 20))); } catch { /* cheio: ignora */ }
  desenharHistorico();
}
function desenharHistorico() {
  const lista = lerHistorico();
  $("#historico-wrap").hidden = !lista.length;
  const ul = $("#historico");
  ul.innerHTML = "";
  lista.forEach((item, i) => {
    const li = document.createElement("li");
    const info = document.createElement("div"); info.className = "hist-info";
    const tit = document.createElement("div"); tit.className = "hist-titulo";
    tit.textContent = (item.tipo === "transcricao" ? "🎙️ " : "⬇️ ") + item.titulo;
    const data = document.createElement("div"); data.className = "hist-data";
    data.textContent = new Date(item.data).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
      + (item.detalhe ? " • " + item.detalhe : "");
    info.append(tit, data); li.appendChild(info);
    if (item.tipo === "transcricao" && item.texto) {
      const abrir = document.createElement("button"); abrir.textContent = "Abrir";
      abrir.onclick = () => {
        mostrarAba(false);
        trechos = item.trechos || [];
        const area = $("#texto"); area.value = item.texto; area.hidden = false;
        $("#acoes-texto").hidden = false;
        $("#status-transcrever").textContent = "Transcrição do histórico: " + item.titulo;
        area.scrollIntoView({ behavior: "smooth", block: "center" });
      };
      li.appendChild(abrir);
    }
    const apagar = document.createElement("button"); apagar.textContent = "🗑️";
    apagar.setAttribute("aria-label", "Apagar do histórico");
    apagar.onclick = () => {
      const l = lerHistorico(); l.splice(i, 1);
      localStorage.setItem(CHAVE_HIST, JSON.stringify(l));
      desenharHistorico();
    };
    li.appendChild(apagar);
    ul.appendChild(li);
  });
}
$("#limpar-historico").onclick = () => { localStorage.removeItem(CHAVE_HIST); desenharHistorico(); toast("Histórico limpo."); };
desenharHistorico();

// ---------- Baixar por link (cobalt, instâncias públicas gratuitas) ----------
const INSTANCIAS = [
  "https://rue-cobalt.xenon.zone/",
  "https://cobaltapi.cjs.nz/",
  "https://api.cobalt.liubquanti.click/"
];
let qualidade = "720";
let linkAtual = "";
let resolvidos = {}; // qualidade -> {url, filename, tamanho}

document.querySelectorAll(".q").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll(".q").forEach((x) => { x.classList.remove("sel"); x.setAttribute("aria-checked", "false"); x.innerHTML = x.innerHTML.replace(" ✓", ""); });
    b.classList.add("sel"); b.setAttribute("aria-checked", "true");
    if (!b.innerHTML.includes("✓")) b.firstChild.textContent += " ✓";
    qualidade = b.dataset.q;
  };
});

$("#colar").onclick = async () => {
  try { $("#link").value = await navigator.clipboard.readText(); toast("Link colado! 📋"); }
  catch { $("#status-baixar").textContent = "Não consegui acessar a área de transferência — cole o link manualmente."; }
};

function plataforma(url) {
  if (/tiktok\.com/i.test(url)) return "TikTok";
  if (/instagram\.com/i.test(url)) return "Instagram";
  if (/youtube\.com|youtu\.be/i.test(url)) return "YouTube";
  return null;
}
function idYoutube(url) {
  const m = url.match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}
function formatarTamanho(bytes) {
  if (!bytes || !isFinite(bytes)) return "";
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2).replace(".", ",") + " GB";
  return (bytes / 1048576).toFixed(1).replace(".", ",") + " MB";
}
function formatarDuracao(s) {
  if (!s || !isFinite(s)) return "";
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), seg = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(seg).padStart(2, "0");
}

async function resolver(url, q, aoTentar) {
  let ultimoErro = null;
  for (let i = 0; i < INSTANCIAS.length; i++) {
    if (aoTentar) aoTentar(i, INSTANCIAS.length);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 25000);
      const r = await fetch(INSTANCIAS[i], {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ url, videoQuality: q, filenameStyle: "pretty" }),
        signal: ctrl.signal
      });
      clearTimeout(t);
      const dados = await r.json().catch(() => null);
      if (!dados) { ultimoErro = new Error("resposta inválida"); continue; }
      if (dados.status === "tunnel" || dados.status === "redirect") {
        return { url: dados.url, filename: dados.filename || "vozly-video.mp4" };
      }
      if (dados.status === "picker" && dados.picker && dados.picker.length) {
        const v = dados.picker.find((p) => p.type === "video") || dados.picker[0];
        return { url: v.url, filename: "vozly-video.mp4" };
      }
      ultimoErro = new Error((dados.error && dados.error.code) || dados.status || "erro");
    } catch (e) { ultimoErro = e; }
  }
  throw ultimoErro || new Error("sem resposta");
}

async function tamanhoDoArquivo(url) {
  try {
    const r = await fetch(url, { method: "HEAD" });
    const n = Number(r.headers.get("content-length"));
    return n > 0 ? n : null;
  } catch { return null; }
}

async function garantirResolvido(q, prog) {
  if (resolvidos[q]) return resolvidos[q];
  const res = await resolver(linkAtual, q, (i, total) => {
    if (prog) prog.avancar(20 + i * (60 / total), i ? "Tentando outro caminho…" : "Conectando…");
  });
  res.tamanho = await tamanhoDoArquivo(res.url);
  resolvidos[q] = res;
  const sel = document.querySelector('.q[data-q="' + q + '"] .tam');
  if (sel && res.tamanho) sel.textContent = formatarTamanho(res.tamanho);
  return res;
}

function sondarDuracao(url) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const fim = (d) => { v.removeAttribute("src"); resolve(d); };
    const t = setTimeout(() => fim(null), 7000);
    v.preload = "metadata"; v.muted = true;
    v.onloadedmetadata = () => { clearTimeout(t); fim(v.duration); };
    v.onerror = () => { clearTimeout(t); fim(null); };
    v.src = url;
  });
}

$("#buscar").onclick = async () => {
  const url = $("#link").value.trim();
  const status = $("#status-baixar");
  $("#resultado").hidden = true;
  if (!url) { status.textContent = "Cole o link do vídeo primeiro."; toast("Cole o link do vídeo primeiro 📋"); return; }
  const plat = plataforma(url);
  if (!plat) { status.textContent = "Link não reconhecido. Cole um link do Instagram, TikTok ou YouTube."; return; }
  if (plat === "YouTube" && !idYoutube(url)) {
    status.textContent = "Isso parece um canal ou playlist — cole o link de um vídeo específico.";
    return;
  }
  linkAtual = url; resolvidos = {};
  status.textContent = "";
  $("#buscar").disabled = true;
  progBuscar.iniciar("Conectando ao " + plat + "…");
  try {
    const res = await garantirResolvido(qualidade, progBuscar);
    progBuscar.avancar(88, "Preparando as qualidades…");
    // tamanhos das outras qualidades em segundo plano (sem travar a tela)
    ["480", "720", "1080"].filter((q) => q !== qualidade)
      .forEach((q) => garantirResolvido(q).catch(() => {}));
    const img = $("#miniatura"), player = $("#player"), play = $("#play-preview");
    player.hidden = true; player.removeAttribute("src");
    const id = plat === "YouTube" ? idYoutube(url) : null;
    if (id) { img.src = "https://img.youtube.com/vi/" + id + "/hqdefault.jpg"; img.hidden = false; }
    else img.hidden = true;
    play.hidden = false;
    play.onclick = () => {
      img.hidden = true; play.hidden = true;
      player.src = res.url; player.hidden = false;
      player.play().catch(() => {});
    };
    $("#titulo-video").textContent = res.filename.replace(/\.mp4$/i, "");
    $("#meta-video").textContent = plat + (res.tamanho ? " • " + formatarTamanho(res.tamanho) : "");
    const dur = $("#duracao-video"); dur.hidden = true;
    sondarDuracao(res.url).then((d) => {
      if (d) { dur.textContent = formatarDuracao(d); dur.hidden = false; }
    });
    $("#resultado").hidden = false;
    progBuscar.concluir("Vídeo encontrado! 🎉");
    status.textContent = "Vídeo encontrado! Escolha a qualidade e toque em Baixar vídeo.";
  } catch {
    progBuscar.falhar("Não consegui buscar 😕");
    status.textContent = "Não consegui buscar esse vídeo agora — a plataforma pode ter bloqueado ou o vídeo é privado. Tente de novo em instantes ou use o app Android, que tem mais caminhos.";
  } finally { $("#buscar").disabled = false; }
};

// Download com progresso real (streaming) quando o servidor permite;
// senão, entrega pro navegador com progresso animado honesto.
async function baixarArquivo(res, prog) {
  try {
    const r = await fetch(res.url);
    if (!r.ok || !r.body) throw new Error("sem streaming");
    const total = Number(r.headers.get("content-length")) || res.tamanho || 0;
    const leitor = r.body.getReader();
    const partes = []; let recebido = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value); recebido += value.length;
      if (total) prog.real(recebido / total * 100, "Baixando o vídeo…",
        formatarTamanho(recebido) + " de " + formatarTamanho(total));
      else prog.avancar(90, "Baixando o vídeo…", formatarTamanho(recebido) + " baixados");
    }
    return new Blob(partes, { type: "video/mp4" });
  } catch {
    return null;
  }
}
function salvarBlob(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function baixarPeloNavegador(res) {
  const a = document.createElement("a");
  a.href = res.url; a.download = res.filename; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
}

async function fluxoDownload(transcreverDepois) {
  const status = $("#status-baixar");
  if (!linkAtual) return;
  $("#baixar").disabled = true; $("#baixar-transcrever").disabled = true;
  progDownload.iniciar("Preparando em " + qualidade + "p…");
  try {
    const res = await garantirResolvido(qualidade, progDownload);
    progDownload.avancar(15, "Baixando o vídeo…", res.tamanho ? "Tamanho: " + formatarTamanho(res.tamanho) : "");
    const blob = await baixarArquivo(res, progDownload);
    if (blob) {
      salvarBlob(blob, res.filename);
      progDownload.concluir("Download concluído! 🎉");
      status.textContent = "Vídeo salvo! Confira na pasta de downloads do aparelho.";
      toast("Vídeo baixado! ✅");
      salvarHistorico({ tipo: "download", titulo: res.filename, detalhe: qualidade + "p • " + formatarTamanho(blob.size) });
      if (transcreverDepois) {
        arquivoSel = new File([blob], res.filename, { type: "video/mp4" });
        mostrarArquivoSelecionado();
        mostrarAba(false);
        toast("Vídeo pronto! Transcrevendo… 🎙️");
        $("#transcrever").click();
      }
    } else {
      // servidor não deixou medir: navegador baixa direto
      progDownload.avancar(92, "Baixando pelo navegador…");
      baixarPeloNavegador(res);
      progDownload.concluir("Download iniciado! ⬇️");
      status.textContent = "Download iniciado pelo navegador! Se abrir em outra aba, toque e segure no vídeo para salvar."
        + (transcreverDepois ? " Depois escolha o arquivo na aba Transcrever." : "");
      salvarHistorico({ tipo: "download", titulo: res.filename, detalhe: qualidade + "p" });
      if (transcreverDepois) mostrarAba(false);
    }
  } catch {
    progDownload.falhar("O download falhou 😕");
    status.textContent = "O download falhou agora. Tente outra qualidade ou use o app Android.";
  } finally { $("#baixar").disabled = false; $("#baixar-transcrever").disabled = false; }
}
$("#baixar").onclick = () => fluxoDownload(false);
$("#baixar-transcrever").onclick = () => fluxoDownload(true);

// ---------- Transcrever no navegador (Whisper via Transformers.js) ----------
let arquivoSel = null, trechos = [];
function mostrarArquivoSelecionado() {
  $("#nome-arquivo").textContent = arquivoSel ? "📄 " + arquivoSel.name + " (" + formatarTamanho(arquivoSel.size) + ")" : "";
  $("#transcrever").disabled = !arquivoSel;
}
$("#arquivo").onchange = (e) => {
  arquivoSel = e.target.files[0] || null;
  mostrarArquivoSelecionado();
  if (arquivoSel) toast("Arquivo adicionado! ✅");
};

async function audio16k(file) {
  const buf = await file.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const decodificado = await ctx.decodeAudioData(buf);
  const dur = decodificado.duration;
  const off = new OfflineAudioContext(1, Math.ceil(dur * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = decodificado; src.connect(off.destination); src.start();
  const render = await off.startRendering();
  return render.getChannelData(0);
}

function tempo(s) {
  s = Math.max(0, Math.floor(s || 0));
  const m = String(Math.floor(s / 60)).padStart(2, "0"), seg = String(s % 60).padStart(2, "0");
  return m + ":" + seg;
}
function tempoSrt(s) {
  s = Math.max(0, s || 0);
  const h = String(Math.floor(s / 3600)).padStart(2, "0"),
        m = String(Math.floor(s % 3600 / 60)).padStart(2, "0"),
        seg = String(Math.floor(s % 60)).padStart(2, "0"),
        ms = String(Math.floor((s % 1) * 1000)).padStart(3, "0");
  return h + ":" + m + ":" + seg + "," + ms;
}

let transcritorCache = {};
$("#transcrever").onclick = async () => {
  const status = $("#status-transcrever");
  if (!arquivoSel) return;
  $("#transcrever").disabled = true;
  progTranscrever.iniciar("Preparando o áudio…");
  status.textContent = "";
  try {
    const audio = await audio16k(arquivoSel);
    progTranscrever.avancar(14, "Carregando o modelo de voz…", "Na primeira vez baixa o modelo; depois fica salvo.");
    const modelo = $("#qualidade-transcricao").value;
    if (!transcritorCache[modelo]) {
      const { pipeline } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2");
      transcritorCache[modelo] = await pipeline("automatic-speech-recognition", modelo, {
        dtype: "q8",
        progress_callback: (p) => {
          if (p.status === "progress" && p.total)
            progTranscrever.real(14 + p.loaded / p.total * 36, "Baixando o modelo de voz…",
              formatarTamanho(p.loaded) + " de " + formatarTamanho(p.total));
        }
      });
    }
    progTranscrever.avancar(55, "Transcrevendo…", "Pode demorar um pouco em vídeos longos.");
    const idioma = $("#idioma").value;
    const area = $("#texto");
    area.hidden = false; area.value = "";
    const saida = await transcritorCache[modelo](audio, {
      ...(idioma ? { language: idioma } : {}),
      task: "transcribe",
      chunk_length_s: 30, stride_length_s: 5, return_timestamps: true,
      chunk_callback: (c) => {
        if (c && c.text && c.text.trim()) {
          area.value += "[" + tempo(c.timestamp && c.timestamp[0]) + "] " + c.text.trim() + "\n";
          area.scrollTop = area.scrollHeight;
        }
        progTranscrever.avancar(92, "Transcrevendo…");
      }
    });
    trechos = (saida.chunks || []).filter((c) => c.text && c.text.trim());
    const texto = trechos.length
      ? trechos.map((c) => "[" + tempo(c.timestamp[0]) + "] " + c.text.trim()).join("\n")
      : (saida.text || "").trim();
    area.value = texto;
    $("#acoes-texto").hidden = !texto;
    if (texto) {
      progTranscrever.concluir("Transcrição pronta! 🎉");
      status.textContent = "Pronto! Transcrição concluída. 🎉";
      toast("Transcrição concluída! ✅");
      salvarHistorico({ tipo: "transcricao", titulo: arquivoSel.name, texto, trechos,
        detalhe: texto.split(/\s+/).length + " palavras" });
    } else {
      progTranscrever.falhar("Nenhuma fala encontrada 😕");
      status.textContent = "Não encontrei fala nesse arquivo.";
    }
  } catch (e) {
    progTranscrever.falhar("Não consegui transcrever 😕");
    status.textContent = "Não consegui transcrever esse arquivo no navegador. Tente um MP4/MP3 menor ou use o app Android, que é mais rápido e aceita vídeos longos.";
  } finally { $("#transcrever").disabled = false; }
};

function baixarTexto(nome, conteudo, tipo) {
  salvarBlob(new Blob([conteudo], { type: tipo }), nome);
  toast("Arquivo salvo! ✅");
}
$("#copiar").onclick = async () => {
  try { await navigator.clipboard.writeText($("#texto").value); toast("Texto copiado! ✅"); }
  catch { $("#texto").select(); document.execCommand("copy"); toast("Texto copiado! ✅"); }
};
$("#baixar-txt").onclick = () => baixarTexto("vozly-transcricao.txt", $("#texto").value, "text/plain;charset=utf-8");
$("#baixar-srt").onclick = () => {
  const srt = trechos.map((c, i) =>
    (i + 1) + "\n" + tempoSrt(c.timestamp[0]) + " --> " + tempoSrt(c.timestamp[1] ?? c.timestamp[0] + 3) + "\n" + c.text.trim() + "\n"
  ).join("\n");
  baixarTexto("vozly-legenda.srt", srt || $("#texto").value, "text/plain;charset=utf-8");
};
$("#baixar-pdf").onclick = async () => {
  try {
    toast("Gerando PDF… 📄");
    if (!window.jspdf) {
      await new Promise((ok, erro) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js";
        s.onload = ok; s.onerror = erro; document.head.appendChild(s);
      });
    }
    const doc = new window.jspdf.jsPDF();
    doc.setFontSize(16); doc.text("Transcrição — Vozly", 14, 18);
    doc.setFontSize(11);
    const linhas = doc.splitTextToSize($("#texto").value, 182);
    let y = 28;
    for (const linha of linhas) {
      if (y > 282) { doc.addPage(); y = 18; }
      doc.text(linha, 14, y); y += 6;
    }
    doc.save("vozly-transcricao.pdf");
    toast("PDF salvo! ✅");
  } catch { toast("Não consegui gerar o PDF agora 😕"); }
};
// DOCX mínimo de verdade (zip sem compressão + document.xml), sem biblioteca
$("#baixar-docx").onclick = () => {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const paragrafos = $("#texto").value.split("\n")
    .map((l) => "<w:p><w:r><w:t xml:space=\"preserve\">" + esc(l) + "</w:t></w:r></w:p>").join("");
  const arquivos = [
    ["[Content_Types].xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>"],
    ["_rels/.rels", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>"],
    ["word/document.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:b/><w:t>Transcrição — Vozly</w:t></w:r></w:p>" + paragrafos + "</w:body></w:document>"]
  ];
  const crcTabela = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcTabela[n] = c >>> 0; }
  const crc32 = (bytes) => { let c = 0xFFFFFFFF; for (const b of bytes) c = crcTabela[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const enc = new TextEncoder();
  const partes = [], central = []; let offset = 0;
  for (const [nome, conteudo] of arquivos) {
    const nomeB = enc.encode(nome), dados = enc.encode(conteudo), crc = crc32(dados);
    const cab = new DataView(new ArrayBuffer(30));
    cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true);
    cab.setUint32(14, crc, true); cab.setUint32(18, dados.length, true); cab.setUint32(22, dados.length, true);
    cab.setUint16(26, nomeB.length, true);
    partes.push(new Uint8Array(cab.buffer), nomeB, dados);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, dados.length, true); cen.setUint32(24, dados.length, true);
    cen.setUint16(28, nomeB.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nomeB);
    offset += 30 + nomeB.length + dados.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, offset, true);
  salvarBlob(new Blob([...partes, ...central, new Uint8Array(fim.buffer)],
    { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), "vozly-transcricao.docx");
  toast("DOCX salvo! ✅");
};
