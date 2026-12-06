/* Courinvest Hub v565 (calendário de pregões na v585) — carteira ao vivo, global e multimercado (cotações com atraso de até 15 min).
   Fontes grátis, sem chave e com CORS aberto, chamadas direto do navegador (nenhum segredo no repositório):
     - CNBC (quote.cnbc.com): B3 (ações, FIIs, ETFs, BDRs), EUA (NYSE/Nasdaq), Europa (Londres, XETRA, Euronext,
       Milão, Madri, Suíça), Canadá, Austrália, Japão, Hong Kong; várias por chamada. Também é reserva de câmbio e cripto;
     - B3 (cotacao.b3.com.br): reserva para tickers da B3 que a CNBC não trouxer;
     - AwesomeAPI: câmbio para reais (USD, EUR, GBP, CHF, CAD, JPY, HKD, AUD e outras);
     - CoinGecko: cripto direto em reais, com a variação de 24 h;
     - Banco Central (SGS 12): CDI do dia, para estimar o rendimento diário da renda fixa.
   Regra do total: saldo do Gorila + (quantidade × cotação × câmbio − posição do Gorila) dos ativos cotados.
   Trava: cotação em reais que difere mais de 15% do preço do Gorila é ignorada e o ativo fica com o valor do Gorila.
   A parte sem rede é testada em cotacoes-core.test.js (só dados sintéticos). */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.CvCotacoes = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var TRAVA = 0.15;
  var DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

  /* ---------- mercados ---------- */
  /* ab/fe = abertura e fechamento em minutos no fuso local do mercado. cnbc = como a CNBC quer o sufixo. */
  var MERCADOS = {
    B3: { pais: "Brasil", nome: "B3", moeda: "BRL", tz: "America/Sao_Paulo", ab: 600, fe: 1080 },
    EUA: { pais: "Estados Unidos", nome: "NYSE/Nasdaq", moeda: "USD", tz: "America/New_York", ab: 570, fe: 960 },
    L: { pais: "Reino Unido", nome: "Londres (LSE)", moeda: "GBP", tz: "Europe/London", ab: 480, fe: 990, cnbc: ".L" },
    DE: { pais: "Alemanha", nome: "XETRA", moeda: "EUR", tz: "Europe/Berlin", ab: 540, fe: 1050, cnbc: ".DE" },
    PA: { pais: "França", nome: "Euronext Paris", moeda: "EUR", tz: "Europe/Paris", ab: 540, fe: 1050, cnbc: "-FR" },
    AS: { pais: "Holanda", nome: "Euronext Amsterdã", moeda: "EUR", tz: "Europe/Amsterdam", ab: 540, fe: 1050, cnbc: ".AS" },
    BR: { pais: "Bélgica", nome: "Euronext Bruxelas", moeda: "EUR", tz: "Europe/Brussels", ab: 540, fe: 1050, cnbc: "-BE" },
    MI: { pais: "Itália", nome: "Milão", moeda: "EUR", tz: "Europe/Rome", ab: 540, fe: 1050, cnbc: ".MI" },
    MC: { pais: "Espanha", nome: "Madri", moeda: "EUR", tz: "Europe/Madrid", ab: 540, fe: 1050, cnbc: ".MC" },
    SW: { pais: "Suíça", nome: "SIX", moeda: "CHF", tz: "Europe/Zurich", ab: 540, fe: 1050, cnbc: "-CH" },
    TO: { pais: "Canadá", nome: "Toronto (TSX)", moeda: "CAD", tz: "America/Toronto", ab: 570, fe: 960, cnbc: ".TO" },
    AX: { pais: "Austrália", nome: "ASX", moeda: "AUD", tz: "Australia/Sydney", ab: 600, fe: 960, cnbc: ".AX" },
    T: { pais: "Japão", nome: "Tóquio", moeda: "JPY", tz: "Asia/Tokyo", ab: 540, fe: 930, cnbc: ".T" },
    HK: { pais: "Hong Kong", nome: "HKEX", moeda: "HKD", tz: "Asia/Hong_Kong", ab: 570, fe: 960, cnbc: ".HK" },
    CRIPTO: { pais: "Global", nome: "Cripto (24 h)", moeda: "BRL", tz: "UTC", ab: 0, fe: 1440, h24: true },
    FX: { pais: "Global", nome: "Câmbio", moeda: "BRL", tz: "America/New_York", ab: 0, fe: 1440, fx: true }
  };
  /* ETFs UCITS que o Gorila manda sem sufixo: listagem mais comum. */
  var UCITS = { IWDA: "IWDA.AS", VWCE: "VWCE.DE", CSPX: "CSPX.L", EIMI: "EIMI.L", SXR8: "SXR8.DE", EUNL: "EUNL.DE", VWRA: "VWRA.L" };
  var CRIPTO_ID = { BTC: "bitcoin", ETH: "ethereum", SOL: "solana", DOT: "polkadot", ADA: "cardano", XRP: "ripple", USDT: "tether", USDC: "usd-coin", BNB: "binancecoin", DOGE: "dogecoin", AVAX: "avalanche-2", LINK: "chainlink", LTC: "litecoin", TRX: "tron", TON: "the-open-network", ATOM: "cosmos", UNI: "uniswap", NEAR: "near", POL: "polygon-ecosystem-token", MATIC: "matic-network" };
  var FX_FIXO = ["USD", "EUR", "GBP", "CHF", "CAD", "JPY", "HKD", "AUD"];
  var FX_CNBC_OK = { USD: "BRL=", EUR: "EURBRL=", GBP: "GBPBRL=", CHF: "CHFBRL=", CAD: "CADBRL=", AUD: "AUDBRL=" };
  var MOEDA_NOME = { "dolar": "USD", "dólar": "USD", "euro": "EUR", "libra": "GBP" };
  var SUBUNIDADE = { GBP: ["GBP", 0.01], GBX: ["GBP", 0.01], ZAC: ["ZAR", 0.01], ILA: ["ILS", 0.01] };

  var TP_BR = { acao: 1, fii: 1, fiagro: 1, etf: 1, etf_br: 1, bdr: 1 };
  var TP_US = { stock_us: 1, etf_int: 1, reit: 1 };
  var TP_RF = { cdb: 1, lci: 1, lca: 1, lc: 1, cri: 1, cra: 1, tesouro: 1, deb: 1, debi: 1, poupanca: 1, coe: 1 };
  var TP_FUNDO = { fundo_rf: 1, fundo_mm: 1, fundo_infra: 1, fundo_camb: 1, prev: 1, fip: 1 };

  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    var s = String(v == null ? "" : v).replace(/[+%\s$]/g, "").replace(/,/g, "");
    if (!s) return NaN;
    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }
  function round2(n) { var x = +n; return isFinite(x) ? Math.round(x * 100) / 100 : 0; }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function redigir(s) {
    return String(s || "").replace(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g, "").replace(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g, "").replace(/\d{7,}/g, "")
      .replace(/cou?r\s*-?\s*invest/gi, "Investimento").replace(/\s+/g, " ").trim();
  }

  /* ---------- classificação de cada posição ---------- */
  function ehExterior(a) { return /exterior/.test(fold((a && a._gClasse) || "") + " " + fold((a && a._gSubCl) || "")); }
  function textoClasse(a) { return fold(((a && a._gClasse) || "") + " " + ((a && a._gSubCl) || "")); }
  /* Indexador da renda fixa pelo nome: "CDB 105.5% CDI", "CDB 14.75% a.a.". Sem pista, 100% do CDI (estimativa). */
  function indexadorRF(a) {
    var n = String((a && (a.nm || a.tk)) || "").toUpperCase().replace(",", ".");
    var m = n.match(/(\d+(?:\.\d+)?)\s*%\s*(?:DO\s*)?CDI/);
    if (m) return { i: "cdi", t: +m[1] };
    if (!/IPCA/.test(n)) {
      var p = n.match(/(\d+(?:\.\d+)?)\s*%\s*A\.?\s*A\.?/);
      if (p) return { i: "pre", t: +p[1] };
    }
    return { i: "cdi", t: 100 };
  }
  function classificar(a) {
    var tk = String((a && a.tk) || "").trim().toUpperCase();
    var tc = textoClasse(a);
    var ext = ehExterior(a);
    var r = { grupo: "outros", classe: "Outros", mercado: null, pais: ext ? "Exterior" : "Brasil", moeda: ext ? "USD" : "BRL", s: null, fonte: null, rf: null };
    if (/cripto/.test(tc) || a.tp === "cripto") {
      r.grupo = "cripto"; r.classe = "Cripto"; r.mercado = "CRIPTO"; r.pais = "Global"; r.moeda = "Cripto";
      var base = tk.replace(/[-\/]?(BRL|USD|USDT)$/, "");
      if (CRIPTO_ID[base]) { r.s = CRIPTO_ID[base]; r.fonte = "cg"; } else if (/^[A-Z0-9]{2,6}$/.test(base)) { r.s = base + ".CM="; r.fonte = "cnbc"; }
      return r;
    }
    if (/\bmoeda/.test(tc) && !/cripto/.test(tc)) {
      var cod = MOEDA_NOME[fold(a.nm || a.tk).trim()] || (/^[A-Z]{3}$/.test(tk) ? tk : null);
      r.grupo = "moeda"; r.classe = "Moedas"; r.pais = "Exterior";
      if (cod && cod !== "BRL") { r.moeda = cod; r.mercado = "FX"; r.fonte = "fx"; r.s = cod; r.pais = { USD: "Estados Unidos", EUR: "Zona do euro", GBP: "Reino Unido" }[cod] || "Exterior"; }
      return r;
    }
    var suf = tk.match(/^([A-Z0-9][A-Z0-9\-]*)\.([A-Z]{1,2})$/);
    if (suf && MERCADOS[suf[2]] && suf[2] !== "BR") {
      var mk = MERCADOS[suf[2]];
      r.grupo = "ext"; r.classe = /etf/.test(tc) || a.tp === "etf_eu" || a.tp === "etf_int" ? "ETFs (exterior)" : "Ações (exterior)";
      r.mercado = suf[2]; r.pais = mk.pais; r.moeda = mk.moeda; r.s = suf[1] + mk.cnbc; r.fonte = "cnbc";
      return r;
    }
    if (suf && suf[2] === "SA") tk = suf[1];
    if (a.tp === "etf_eu" && UCITS[tk]) {
      var u = UCITS[tk].split("."), m2 = MERCADOS[u[1]];
      r.grupo = "ext"; r.classe = "ETFs (exterior)"; r.mercado = u[1]; r.pais = m2.pais; r.moeda = m2.moeda; r.s = u[0] + m2.cnbc; r.fonte = "cnbc";
      return r;
    }
    var tkB3 = tk.replace(/F$/, "");
    if (!ext && /^[A-Z0-9]{4}\d{1,2}$/.test(tkB3) && (TP_BR[a.tp] || !a.tp)) {
      r.grupo = "rv"; r.mercado = "B3"; r.s = tkB3 + "-BR"; r.fonte = "cnbc"; r.b3 = tkB3;
      r.classe = a.tp === "bdr" || /\bbdr/.test(tc) || /3[2-5]$/.test(tkB3) && a.tp !== "fii" ? "BDRs" : /etf/.test(tc) || a.tp === "etf" ? "ETFs" : a.tp === "fii" || a.tp === "fiagro" || /fii/.test(tc) ? "Fundos imobiliários" : "Ações";
      return r;
    }
    if (TP_US[a.tp] && /^[A-Z][A-Z0-9.\-]{0,6}$/.test(tk)) {
      r.grupo = "ext"; r.mercado = "EUA"; r.pais = "Estados Unidos"; r.moeda = "USD"; r.s = tk; r.fonte = "cnbc";
      r.classe = a.tp === "reit" ? "REITs" : a.tp === "etf_int" ? "ETFs (exterior)" : "Ações (exterior)";
      return r;
    }
    if (a.tp === "caixa" || /^caixa/.test(fold(tk))) { r.grupo = "caixa"; r.classe = "Caixa"; r.rf = { i: "zero", t: 0 }; return r; }
    if (TP_RF[a.tp]) { r.grupo = "rf"; r.classe = a.tp === "tesouro" ? "Tesouro Direto" : "Renda fixa"; r.rf = indexadorRF(a); return r; }
    if (TP_FUNDO[a.tp]) { r.grupo = "fundos"; r.classe = "Fundos"; if (a.tp === "fundo_rf") r.rf = { i: "cdi", t: 100 }; return r; }
    if (ext) { r.grupo = "ext"; r.classe = "Exterior (outros)"; }
    return r;
  }

  /* O que vai para o Painel do Cliente: só posições (nome, quantidade, preço e posição do Gorila). Nunca taxa ou fee. */
  function posicoesParaPortal(ativos) {
    var itens = [];
    (ativos || []).forEach(function (a) {
      if (!a || a._liquidado) return;
      var v = +a.posR || 0;
      if (!(v > 0)) return;
      var c = classificar(a);
      var q = +a.qtd || 0, pa = +a.pa || 0;
      if (c.fonte && !(q > 0)) { c.fonte = null; c.s = null; }
      var it = {
        n: (redigir(a.nm || a.tk || "Investimento").replace(/\s+-\s*$/, "").slice(0, 70) || "Investimento"),
        tk: c.fonte ? String(a.tk || "").trim().toUpperCase().slice(0, 16) : "",
        g: c.grupo, cl: c.classe, pais: c.pais, moeda: c.moeda, mk: c.mercado,
        inst: (redigir(a.inst || a.instituicao || a.corretora || "").slice(0, 40) || "Outras"),
        q: q, pa: pa > 0 ? pa : (q > 0 ? v / q : 0), v: round2(v)
      };
      if (c.fonte) { it.s = c.s; it.f = c.fonte; if (c.b3) it.b3 = c.b3; }
      if (c.rf) it.rf = c.rf;
      itens.push(it);
    });
    return { v: 2, itens: itens };
  }

  /* ---------- horário de mercado ---------- */
  function partes(tz, d) {
    var o = {};
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false })
        .formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    } catch (e) { return null; }
    return { data: o.year + "-" + o.month + "-" + o.day, hm: (+o.hour % 24) * 60 + (+o.minute), wd: o.weekday };
  }
  /* v585: calendário de pregões. Fim de semana nunca é pregão; B3 e NYSE/Nasdaq também fecham nos feriados abaixo
     (B3: Confraternização, Carnaval seg/ter, Sexta-feira Santa, Tiradentes, Trabalho, Corpus Christi, Independência,
     N. Sra. Aparecida, Finados, Proclamação, Consciência Negra (desde 2024), véspera de Natal, Natal e último dia do ano;
     EUA: Ano-Novo, Luther King, Presidents, Sexta-feira Santa, Memorial, Juneteenth, Independência, Labor, Ação de Graças
     e Natal, com a regra de feriado observado). Antes, "Último pregão (sáb, 05/12)" podia aparecer quando a data de
     uma cotação vinha em UTC (fechamento de sexta à noite nos EUA = sábado em UTC). */
  function iso(y, m, d) { return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0"); }
  function addDias(s, n) { var q = s.split("-"); return new Date(Date.UTC(+q[0], +q[1] - 1, +q[2], 12) + n * 86400000).toISOString().slice(0, 10); }
  function diaDaSemana(s) { var q = s.split("-"); return new Date(Date.UTC(+q[0], +q[1] - 1, +q[2], 12)).getUTCDay(); }
  function pascoa(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(y, mes, dia);
  }
  var _fer = {};
  function feriados(mk, y) {
    var ch = mk + y;
    if (_fer[ch]) return _fer[ch];
    var out = {}, P = pascoa(y);
    var add = function (s) { out[s] = 1; };
    if (mk === "B3") {
      ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "12-24", "12-25", "12-31"].forEach(function (md) { add(y + "-" + md); });
      if (y >= 2024) add(y + "-11-20");
      add(addDias(P, -48)); add(addDias(P, -47)); add(addDias(P, -2)); add(addDias(P, 60));
    } else if (mk === "EUA") {
      var obs = function (s) { var w = diaDaSemana(s); return w === 6 ? addDias(s, -1) : w === 0 ? addDias(s, 1) : s; };
      var nEsimo = function (mes, wd, n) { var s = iso(y, mes, 1); while (diaDaSemana(s) !== wd) s = addDias(s, 1); return addDias(s, 7 * (n - 1)); };
      var ultimo = function (mes, wd) { var s = addDias(iso(mes === 12 ? y + 1 : y, mes === 12 ? 1 : mes + 1, 1), -1); while (diaDaSemana(s) !== wd) s = addDias(s, -1); return s; };
      if (diaDaSemana(iso(y, 1, 1)) !== 6) add(obs(iso(y, 1, 1)));   /* Ano-Novo no sábado não é observado na sexta */
      add(nEsimo(1, 1, 3)); add(nEsimo(2, 1, 3)); add(addDias(P, -2)); add(ultimo(5, 1));
      if (y >= 2022) add(obs(iso(y, 6, 19)));
      add(obs(iso(y, 7, 4))); add(nEsimo(9, 1, 1)); add(nEsimo(11, 4, 4)); add(obs(iso(y, 12, 25)));
    }
    _fer[ch] = out;
    return out;
  }
  function ehPregao(mk, s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var w = diaDaSemana(s);
    if (w === 0 || w === 6) return false;
    if (mk === "B3" || mk === "EUA") return !feriados(mk, +s.slice(0, 4))[s];
    return true;
  }
  function pregaoAnterior(mk, s) { var d = addDias(s, -1), n = 0; while (!ehPregao(mk, d) && n++ < 15) d = addDias(d, -1); return d; }
  /* último pregão do mercado em "agora": hoje, se hoje tem pregão e ele já abriu; senão, o pregão anterior */
  function ultimoPregaoDe(mk, agora) {
    var m = MERCADOS[mk];
    if (!m || m.h24 || m.fx) return null;
    var p = partes(m.tz, agora instanceof Date ? agora : new Date(agora || Date.now()));
    if (!p) return null;
    if (ehPregao(mk, p.data) && p.hm >= m.ab) return p.data;
    return pregaoAnterior(mk, p.data);
  }
  /* data de uma cotação levada para um pregão real: nunca depois do último pregão, nunca fim de semana ou feriado */
  function dataDoPregao(mk, d, agora) {
    if (!d || !MERCADOS[mk] || MERCADOS[mk].h24 || MERCADOS[mk].fx) return d || null;
    var ult = ultimoPregaoDe(mk, agora);
    var x = ult && d > ult ? ult : d;
    if (!ehPregao(mk, x)) x = pregaoAnterior(mk, x);
    return x;
  }
  function mercadoAberto(id, agora) {
    var m = MERCADOS[id];
    if (!m) return { aberto: false, data: "" };
    var p = partes(m.tz, agora instanceof Date ? agora : new Date(agora || Date.now()));
    if (!p) return { aberto: false, data: "" };
    if (m.h24) return { aberto: true, data: p.data };
    var util = p.wd !== "Sat" && p.wd !== "Sun" && (m.fx || ehPregao(id, p.data));
    return { aberto: !!(util && p.hm >= m.ab && p.hm < m.fe), data: p.data };
  }
  function statusMercado(agora) {
    var d = agora instanceof Date ? agora : new Date(agora || Date.now());
    var out = { hoje: (partes("America/Sao_Paulo", d) || {}).data || "" };
    Object.keys(MERCADOS).forEach(function (k) { out[k] = mercadoAberto(k, d); });
    out.br = out.B3; out.us = out.EUA;
    out.algumAberto = Object.keys(MERCADOS).some(function (k) { return !MERCADOS[k].h24 && !MERCADOS[k].fx && out[k].aberto; });
    return out;
  }

  /* ---------- leitura das fontes ---------- */
  /* "2026-12-04" fica como está; com hora e fuso ("2026-12-05T01:00:00.000+0000") vira a data de São Paulo — o
     fechamento de sexta nos EUA (16h ET) é sexta aqui, mas sábado em UTC. */
  function dataLocalDe(t) {
    var s = String(t || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})$/);
    if (m) {
      var off = m[5] === "Z" ? "+00:00" : m[5].length === 5 ? m[5].slice(0, 3) + ":" + m[5].slice(3) : m[5];
      var ts = Date.parse(m[1] + "T" + m[2] + ":" + m[3] + ":" + (m[4] || "00") + off);
      if (isFinite(ts)) { var p = partes("America/Sao_Paulo", new Date(ts)); if (p) return p.data; }
    }
    var d = s.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  }
  function parseCNBC(json) {
    var out = {};
    var lista = json && json.FormattedQuoteResult && json.FormattedQuoteResult.FormattedQuote;
    if (!lista) return out;
    if (!Array.isArray(lista)) lista = [lista];
    lista.forEach(function (q) {
      if (!q || String(q.code) !== "0") return;
      var p = num(q.last), ch = num(q.change);
      if (!(p > 0)) return;
      var prev = isFinite(ch) ? p - ch : num(q.previous_day_closing);
      var d = dataLocalDe(q.last_time);
      out[String(q.symbol || "").toUpperCase()] = { p: p, prev: prev > 0 ? prev : null, d: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null, moeda: q.currencyCode || null, f: "CNBC" };
    });
    return out;
  }
  function parseB3(json) {
    var t = json && json.Trad && json.Trad[0];
    var q = t && t.scty && t.scty.SctyQtn;
    if (!q) return null;
    var p = num(q.curPrc), pct = num(q.prcFlcn);
    if (!(p > 0)) return null;
    return { sym: String(t.scty.symb || "").toUpperCase(), q: { p: p, prev: isFinite(pct) ? p / (1 + pct / 100) : null, d: null, moeda: "BRL", f: "B3" } };
  }
  function parseAwesome(json) {
    var out = {};
    Object.keys(json || {}).forEach(function (k) {
      var q = json[k];
      if (!q || q.codein !== "BRL") return;
      var p = num(q.bid), v = num(q.varBid);
      if (!(p > 0)) return;
      out[String(q.code).toUpperCase()] = { p: p, prev: isFinite(v) ? p - v : null, d: String(q.create_date || "").slice(0, 10) || null, f: "AwesomeAPI" };
    });
    return out;
  }
  function parseCoinGecko(json) {
    var out = {};
    Object.keys(json || {}).forEach(function (id) {
      var q = json[id], p = num(q && q.brl), ch = num(q && q.brl_24h_change);
      if (!(p > 0)) return;
      out[id] = { p: p, prev: isFinite(ch) ? p / (1 + ch / 100) : null, d: null, moeda: "BRL", f: "CoinGecko" };
    });
    return out;
  }
  function parseSGS(json) {
    var u = Array.isArray(json) && json.length ? json[json.length - 1] : null;
    if (!u) return null;
    var v = num(String(u.valor || "").replace(",", "."));
    return v > 0 && v < 1 ? v : null;
  }

  /* ---------- cálculo ---------- */
  function taxaDiaRF(rf, cdi) {
    if (!rf || rf.i === "zero") return 0;
    if (rf.i === "pre") return Math.pow(1 + rf.t / 100, 1 / 252) - 1;
    return cdi > 0 ? (cdi / 100) * (rf.t / 100) : 0;
  }
  function moedaNormal(m) {
    var c = String(m || "").trim();
    var up = c.toUpperCase();
    if (c === "GBp" || up === "GBX") return ["GBP", 0.01];
    if (SUBUNIDADE[up] && up !== "GBP") return SUBUNIDADE[up];
    return [up || "BRL", 1];
  }
  function cotacaoDo(it, cot) {
    if (it.f === "cg") return cot.cg && cot.cg[it.s] ? Object.assign({}, cot.cg[it.s], { moeda: "BRL" }) : null;
    if (it.f === "cnbc") return (cot.q && cot.q[String(it.s).toUpperCase()]) || (it.b3 && cot.b3 && cot.b3[it.b3]) || null;
    if (it.f === "fx") return cot.fx && cot.fx[it.s] ? Object.assign({ moeda: "BRL" }, cot.fx[it.s]) : null;
    return null;
  }
  function agrupar(lista, chave) {
    var g = {}, total = 0;
    lista.forEach(function (x) {
      var k = x[chave] || "Outros";
      if (!g[k]) g[k] = { nome: k, valor: 0, hoje: 0, itens: [] };
      g[k].valor += x.vivo; g[k].hoje += x.hoje; g[k].itens.push(x); total += x.vivo;
    });
    return Object.keys(g).map(function (k) {
      var o = g[k];
      o.valor = round2(o.valor); o.hoje = round2(o.hoje);
      o.pct = total > 0 ? Math.round(o.valor / total * 1000) / 10 : 0;
      var base = o.valor - o.hoje;
      o.hojePct = base > 0 ? Math.round(o.hoje / base * 10000) / 100 : 0;
      o.itens.sort(function (a, b) { return b.vivo - a.vivo; });
      o.qtd = o.itens.length;
      return o;
    }).sort(function (a, b) { return b.valor - a.valor; });
  }
  /* pos: saída de posicoesParaPortal. cot: {q:{SIM:q}, b3:{TK:q}, cg:{id:q}, fx:{USD:q}, cdi:%/dia}. total: saldo do Gorila. */
  function calcularVivo(pos, cot, total, opts) {
    opts = opts || {};
    cot = cot || {};
    var itens = (pos && pos.itens) || [];
    var trava = opts.trava != null ? opts.trava : TRAVA;
    var dadosAte = opts.dadosAte || null;
    var agora = opts.agora || Date.now();
    var r = { totalGorila: round2(total), delta: 0, hoje: 0, cotados: 0, cotaveis: 0, valorVivo: 0, valorDiario: 0, problemas: [], fontes: {}, datas: {}, mercadosUsados: {} };
    var rfDia = 0;
    var lista = itens.map(function (it) {
      var x = { n: it.n, tk: it.tk, cl: it.cl, g: it.g, pais: it.pais, moeda: it.moeda, inst: it.inst, q: it.q, v: it.v, vivo: it.v, hoje: 0, pct: 0, status: "diario", mk: it.mk };
      if (it.rf) { x.diaEstimado = round2(it.v * taxaDiaRF(it.rf, cot.cdi)); rfDia += x.diaEstimado; if (it.rf.i !== "zero") x.status = "estimado"; }
      if (!it.f) { r.valorDiario += it.v; return x; }
      r.cotaveis++;
      var q = cotacaoDo(it, cot);
      var motivo = null;
      if (!q || !(q.p > 0)) motivo = "sem cotação";
      var mn = q ? moedaNormal(q.moeda || it.moeda) : ["BRL", 1];
      var fx = mn[0] === "BRL" ? { p: 1, prev: 1 } : (cot.fx && cot.fx[mn[0]]);
      if (!motivo && !(fx && fx.p > 0)) motivo = "sem câmbio " + mn[0];
      var preco = 0, ref = it.pa > 0 ? it.pa : 0;
      if (!motivo) {
        preco = q.p * mn[1] * fx.p;
        if (dadosAte && q.d && q.d < dadosAte) motivo = "cotação mais antiga que a carteira";
        else if (ref > 0 && Math.abs(preco / ref - 1) > trava) motivo = "fora da trava de " + Math.round(trava * 100) + "%";
      }
      if (motivo) { r.problemas.push({ tk: it.tk || it.n, motivo: motivo }); r.valorDiario += it.v; x.status = "diario"; return x; }
      var vivo = it.q * preco;
      var ant = q.prev > 0 ? it.q * q.prev * mn[1] * (fx.prev > 0 ? fx.prev : fx.p) : vivo;
      x.vivo = round2(vivo); x.hoje = round2(vivo - ant); x.pct = ant > 0 ? round2((vivo / ant - 1) * 100) : 0;
      x.precoOrig = q.p * mn[1]; x.moedaCot = mn[0]; x.d = q.d ? dataDoPregao(it.mk, q.d, agora) : null;
      var ma = it.mk ? mercadoAberto(it.mk, agora) : { aberto: false, data: "" };
      x.status = ma.aberto && (!q.d || q.d === ma.data) ? "aovivo" : "fechado";
      if (MERCADOS[it.mk] && MERCADOS[it.mk].h24) x.status = "aovivo";
      r.delta += vivo - it.v; r.hoje += vivo - ant; r.cotados++; r.valorVivo += vivo;
      r.fontes[q.f] = 1; if (fx.f) r.fontes[fx.f] = 1;
      r.mercadosUsados[it.mk] = 1;
      if (x.d && it.mk && (!r.datas[it.mk] || x.d > r.datas[it.mk])) r.datas[it.mk] = x.d;
      return x;
    });
    r.delta = round2(r.delta); r.hoje = round2(r.hoje); r.valorVivo = round2(r.valorVivo); r.valorDiario = round2(r.valorDiario);
    r.total = round2((+total || 0) + r.delta);
    var base = r.total - r.hoje;
    r.hojePct = base > 0 ? Math.round(r.hoje / base * 10000) / 100 : 0;
    r.rf = { valor: r.valorDiario, diaEstimado: cot.cdi > 0 ? round2(rfDia) : null };
    r.itens = lista;
    r.grupos = { classe: agrupar(lista, "cl"), pais: agrupar(lista, "pais"), moeda: agrupar(lista, "moeda"), instituicao: agrupar(lista, "inst") };
    r.movimentos = lista.filter(function (x) { return x.status === "aovivo" || x.status === "fechado"; }).sort(function (a, b) { return Math.abs(b.hoje) - Math.abs(a.hoje); });
    r.aberto = lista.some(function (x) { return x.status === "aovivo" && !(MERCADOS[x.mk] && MERCADOS[x.mk].h24); });
    var ds = Object.keys(r.datas).filter(function (k) { return k !== "CRIPTO" && k !== "FX"; }).map(function (k) { return r.datas[k]; }).sort();
    r.ultimoPregao = ds.length ? ds[ds.length - 1] : null;
    /* v585: cotação sem data (B3 de reserva) não inventa dia: usa o último pregão real do mercado */
    if (!r.ultimoPregao) {
      var mks = Object.keys(r.mercadosUsados).filter(function (k) { return MERCADOS[k] && !MERCADOS[k].h24 && !MERCADOS[k].fx; });
      var ups = mks.map(function (k) { return ultimoPregaoDe(k, agora); }).filter(Boolean).sort();
      r.ultimoPregao = ups.length ? ups[ups.length - 1] : null;
    }
    r.temCotacao = r.cotados > 0;
    return r;
  }

  /* ---------- textos ---------- */
  function fmtBRL(v) { return "R$ " + Math.abs(+v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmtPct(v) { return (v >= 0 ? "+" : "−") + Math.abs(+v || 0).toFixed(2).replace(".", ",") + "%"; }
  var SIMBOLO = { BRL: "R$", USD: "US$", EUR: "€", GBP: "£", CHF: "CHF", CAD: "C$", AUD: "A$", JPY: "¥", HKD: "HK$" };
  function fmtMoeda(v, moeda) {
    var casas = Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 2 : 4;
    return (SIMBOLO[moeda] || moeda || "") + " " + (+v || 0).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  }
  function diaSemana(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
    return DIAS[d.getUTCDay()] + ", " + p[2] + "/" + p[1];
  }
  function hhmm(ts) {
    try { return new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }); } catch (e) { return ""; }
  }
  function haQuanto(ts, agora) {
    var min = Math.max(0, Math.round(((agora || Date.now()) - ts) / 60000));
    if (min < 1) return "agora";
    if (min < 60) return "há " + min + " min";
    var h = Math.round(min / 60);
    return "há " + h + " h";
  }
  function textos(r, atualizadoEm, agora) {
    if (!r || !r.temCotacao) return null;
    /* v585: trava final — o rótulo nunca mostra sábado/domingo (mesmo com um resultado antigo guardado) */
    if (r.ultimoPregao && /^\d{4}-\d{2}-\d{2}$/.test(r.ultimoPregao)) { var _w = diaDaSemana(r.ultimoPregao); if (_w === 0 || _w === 6) r = Object.assign({}, r, { ultimoPregao: addDias(r.ultimoPregao, _w === 6 ? -1 : -2) }); }
    var valor = (r.hoje >= 0 ? "+" : "−") + fmtBRL(r.hoje) + " (" + fmtPct(r.hojePct) + ")";
    var rotulo = r.aberto ? "Hoje" : "Último pregão" + (r.ultimoPregao ? " (" + diaSemana(r.ultimoPregao) + ")" : "");
    var quando = atualizadoEm ? "atualizado " + haQuanto(atualizadoEm, agora) + " (" + hhmm(atualizadoEm) + ")" : "";
    var rodape = r.aberto
      ? "Cotações com atraso de até 15 min · " + quando
      : "Mercados fechados · fechamento" + (r.ultimoPregao ? " de " + diaSemana(r.ultimoPregao) : "") + (quando ? " · " + quando : "");
    return { rotulo: rotulo, valor: valor, positivo: r.hoje >= 0, rodape: rodape, quando: quando };
  }

  /* ---------- rede (só no navegador) ---------- */
  var CACHE_KEY = "cv_cotacoes_v565b";
  function comTimeout(f, url, ms) {
    return new Promise(function (ok, erro) {
      var t = setTimeout(function () { erro(new Error("timeout")); }, ms || 8000);
      f(url).then(function (res) { clearTimeout(t); if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
        .then(ok, function (e) { clearTimeout(t); erro(e); });
    });
  }
  function cacheVazio() { return { q: {}, b3: {}, cg: {}, fx: {}, cdi: null, ts: {} }; }
  function lerCache() { try { var c = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); return c && c.q ? c : cacheVazio(); } catch (e) { return cacheVazio(); } }
  function gravarCache(c) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) {} }
  function cnbcURL(syms) {
    return "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + encodeURIComponent(syms.join("|")) + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=0&output=json";
  }
  /* Busca o que falta ou venceu. Validade: 5 min com algum mercado aberto, 60 min com tudo fechado, CDI 12 h. */
  function buscar(pos, opts) {
    opts = opts || {};
    var f = opts.fetch || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    if (!f) return Promise.resolve(null);
    var agora = opts.agora || Date.now();
    var mk = statusMercado(agora);
    var validade = mk.algumAberto ? 4.5 * 60000 : 60 * 60000;
    var c = opts.cache || lerCache();
    ["q", "b3", "cg", "fx", "ts"].forEach(function (k) { c[k] = c[k] || {}; });
    var velho = function (k) { return !c.ts[k] || agora - c.ts[k] > validade; };
    var itens = (pos && pos.itens) || [];
    var cnbc = {}, cg = {}, moedas = {}, temRF = false;
    itens.forEach(function (it) {
      if (it.rf) temRF = true;
      if (it.f === "cnbc" && velho("q:" + it.s)) cnbc[it.s] = it;
      if (it.f === "cg" && velho("cg:" + it.s)) cg[it.s] = 1;
      if (it.f === "fx") moedas[it.s] = 1;
      if (it.moeda && /^[A-Z]{3}$/.test(it.moeda) && it.moeda !== "BRL") moedas[it.moeda] = 1;
    });
    var jobs = [];
    var syms = Object.keys(cnbc);
    for (var i = 0; i < syms.length; i += 25) (function (lote) {
      jobs.push(comTimeout(f, cnbcURL(lote)).then(function (j) {
        var m = parseCNBC(j);
        lote.forEach(function (s) { var q = m[String(s).toUpperCase()]; if (q) { c.q[String(s).toUpperCase()] = q; c.ts["q:" + s] = agora; if (q.moeda) { var mn = moedaNormal(q.moeda)[0]; if (mn !== "BRL") moedas[mn] = 1; } } });
      }).catch(function () {}));
    })(syms.slice(i, i + 25));
    var ids = Object.keys(cg);
    if (ids.length) {
      jobs.push(comTimeout(f, "https://api.coingecko.com/api/v3/simple/price?ids=" + ids.join(",") + "&vs_currencies=brl&include_24hr_change=true").then(function (j) {
        var m = parseCoinGecko(j); Object.keys(m).forEach(function (id) { c.cg[id] = m[id]; c.ts["cg:" + id] = agora; });
      }).catch(function () {}));
    }
    if (temRF && (!c.cdi || !c.ts.cdi || agora - c.ts.cdi > 12 * 3600000)) {
      jobs.push(comTimeout(f, "https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados/ultimos/1?formato=json").then(function (j) {
        var v = parseSGS(j); if (v) { c.cdi = v; c.ts.cdi = agora; }
      }).catch(function () {}));
    }
    return Promise.all(jobs).then(function () {
      var fase2 = [];
      /* Câmbio: um pedido para as moedas comuns, um para cada moeda rara; CNBC de reserva. */
      var precisa = Object.keys(moedas).filter(function (m) { return velho("fx:" + m); });
      if (precisa.length) {
        var fixas = FX_FIXO.filter(function (m) { return precisa.indexOf(m) >= 0; });
        var raras = precisa.filter(function (m) { return FX_FIXO.indexOf(m) < 0; });
        var pedidos = [];
        if (fixas.length) pedidos.push(fixas);
        raras.forEach(function (m) { pedidos.push([m]); });
        pedidos.forEach(function (lst) {
          fase2.push(comTimeout(f, "https://economia.awesomeapi.com.br/json/last/" + lst.map(function (m) { return m + "-BRL"; }).join(",")).then(function (j) {
            var m = parseAwesome(j); Object.keys(m).forEach(function (k) { c.fx[k] = m[k]; c.ts["fx:" + k] = agora; });
          }).catch(function () {}));
        });
      }
      /* Reserva B3 para quem a CNBC não trouxe (até 40 tickers, 4 de cada vez). */
      var faltamB3 = itens.filter(function (it) { return it.b3 && cnbc[it.s] && c.ts["q:" + it.s] !== agora; }).map(function (it) { return it.b3; }).slice(0, 40);
      var fila = faltamB3.slice();
      function proximo() {
        var t = fila.shift();
        if (!t) return Promise.resolve();
        return comTimeout(f, "https://cotacao.b3.com.br/mds/api/v1/instrumentQuotation/" + encodeURIComponent(t), 6000).then(function (j) {
          var x = parseB3(j); if (x && x.sym === t) { c.b3[t] = x.q; c.ts["b3:" + t] = agora; }
        }).catch(function () {}).then(proximo);
      }
      fase2.push(proximo(), proximo(), proximo(), proximo());
      return Promise.all(fase2).then(function () { return precisa; });
    }).then(function (precisa) {
      var semFx = (precisa || []).filter(function (m) { return c.ts["fx:" + m] !== agora && FX_CNBC_OK[m]; });
      if (!semFx.length) return;
      return comTimeout(f, cnbcURL(semFx.map(function (m) { return FX_CNBC_OK[m]; }))).then(function (j) {
        var m = parseCNBC(j);
        semFx.forEach(function (k) { var q = m[FX_CNBC_OK[k]]; if (q) { c.fx[k] = { p: q.p, prev: q.prev, d: q.d, f: "CNBC" }; c.ts["fx:" + k] = agora; } });
      }).catch(function () {});
    }).then(function () {
      c.atualizadoEm = agora;
      if (!opts.cache) gravarCache(c);
      return c;
    });
  }
  /* Busca agora e repete a cada 5 min enquanto a página está visível e algum mercado está aberto. */
  function assinar(pos, cb, opts) {
    var vivo = true, timer = null;
    function rodar() { if (vivo) buscar(pos, opts).then(function (c) { if (vivo && c) cb(c); }).catch(function () {}); }
    var tem = pos && pos.itens && pos.itens.some(function (it) { return it.f || it.rf; });
    if (tem) {
      rodar();
      timer = setInterval(function () {
        if (typeof document !== "undefined" && document.hidden) return;
        var mk = statusMercado(Date.now());
        var temCripto = pos.itens.some(function (it) { return it.f === "cg" || it.mk === "CRIPTO"; });
        if (mk.algumAberto || temCripto) rodar();
      }, 5 * 60000);
    }
    return function () { vivo = false; if (timer) clearInterval(timer); };
  }

  return {
    TRAVA: TRAVA, MERCADOS: MERCADOS,
    classificar: classificar, indexadorRF: indexadorRF, posicoesParaPortal: posicoesParaPortal,
    statusMercado: statusMercado, mercadoAberto: mercadoAberto,
    ehPregao: ehPregao, feriados: feriados, ultimoPregaoDe: ultimoPregaoDe, dataDoPregao: dataDoPregao, dataLocalDe: dataLocalDe, pascoa: pascoa,
    parseCNBC: parseCNBC, parseB3: parseB3, parseAwesome: parseAwesome, parseCoinGecko: parseCoinGecko, parseSGS: parseSGS,
    calcularVivo: calcularVivo, textos: textos, haQuanto: haQuanto, diaSemana: diaSemana,
    fmtBRL: fmtBRL, fmtPct: fmtPct, fmtMoeda: fmtMoeda,
    buscar: buscar, assinar: assinar
  };
});
