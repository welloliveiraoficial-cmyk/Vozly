"use strict";
const $ = (s) => document.querySelector(s);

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

// ---------- Baixar por link (cobalt, instâncias públicas gratuitas) ----------
const INSTANCIAS = [
  "https://rue-cobalt.xenon.zone/",
  "https://cobaltapi.cjs.nz/",
  "https://api.cobalt.liubquanti.click/"
];
let qualidade = "720";
let linkAtual = "";
let resolvido = null; // {url, filename, qualidade}

document.querySelectorAll(".q").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll(".q").forEach((x) => { x.classList.remove("sel"); x.setAttribute("aria-checked", "false"); });
    b.classList.add("sel"); b.setAttribute("aria-checked", "true");
    qualidade = b.dataset.q;
  };
});

$("#colar").onclick = async () => {
  try { $("#link").value = await navigator.clipboard.readText(); }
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

async function resolver(url, q) {
  let ultimoErro = null;
  for (const base of INSTANCIAS) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 25000);
      const r = await fetch(base, {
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

$("#buscar").onclick = async () => {
  const url = $("#link").value.trim();
  const status = $("#status-baixar");
  $("#resultado").hidden = true;
  if (!url) { status.textContent = "Cole o link do vídeo primeiro."; return; }
  const plat = plataforma(url);
  if (!plat) { status.textContent = "Link não reconhecido. Cole um link do Instagram, TikTok ou YouTube."; return; }
  if (plat === "YouTube" && !idYoutube(url)) {
    status.textContent = "Isso parece um canal ou playlist — cole o link de um vídeo específico.";
    return;
  }
  linkAtual = url; resolvido = null;
  status.textContent = "Buscando o vídeo no " + plat + "…";
  $("#buscar").disabled = true;
  try {
    const res = await resolver(url, qualidade);
    resolvido = { ...res, qualidade };
    const img = $("#miniatura");
    const id = plat === "YouTube" ? idYoutube(url) : null;
    if (id) { img.src = "https://img.youtube.com/vi/" + id + "/hqdefault.jpg"; img.hidden = false; }
    else img.hidden = true;
    $("#titulo-video").textContent = res.filename.replace(/\.mp4$/i, "");
    document.querySelectorAll(".q .tam").forEach((el) => el.textContent = "");
    const tam = await tamanhoDoArquivo(res.url);
    if (tam) {
      const sel = document.querySelector('.q[data-q="' + qualidade + '"] .tam');
      if (sel) sel.textContent = formatarTamanho(tam);
    }
    $("#resultado").hidden = false;
    status.textContent = "Vídeo encontrado! Escolha a qualidade e toque em Baixar vídeo.";
  } catch {
    status.textContent = "Não consegui buscar esse vídeo agora — a plataforma pode ter bloqueado ou o vídeo é privado. Tente de novo em instantes ou use o app Android, que tem mais caminhos.";
  } finally { $("#buscar").disabled = false; }
};

$("#baixar").onclick = async () => {
  const status = $("#status-baixar");
  if (!linkAtual) return;
  $("#baixar").disabled = true;
  try {
    let res = resolvido;
    if (!res || res.qualidade !== qualidade) {
      status.textContent = "Preparando em " + qualidade + "p…";
      res = { ...(await resolver(linkAtual, qualidade)), qualidade };
      resolvido = res;
      const tam = await tamanhoDoArquivo(res.url);
      if (tam) {
        const sel = document.querySelector('.q[data-q="' + qualidade + '"] .tam');
        if (sel) sel.textContent = formatarTamanho(tam);
      }
    }
    const a = document.createElement("a");
    a.href = res.url; a.download = res.filename; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    status.textContent = "Download iniciado! Se abrir em outra aba, toque e segure no vídeo para salvar.";
  } catch {
    status.textContent = "O download falhou agora. Tente outra qualidade ou use o app Android.";
  } finally { $("#baixar").disabled = false; }
};

// ---------- Transcrever no navegador (Whisper via Transformers.js) ----------
let arquivoSel = null, trechos = [];
$("#arquivo").onchange = (e) => {
  arquivoSel = e.target.files[0] || null;
  $("#nome-arquivo").textContent = arquivoSel ? "📄 " + arquivoSel.name + " (" + formatarTamanho(arquivoSel.size) + ")" : "";
  $("#transcrever").disabled = !arquivoSel;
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

$("#transcrever").onclick = async () => {
  const status = $("#status-transcrever"), barraWrap = $("#barra-wrap"), barra = $("#barra");
  $("#transcrever").disabled = true;
  barraWrap.hidden = false; barra.style.width = "5%";
  try {
    status.textContent = "Preparando o áudio…";
    const audio = await audio16k(arquivoSel);
    status.textContent = "Carregando o modelo de voz (na primeira vez baixa cerca de 40 MB)…";
    const { pipeline } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2");
    const transcritor = await pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
      dtype: "q8",
      progress_callback: (p) => {
        if (p.status === "progress" && p.total) barra.style.width = Math.min(60, 5 + p.loaded / p.total * 55) + "%";
      }
    });
    status.textContent = "Transcrevendo… pode demorar um pouco em vídeos longos.";
    barra.style.width = "65%";
    const saida = await transcritor(audio, {
      language: "portuguese", task: "transcribe",
      chunk_length_s: 30, stride_length_s: 5, return_timestamps: true
    });
    barra.style.width = "100%";
    trechos = (saida.chunks || []).filter((c) => c.text && c.text.trim());
    const texto = trechos.length
      ? trechos.map((c) => "[" + tempo(c.timestamp[0]) + "] " + c.text.trim()).join("\n")
      : (saida.text || "").trim();
    const area = $("#texto");
    area.value = texto; area.hidden = false;
    $("#acoes-texto").hidden = false;
    status.textContent = texto ? "Pronto! Transcrição concluída. 🎉" : "Não encontrei fala nesse arquivo.";
  } catch (e) {
    status.textContent = "Não consegui transcrever esse arquivo no navegador. Tente um MP4/MP3 menor ou use o app Android, que é mais rápido e aceita vídeos longos.";
  } finally {
    $("#transcrever").disabled = false;
    setTimeout(() => { barraWrap.hidden = true; }, 1200);
  }
};

function baixarTexto(nome, conteudo, tipo) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$("#copiar").onclick = async () => {
  try { await navigator.clipboard.writeText($("#texto").value); $("#status-transcrever").textContent = "Texto copiado! ✅"; }
  catch { $("#texto").select(); document.execCommand("copy"); }
};
$("#baixar-txt").onclick = () => baixarTexto("vozly-transcricao.txt", $("#texto").value, "text/plain;charset=utf-8");
$("#baixar-srt").onclick = () => {
  const srt = trechos.map((c, i) =>
    (i + 1) + "\n" + tempoSrt(c.timestamp[0]) + " --> " + tempoSrt(c.timestamp[1] ?? c.timestamp[0] + 3) + "\n" + c.text.trim() + "\n"
  ).join("\n");
  baixarTexto("vozly-legenda.srt", srt || $("#texto").value, "text/plain;charset=utf-8");
};
