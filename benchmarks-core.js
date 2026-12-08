/* v583 — Benchmark da carteira (adaptativo ao formato da carteira do cliente).
   Regra pedida pelo Igor (06/12/2026): a referência acompanha o que o cliente tem.
     • renda fixa, caixa e previdência ............ CDI
     • ações no Brasil (e ETFs de Ibovespa) ......... Ibovespa
     • fundos imobiliários / Fiagro ................ IFIX
     • exterior (ações/ETFs/REITs/BDRs) ............. S&P 500, ou Nasdaq-100 para fundos e empresas de tecnologia
       (QQQ, QQQM, NASD11, Apple, Microsoft, NVIDIA…) — medido EM REAIS (índice em dólar × variação do dólar),
       porque a rentabilidade do cliente é medida em reais.
   "Benchmark da sua carteira" = média dos índices ponderada pela alocação atual em cada classe.
   "Índice principal" = o grupo com a maior fatia (renda fixa × renda variável no Brasil × exterior);
   dentro da renda variável no Brasil, Ibovespa ou IFIX conforme o que pesa mais; no exterior, Nasdaq-100 ou S&P 500.
   Classes sem índice adequado (cripto, ouro, bonds no exterior, fundos cambiais, outros) ficam fora do cálculo
   e os pesos são reescalados entre as demais. Índice sem dado no período → célula em branco (nada é inventado).
   Séries: benchmarks.json (B3 para Ibovespa/IFIX, Yahoo Finance para S&P 500/Nasdaq-100, Banco Central para
   CDI e dólar PTAX), atualizado pelo workflow .github/workflows/benchmarks.yml. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BenchCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var INDICES = {
    cdi: { rotulo: "CDI", grupo: "rf" },
    ibov: { rotulo: "Ibovespa", grupo: "rvbr" },
    ifix: { rotulo: "IFIX", grupo: "rvbr" },
    sp500: { rotulo: "S&P 500", grupo: "ext", dolar: true },
    nasdaq: { rotulo: "Nasdaq-100", grupo: "ext", dolar: true }
  };
  var ORDEM = ["cdi", "ibov", "ifix", "sp500", "nasdaq"];

  /* Tipo do ativo no Hub → índice. null = fora do cálculo. */
  var TP_INDICE = {
    cdb: "cdi", lci: "cdi", lca: "cdi", lc: "cdi", cri: "cdi", cra: "cdi", tesouro: "cdi", deb: "cdi", debi: "cdi",
    fundo_rf: "cdi", fundo_mm: "cdi", coe: "cdi", poupanca: "cdi", caixa: "cdi", prev: "cdi", fundo_infra: "cdi",
    acao: "ibov", etf_br: "ibov", fundo_acoes: "ibov", fip: "ibov",
    fii: "ifix", fiagro: "ifix",
    stock_us: "sp500", etf_int: "sp500", etf_eu: "sp500", reit: "sp500", bdr: "sp500",
    fundo_camb: null, bond_intl: null, fundo_mm_intl: null, cripto: null, ouro: null
  };

  /* Mapa pequeno e documentado de tickers do exterior que seguem a Nasdaq (o resto do exterior → S&P 500). */
  var TICKERS_NASDAQ = [
    /* ETFs de Nasdaq */
    "QQQ", "QQQM", "ONEQ", "QQQJ", "QQQE", "NASD11", "QQQM39", "QQQQ11",
    /* grandes empresas de tecnologia listadas na Nasdaq e seus BDRs */
    "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "GOOG", "META", "TSLA", "AVGO", "NFLX", "AMD", "ADBE", "INTC", "CSCO", "QCOM", "PLTR",
    "AAPL34", "MSFT34", "NVDC34", "AMZO34", "GOGL34", "GOGL35", "M1TA34", "TSLA34", "AVGO34", "NFLX34", "A1MD34", "ADBE34", "ITLC34", "CSCO34", "QCOM34", "P2LT34"
  ];
  /* ETFs listados na B3 que não seguem o Ibovespa */
  var ETF_BR_INDICE = {
    IVVB11: "sp500", SPXI11: "sp500", SPXR11: "sp500", WRLD11: "sp500", ACWI11: "sp500", BNDX11: null,
    NASD11: "nasdaq", QQQQ11: "nasdaq", TECK11: "nasdaq",
    XFIX11: "ifix", FIIB11: "ifix",
    IMAB11: "cdi", FIXA11: "cdi", B5P211: "cdi", IB5M11: "cdi", IRFM11: "cdi", LFTS11: "cdi", DEBB11: "cdi",
    GOLD11: null, HASH11: null, QBTC11: null, QETH11: null, BITH11: null, ETHE11: null
  };

  function fold(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  }
  function tickerDe(a) {
    return String((a && (a.tk || a.ticker)) || "").trim().toUpperCase().replace(/\.SA$/, "");
  }
  function round2(v) { return Math.round((+v || 0) * 100) / 100; }

  function ehNasdaq(tk) { return TICKERS_NASDAQ.indexOf(tk) >= 0; }

  /* Índice de referência de um ativo (ou null se fica fora do cálculo). */
  function indiceDoAtivo(a) {
    if (!a) return null;
    var tk = tickerDe(a);
    var tp = a.tp;
    if (tk && Object.prototype.hasOwnProperty.call(ETF_BR_INDICE, tk)) return ETF_BR_INDICE[tk];
    var cl = fold((a._gClasse || "") + " " + (a._gSubCl || ""));
    var idx;
    if (tp && Object.prototype.hasOwnProperty.call(TP_INDICE, tp)) idx = TP_INDICE[tp];
    else if (/imobili|\bfii\b|fiagro/.test(cl)) idx = "ifix";
    else if (/exterior|internacional/.test(cl)) idx = "sp500";
    else if (/renda variavel|acoes|acao/.test(cl)) idx = "ibov";
    else if (/renda fixa|caixa|previd|tesouro|credito privado/.test(cl)) idx = "cdi";
    else idx = null;
    if (idx === "ibov" && /exterior/.test(cl)) idx = "sp500";
    if (idx === "sp500" && ehNasdaq(tk)) idx = "nasdaq";
    return idx;
  }

  function valorAtivo(a) {
    return +a.posR || ((+a.qtd || 0) * (+a.pa || 0)) || 0;
  }

  /* Pesos (frações que somam 1) por índice, a partir da posição atual. */
  function pesosDaCarteira(ativos) {
    var soma = {}, total = 0, fora = 0;
    (ativos || []).forEach(function (a) {
      if (!a || a._liquidado) return;
      if (/^portfolio total$/.test(fold(a.tk || ""))) return;
      var v = valorAtivo(a);
      if (!(v > 0)) return;
      var idx = indiceDoAtivo(a);
      if (!idx) { fora += v; return; }
      soma[idx] = (soma[idx] || 0) + v;
      total += v;
    });
    if (!(total > 0)) return null;
    var pesos = {};
    ORDEM.forEach(function (k) { if (soma[k] > 0) pesos[k] = soma[k] / total; });
    return { pesos: pesos, totalConsiderado: total, foraDoCalculo: fora };
  }

  var TEXTO_PRINCIPAL = {
    cdi: "Sua carteira é majoritariamente de renda fixa, por isso o CDI é a principal referência.",
    ibov: "A maior parte da sua carteira está em renda variável no Brasil, principalmente ações, por isso o Ibovespa é a principal referência.",
    ifix: "A maior parte da sua carteira está em renda variável no Brasil, principalmente fundos imobiliários, por isso o IFIX é a principal referência.",
    sp500: "A maior parte da sua carteira está no exterior, por isso o S&P 500 (em reais) é a principal referência.",
    nasdaq: "A maior parte da sua carteira está no exterior, principalmente em tecnologia, por isso a Nasdaq-100 (em reais) é a principal referência."
  };

  /* Índice principal: o grupo com a maior fatia (empate → renda fixa, depois Brasil). */
  function indicePrincipal(pesos) {
    if (!pesos) return null;
    var g = { rf: pesos.cdi || 0, rvbr: (pesos.ibov || 0) + (pesos.ifix || 0), ext: (pesos.sp500 || 0) + (pesos.nasdaq || 0) };
    if (!(g.rf + g.rvbr + g.ext > 0)) return null;
    var grupo = "rf";
    if (g.rvbr > g[grupo]) grupo = "rvbr";
    if (g.ext > g[grupo]) grupo = "ext";
    var id;
    if (grupo === "rf") id = "cdi";
    else if (grupo === "rvbr") id = (pesos.ifix || 0) > (pesos.ibov || 0) ? "ifix" : "ibov";
    else id = (pesos.nasdaq || 0) > (pesos.sp500 || 0) ? "nasdaq" : "sp500";
    return { id: id, rotulo: INDICES[id].rotulo, texto: TEXTO_PRINCIPAL[id] };
  }

  /* ---------- séries ---------- */
  function isoMenosDias(iso, n) {
    var d = new Date(iso + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  }
  function diasEntre(a, b) {
    return Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000);
  }
  function ultimoDiaMesAnterior(iso) {
    var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, 0, 12));
    return d.toISOString().slice(0, 10);
  }
  function mesmoDiaMesesAntes(iso, n) {
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 - n, dd = +iso.slice(8, 10);
    while (m < 0) { m += 12; y--; }
    var ult = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + "-" + String(m + 1).padStart(2, "0") + "-" + String(Math.min(dd, ult)).padStart(2, "0");
  }

  /* Data de início (fechamento de referência) de cada período, dado o fim. */
  function inicioDoPeriodo(chave, fim) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fim || ""))) return null;
    if (chave === "mes") return ultimoDiaMesAnterior(fim);
    if (chave === "ano") return (+fim.slice(0, 4) - 1) + "-12-31";
    if (chave === "12m") return mesmoDiaMesesAntes(fim, 12);
    if (chave === "3m") return mesmoDiaMesesAntes(fim, 3);
    return null;
  }

  /* Último ponto com data ≤ iso: {data, v} ou null. Série = [[iso, valor], ...] em ordem crescente. */
  function pontoEm(serie, iso) {
    var d = serie && serie.d;
    if (!d || !d.length || !iso) return null;
    var lo = 0, hi = d.length - 1, ach = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (d[mid][0] <= iso) { ach = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (ach < 0) return null;
    var v = +d[ach][1];
    return isFinite(v) && v > 0 ? { data: d[ach][0], v: v } : null;
  }

  var TOL_FIM = 6, TOL_INI = 10;
  /* Variação (fração) da série entre o fechamento de ini e o de fim; null se faltar dado. */
  function variacao(serie, ini, fim) {
    var a = pontoEm(serie, ini), b = pontoEm(serie, fim);
    if (!a || !b) return null;
    if (diasEntre(a.data, ini) > TOL_INI || diasEntre(b.data, fim) > TOL_FIM) return null;
    if (b.data <= a.data) return null;
    return b.v / a.v - 1;
  }

  /* Retorno do índice no período, em % e em reais (S&P/Nasdaq × dólar). */
  function retornoIndice(series, id, chave, fim) {
    if (!series || !INDICES[id]) return null;
    var ini = inicioDoPeriodo(chave, fim);
    if (!ini) return null;
    var r = variacao(series[id], ini, fim);
    if (r == null) return null;
    if (INDICES[id].dolar) {
      var fx = variacao(series.usdbrl, ini, fim);
      if (fx == null) return null;
      r = (1 + r) * (1 + fx) - 1;
    }
    return round2(r * 100);
  }

  /* Média ponderada; null se algum índice com peso não tiver valor. */
  function benchmarkComposto(pesos, valores) {
    if (!pesos) return null;
    var ks = Object.keys(pesos).filter(function (k) { return pesos[k] > 0; });
    if (!ks.length) return null;
    var s = 0;
    for (var i = 0; i < ks.length; i++) {
      var v = valores[ks[i]];
      if (v == null || !isFinite(+v)) return null;
      s += pesos[ks[i]] * (+v);
    }
    return round2(s);
  }

  function composicaoPct(pesos) {
    var out = [];
    ORDEM.forEach(function (k) {
      if (pesos[k] > 0) out.push({ id: k, rotulo: INDICES[k].rotulo, pct: Math.round(pesos[k] * 1000) / 10 });
    });
    /* fecha 100,0 no maior */
    var soma = out.reduce(function (s, x) { return s + x.pct; }, 0);
    if (out.length && Math.abs(soma - 100) > 0.001) {
      var mx = out.reduce(function (m, x) { return x.pct > m.pct ? x : m; }, out[0]);
      mx.pct = Math.round((mx.pct + 100 - soma) * 10) / 10;
    }
    return out;
  }

  /* Enriquecer a rentabilidade do portal ({periodos:[{chave,rotulo,carteira,cdi,ipca,ibov}]})
     com IFIX/S&P/Nasdaq (só os índices das classes que o cliente tem), o benchmark da carteira e a diferença.
     CDI e Ibovespa do relatório da carteira têm prioridade; a série só completa quando faltam. */
  function enriquecer(rentab, ativos, series, fim) {
    var pc = pesosDaCarteira(ativos);
    if (!pc) return { rentabilidade: rentab || null, benchmark: null };
    var pesos = pc.pesos;
    var principal = indicePrincipal(pesos);
    var benchmark = { principal: principal, composicao: composicaoPct(pesos), indices: ORDEM.filter(function (k) { return pesos[k] > 0; }) };
    if (!rentab || !rentab.periodos || !rentab.periodos.length) return { rentabilidade: rentab || null, benchmark: benchmark };
    var periodos = rentab.periodos.map(function (pe) {
      var row = {};
      Object.keys(pe).forEach(function (k) { row[k] = pe[k]; });
      var valores = {};
      ORDEM.forEach(function (k) {
        var v = row[k];
        if (v == null || !isFinite(+v)) v = (pesos[k] > 0 || k === "cdi" || k === "ibov") ? retornoIndice(series, k, pe.chave, fim) : null;
        if (v != null && isFinite(+v)) {
          valores[k] = +v;
          if (pesos[k] > 0 || k === "cdi" || k === "ibov") row[k] = round2(v);
        } else if (pesos[k] > 0) delete row[k];
      });
      var b = benchmarkComposto(pesos, valores);
      if (b != null) {
        row.bench = b;
        if (typeof row.carteira === "number") row.difBench = round2(row.carteira - b);
      }
      return row;
    });
    return { rentabilidade: { periodos: periodos }, benchmark: benchmark };
  }

  /* Junta pontos novos (ex.: Banco Central ao vivo) numa série, sem duplicar datas. */
  function anexarPontos(serie, pontos) {
    var base = (serie && serie.d) ? serie.d.slice() : [];
    var ult = base.length ? base[base.length - 1][0] : "";
    (pontos || []).forEach(function (p) { if (p && p[0] > ult && isFinite(+p[1]) && +p[1] > 0) { base.push([p[0], +p[1]]); ult = p[0]; } });
    var out = {};
    Object.keys(serie || {}).forEach(function (k) { out[k] = serie[k]; });
    out.d = base;
    return out;
  }
  /* CDI diário do Banco Central (% ao dia, dd/mm/aaaa) → índice acumulado a partir do último ponto da série. */
  function cdiBcbParaIndice(serieCdi, bcb) {
    var d = serieCdi && serieCdi.d;
    if (!d || !d.length) return serieCdi;
    var ult = d[d.length - 1];
    var v = +ult[1];
    var pts = [];
    (bcb || []).forEach(function (x) {
      var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(x && x.data || ""));
      var taxa = parseFloat(String(x && x.valor || "").replace(",", "."));
      if (!m || !isFinite(taxa)) return;
      var iso = m[3] + "-" + m[2] + "-" + m[1];
      if (iso <= ult[0]) return;
      v = v * (1 + taxa / 100);
      pts.push([iso, Math.round(v * 1e8) / 1e8]);
    });
    return anexarPontos(serieCdi, pts);
  }
  function bcbParaPontos(bcb) {
    var pts = [];
    (bcb || []).forEach(function (x) {
      var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(x && x.data || ""));
      var v = parseFloat(String(x && x.valor || "").replace(",", "."));
      if (m && isFinite(v)) pts.push([m[3] + "-" + m[2] + "-" + m[1], v]);
    });
    return pts;
  }

  return {
    VERSAO: "588",
    INDICES: INDICES,
    ORDEM: ORDEM,
    TICKERS_NASDAQ: TICKERS_NASDAQ,
    ETF_BR_INDICE: ETF_BR_INDICE,
    TEXTO_PRINCIPAL: TEXTO_PRINCIPAL,
    indiceDoAtivo: indiceDoAtivo,
    pesosDaCarteira: pesosDaCarteira,
    indicePrincipal: indicePrincipal,
    inicioDoPeriodo: inicioDoPeriodo,
    pontoEm: pontoEm,
    variacao: variacao,
    retornoIndice: retornoIndice,
    benchmarkComposto: benchmarkComposto,
    composicaoPct: composicaoPct,
    enriquecer: enriquecer,
    anexarPontos: anexarPontos,
    cdiBcbParaIndice: cdiBcbParaIndice,
    bcbParaPontos: bcbParaPontos
  };
});
