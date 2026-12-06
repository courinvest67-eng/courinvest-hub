/* Courinvest Hub v585 — evolução do patrimônio (histórico do Gorila) para o Hub e o Painel do Cliente.
   O robô do Gorila baixa, junto do XLSX, evolucao_<Portfólio>_<datas>.json (formato "courinvest-evolucao-v1"):
   o patrimônio de cada dia útil desde o início da carteira e a rentabilidade acumulada (TWR, já sem o efeito de
   aportes e resgates). Aqui ficam a leitura do arquivo, a mescla (reimportar não duplica: a data mais nova vence),
   a compactação (diário nos últimos ~13 meses, um ponto por mês antes disso, no máximo 120 meses), os recortes de
   período do gráfico e a escala do eixo. Sem rede, sem DOM: testado em evolucao-core.test.js com dados sintéticos.
   O documento do painel recebe só datas, valores e a rentabilidade acumulada — nada interno. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.EvolCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var FORMATO = "courinvest-evolucao-v1";
  var DIAS_DIARIOS = 400;      /* ~13 meses de pontos diários */
  var MAX_MENSAL = 120;        /* 10 anos de pontos mensais antes disso */
  var MIN_PONTOS = 3;
  var RX_ISO = /^\d{4}-\d{2}-\d{2}$/;
  var PERIODOS = [
    { k: "30d", l: "30 dias" },
    { k: "mes", l: "Mês atual" },
    { k: "ano", l: "No ano" },
    { k: "12m", l: "12 meses" },
    { k: "inicio", l: "Desde o início" }
  ];

  function round2(n) { return Math.round(n * 100) / 100; }
  function round6(n) { return Math.round(n * 1e6) / 1e6; }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function diaSemana(iso) { var p = iso.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)).getUTCDay(); }
  function somaDias(iso, n) {
    var p = iso.split("-"); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12) + n * 86400000);
    return d.toISOString().slice(0, 10);
  }
  function somaMeses(iso, n) {
    var p = iso.split("-"); var y = +p[0], m = +p[1] - 1 + n, dd = +p[2];
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var ult = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + "-" + String(m + 1).padStart(2, "0") + "-" + String(Math.min(dd, ult)).padStart(2, "0");
  }
  function ehArquivoEvolucao(f) { var n = String((f && f.name) || f || "").split(/[\\/]/).pop(); return /^evolucao_/i.test(n); }
  function nomeDoArquivo(n) {
    var m = String(n || "").split(/[\\/]/).pop().match(/^evolucao_(.+?)(?:_(?:ate_)?\d{2}-\d{2}-\d{4}.*)?\.json$/i);
    return m ? m[1].replace(/-/g, " ").trim() : "";
  }

  /* pontos limpos: data ISO, dia útil (sábado/domingo repetem a sexta), valor ≥ 0; mesma data → o último vence */
  function limpar(lista) {
    var mapa = {};
    (lista || []).forEach(function (p) {
      if (!p) return;
      var d = String(p.d || p.date || "").slice(0, 10), v = +(p.v != null ? p.v : p.valor);
      if (!RX_ISO.test(d) || !isFinite(v) || v < 0) return;
      var ds = diaSemana(d); if (ds === 0 || ds === 6) return;
      var o = { d: d, v: round2(v) };
      var r = p.r != null ? +p.r : NaN;
      if (isFinite(r) && r > -1) o.r = round6(r);
      mapa[d] = o;
    });
    return Object.keys(mapa).sort().map(function (d) { return mapa[d]; });
  }

  function lerArquivo(texto) {
    var t = String(texto || "").replace(/^\uFEFF/, "").trim();
    var j;
    try { j = JSON.parse(t); } catch (e) { return { erro: "arquivo de evolução inválido" }; }
    if (!j || j.formato !== FORMATO || !Array.isArray(j.pontos)) return { erro: "arquivo de evolução não reconhecido" };
    var pts = limpar(j.pontos);
    if (!pts.length) return { erro: "arquivo de evolução sem pontos" };
    return { portfolio: String(j.portfolio || ""), cliente: String(j.cliente || ""), inicio: RX_ISO.test(String(j.inicio || "")) ? j.inicio : pts[0].d,
      ate: pts[pts.length - 1].d, pontos: pts };
  }

  /* diário nos últimos DIAS_DIARIOS dias (contados do último ponto); antes, o último dia útil de cada mês */
  function compactar(lista, opts) {
    opts = opts || {};
    var dd = opts.diasDiarios || DIAS_DIARIOS, mm = opts.maxMensal || MAX_MENSAL;
    var pts = limpar(lista);
    if (!pts.length) return [];
    var corte = somaDias(pts[pts.length - 1].d, -dd);
    var antigos = {}, recentes = [];
    pts.forEach(function (p) { if (p.d > corte) recentes.push(p); else antigos[p.d.slice(0, 7)] = p; });
    var mens = Object.keys(antigos).sort().map(function (k) { return antigos[k]; });
    if (mens.length > mm) mens = mens.slice(mens.length - mm);
    /* o primeiro dia da carteira fica (base do "Desde o início"), se ainda estiver dentro da janela mensal */
    var prim = pts[0];
    if (prim.d <= corte && mens.length && mens[0].d !== prim.d && mens[0].d.slice(0, 7) === prim.d.slice(0, 7) && Object.keys(antigos).length <= mm) mens.unshift(prim);
    return mens.concat(recentes);
  }
  /* formato guardado e publicado (sem listas aninhadas — o Firestore não aceita): {d:[], v:[], r:[]} */
  function empacotar(pts) {
    var temR = pts.some(function (p) { return p.r != null; });
    var o = { d: pts.map(function (p) { return p.d; }), v: pts.map(function (p) { return p.v; }) };
    if (temR) o.r = pts.map(function (p) { return p.r != null ? p.r : null; });
    return o;
  }
  function desempacotar(o) {
    if (!o || !Array.isArray(o.d) || !Array.isArray(o.v)) return [];
    var out = [];
    for (var i = 0; i < o.d.length; i++) {
      var p = { d: o.d[i], v: +o.v[i] };
      if (o.r && o.r[i] != null && isFinite(+o.r[i])) p.r = +o.r[i];
      out.push(p);
    }
    return limpar(out);
  }

  /* c._evolGorila = {v:1, at, p:{<portfólio>:{port, ini, ate, d, v, r}}}. Reimportar o mesmo portfólio: a data do arquivo
     novo vence; datas que só existem no guardado ficam (idempotente: importar duas vezes dá o mesmo resultado). */
  function mesclar(atual, lido, agoraISO) {
    if (!lido || lido.erro || !lido.pontos || !lido.pontos.length) return atual || null;
    var base = atual && atual.p ? atual : { v: 1, p: {} };
    var k = fold(lido.portfolio || lido.cliente || "carteira") || "carteira";
    var velho = base.p[k] ? desempacotar(base.p[k]) : [];
    var mapa = {};
    velho.forEach(function (p) { mapa[p.d] = p; });
    lido.pontos.forEach(function (p) { mapa[p.d] = p; });
    var pts = compactar(Object.keys(mapa).map(function (d) { return mapa[d]; }));
    var p = {}; Object.keys(base.p).forEach(function (x) { p[x] = base.p[x]; });
    var ini = lido.inicio && (!base.p[k] || !base.p[k].ini || lido.inicio < base.p[k].ini) ? lido.inicio : (base.p[k] && base.p[k].ini) || lido.inicio;
    p[k] = Object.assign({ port: String(lido.portfolio || "").slice(0, 80), ini: ini, ate: pts.length ? pts[pts.length - 1].d : null }, empacotar(pts));
    return { v: 1, at: agoraISO || new Date().toISOString(), p: p };
  }

  /* série do cliente: um portfólio → ele mesmo; vários → soma por data (cada portfólio repete o último valor conhecido;
     a rentabilidade acumulada só entra com um portfólio — somar TWR de carteiras diferentes não é rentabilidade). */
  function serie(evol) {
    if (!evol || !evol.p) return [];
    var ks = Object.keys(evol.p);
    if (!ks.length) return [];
    if (ks.length === 1) return desempacotar(evol.p[ks[0]]);
    var listas = ks.map(function (k) { return desempacotar(evol.p[k]); }).filter(function (l) { return l.length; });
    return somarListas(listas);
  }
  function somarListas(listas) {
    var datas = {};
    listas.forEach(function (l) { l.forEach(function (p) { datas[p.d] = 1; }); });
    var ds = Object.keys(datas).sort();
    var idx = listas.map(function () { return -1; });
    return ds.map(function (d) {
      var tot = 0, algum = false;
      listas.forEach(function (l, i) {
        while (idx[i] + 1 < l.length && l[idx[i] + 1].d <= d) idx[i]++;
        if (idx[i] >= 0) { tot += l[idx[i]].v; algum = true; }
      });
      return algum ? { d: d, v: round2(tot) } : null;
    }).filter(Boolean);
  }
  /* família: soma das séries de todos os integrantes; se algum não tem histórico, não há gráfico (nunca a parte de um só) */
  function somarFamilia(evols) {
    var listas = (evols || []).map(serie);
    if (!listas.length || listas.some(function (l) { return !l.length; })) return [];
    return listas.length === 1 ? listas[0] : somarListas(listas);
  }

  /* documento do painel: {d, v, r?} compacto, no máximo MAX_MENSAL meses + ~13 meses diários */
  function paraPortal(pts) {
    var c = compactar(pts);
    if (c.length < MIN_PONTOS) return null;
    return empacotar(c);
  }

  /* recorte de um período (k em PERIODOS), contado a partir do último ponto. O primeiro ponto é a BASE (fechamento
     anterior ao período), para a variação do período sair certa — como no Gorila. */
  function recorte(pts, k) {
    pts = pts || [];
    if (!pts.length) return [];
    var L = pts[pts.length - 1].d, ini;
    if (k === "30d") ini = somaDias(L, -30);
    else if (k === "mes") ini = L.slice(0, 7) + "-01";
    else if (k === "ano") ini = L.slice(0, 4) + "-01-01";
    else if (k === "12m") ini = somaMeses(L, -12);
    else return pts.slice();
    var dentro = [], base = null;
    pts.forEach(function (p) { if (p.d >= ini) dentro.push(p); else base = p; });
    if (k === "30d" || k === "12m") { /* base = último ponto até a data de início */
      var b2 = null; pts.forEach(function (p) { if (p.d <= ini) b2 = p; });
      if (b2) { base = b2; dentro = dentro.filter(function (p) { return p.d > b2.d; }); }
    }
    return base ? [base].concat(dentro) : dentro;
  }
  function variacao(pts) {
    if (!pts || pts.length < 2) return null;
    var a = pts[0], b = pts[pts.length - 1];
    var out = { de: a.d, ate: b.d, vIni: a.v, vFim: b.v, delta: round2(b.v - a.v), pctValor: a.v > 0 ? round2((b.v / a.v - 1) * 100) : null, rent: null };
    if (a.r != null && b.r != null && 1 + a.r > 0) out.rent = round2(((1 + b.r) / (1 + a.r) - 1) * 100);
    return out;
  }
  function disponiveis(pts) {
    /* "30 dias" e "12 meses" só aparecem quando o histórico cobre o período inteiro (carteira de 2 meses não tem "12 meses") */
    var L = pts && pts.length ? pts[pts.length - 1].d : "", P = pts && pts.length ? pts[0].d : "";
    return PERIODOS.filter(function (p) {
      if (p.k === "30d" && P > somaDias(L, -30)) return false;
      if (p.k === "12m" && P > somaMeses(L, -12)) return false;
      return recorte(pts, p.k).length >= MIN_PONTOS;
    }).map(function (p) { return p.k; });
  }
  function periodoPadrao(pts) {
    var d = disponiveis(pts);
    return d.indexOf("12m") >= 0 ? "12m" : d.indexOf("inicio") >= 0 ? "inicio" : d[0] || "inicio";
  }

  /* eixo Y que não começa no zero (senão a curva vira uma reta): 4 a 6 marcas "redondas" em volta dos dados */
  function escala(vals, nMarcas) {
    var xs = (vals || []).filter(function (v) { return isFinite(v); });
    if (!xs.length) return { min: 0, max: 1, marcas: [0, 1] };
    var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
    if (hi === lo) { var pad0 = Math.abs(hi) * 0.02 || 1; lo -= pad0; hi += pad0; }
    var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    if (lo < 0 && Math.min.apply(null, xs) >= 0) lo = 0;
    var n = nMarcas || 4;
    var bruto = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    var passo = [1, 2, 2.5, 5, 10].map(function (f) { return f * mag; }).filter(function (p) { return p >= bruto; })[0] || 10 * mag;
    var min = Math.floor(lo / passo) * passo, max = Math.ceil(hi / passo) * passo;
    var marcas = [];
    for (var v = min; v <= max + passo / 2; v += passo) marcas.push(Math.round(v * 100) / 100);
    return { min: min, max: max, marcas: marcas, passo: passo };
  }
  var MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  function rotuloData(iso, modo) {
    var p = String(iso || "").split("-"); if (p.length < 3) return "";
    if (modo === "mes") return MESES[+p[1] - 1] + "/" + p[0].slice(2);
    return p[2] + "/" + p[1];
  }
  /* rótulos do eixo X: até n datas espaçadas; períodos longos mostram o mês (mmm/aa), curtos o dia (dd/mm) */
  function rotulosX(pts, n) {
    if (!pts || !pts.length) return [];
    var longo = (Date.parse(pts[pts.length - 1].d) - Date.parse(pts[0].d)) > 75 * 86400000;
    n = Math.min(n || 4, pts.length);
    var out = [], vistos = {};
    for (var i = 0; i < n; i++) {
      var idx = n === 1 ? 0 : Math.round(i * (pts.length - 1) / (n - 1));
      var t = rotuloData(pts[idx].d, longo ? "mes" : "dia");
      if (vistos[t]) continue; vistos[t] = 1;
      out.push({ i: idx, t: t });
    }
    return out;
  }
  /* eixo X proporcional ao TEMPO (no "Desde o início" os anos antigos têm um ponto por mês e o último ano tem todos os
     dias — por índice, o começo ficaria espremido). posX: fração 0..1 de cada ponto; rotulosTempo: n datas igualmente
     espaçadas no tempo, cada uma no ponto mais próximo; indicePorFracao: o ponto mais perto de um toque. */
  function tempo(d) { var p = String(d).split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function posX(pts) {
    if (!pts || !pts.length) return [];
    var t0 = tempo(pts[0].d), t1 = tempo(pts[pts.length - 1].d), span = t1 - t0;
    return pts.map(function (p, i) { return span > 0 ? (tempo(p.d) - t0) / span : (pts.length > 1 ? i / (pts.length - 1) : 0); });
  }
  function indicePorFracao(fx, f) {
    if (!fx || !fx.length) return -1;
    var best = 0, dist = Infinity;
    for (var i = 0; i < fx.length; i++) { var dd = Math.abs(fx[i] - f); if (dd < dist) { dist = dd; best = i; } }
    return best;
  }
  function rotulosTempo(pts, n) {
    if (!pts || !pts.length) return [];
    var fx = posX(pts), longo = (tempo(pts[pts.length - 1].d) - tempo(pts[0].d)) > 75 * 86400000;
    n = Math.min(n || 4, pts.length);
    var out = [], vistos = {};
    for (var k = 0; k < n; k++) {
      var i = indicePorFracao(fx, n === 1 ? 0 : k / (n - 1));
      var t = rotuloData(pts[i].d, longo ? "mes" : "dia");
      if (vistos[t]) continue; vistos[t] = 1;
      out.push({ i: i, f: fx[i], t: t });
    }
    return out;
  }
  function amostrar(pts, max) {
    if (!pts || pts.length <= max) return pts || [];
    var out = [], passo = (pts.length - 1) / (max - 1);
    for (var i = 0; i < max; i++) out.push(pts[Math.round(i * passo)]);
    return out;
  }

  return {
    VERSAO: "585", FORMATO: FORMATO, PERIODOS: PERIODOS, MIN_PONTOS: MIN_PONTOS, DIAS_DIARIOS: DIAS_DIARIOS, MAX_MENSAL: MAX_MENSAL,
    ehArquivoEvolucao: ehArquivoEvolucao, nomeDoArquivo: nomeDoArquivo, limpar: limpar, lerArquivo: lerArquivo,
    compactar: compactar, empacotar: empacotar, desempacotar: desempacotar, mesclar: mesclar, serie: serie,
    somarFamilia: somarFamilia, paraPortal: paraPortal, recorte: recorte, variacao: variacao, disponiveis: disponiveis,
    periodoPadrao: periodoPadrao, escala: escala, rotuloData: rotuloData, rotulosX: rotulosX, amostrar: amostrar,
    posX: posX, indicePorFracao: indicePorFracao, rotulosTempo: rotulosTempo,
    somaDias: somaDias, somaMeses: somaMeses
  };
});
