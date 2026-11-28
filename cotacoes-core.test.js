/* Teste da carteira ao vivo (v565). Só dados sintéticos, sem rede. */
var C = require("./cotacoes-core.js");
var falhas = 0;
function eq(nome, a, b) {
  if (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) > 0.011 : a !== b) { falhas++; console.error("FALHOU " + nome + ": " + a + " != " + b); }
  else console.log("ok " + nome + " = " + a);
}
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
var EXT = { _gClasse: "Investimento No Exterior", _gSubCl: "Renda Variável" };
function ext(o) { return Object.assign({}, EXT, o); }

var ativos = [
  { tk: "PETR4", nm: "PETR4", tp: "acao", qtd: 100, pa: 40, posR: 4000, inst: "Banco A", _gClasse: "Renda Variável", _gSubCl: "Ações" },
  { tk: "XPML11", nm: "XPML11", tp: "fii", qtd: 10, pa: 100, posR: 1000, inst: "Banco A", _gClasse: "Renda Variável", _gSubCl: "FIIs" },
  { tk: "BOVA11", nm: "BOVA11", tp: "fii", qtd: 10, pa: 120, posR: 1200, inst: "Banco A", _gClasse: "Renda Variável", _gSubCl: "ETFs" },
  { tk: "AAPL34", nm: "AAPL34", tp: "acao", qtd: 20, pa: 50, posR: 1000, inst: "Banco A", _gClasse: "Renda Variável", _gSubCl: "BDRs" },
  { tk: "ITSA4F", nm: "ITSA4F", tp: "acao", qtd: 5, pa: 10, posR: 50, inst: "Banco A" },
  ext({ tk: "VOO", nm: "VOO", tp: "etf_int", qtd: 2, pa: 2750, posR: 5500, inst: "Corretora US" }),
  ext({ tk: "VWCE", nm: "Vanguard All-World UCITS", tp: "etf_eu", qtd: 10, pa: 1000, posR: 10000, inst: "Corretora EU" }),
  ext({ tk: "VOD.L", nm: "Vodafone", tp: "stock_us", qtd: 1000, pa: 7.5, posR: 7500, inst: "Corretora EU" }),
  ext({ tk: "MC.PA", nm: "LVMH", tp: "stock_us", qtd: 2, pa: 2400, posR: 4800, inst: "Corretora EU" }),
  { tk: "BTC", nm: "BTC", tp: "acao", qtd: 0.1, pa: 300000, posR: 30000, inst: "Exchange", _gClasse: "Moedas", _gSubCl: "Criptomoeda" },
  { tk: "Dólar", nm: "Dólar", tp: "acao", qtd: 1000, pa: 5.5, posR: 5500, inst: "Corretora US", _gClasse: "Moedas", _gSubCl: "Moeda" },
  { tk: "CDB 110% CDI X", nm: "CDB 110% CDI BANCO X 01/01/2030", tp: "cdb", qtd: 1, pa: 10000, posR: 10000, inst: "Banco B" },
  { tk: "CDB 12.5% a.a.", nm: "CDB 12.5% a.a. BANCO Y", tp: "cdb", qtd: 1, posR: 5000, inst: "Banco B" },
  { tk: "Caixa (BRL)", nm: "Caixa (BRL)", tp: "caixa", qtd: 100, pa: 1, posR: 100, inst: "Banco B" },
  { tk: "MULTI", nm: "FUNDO MULTI 12.345.678/0001-90", tp: "fundo_mm", qtd: 1, posR: 3000, inst: "Banco B" },
  { tk: "TAXA", nm: "Taxa Courinvest", tp: "outro", qtd: 1, posR: 10, inst: "Banco B" },
  { tk: "VELHO3", nm: "VELHO3", tp: "acao", qtd: 10, pa: 10, posR: 0, _liquidado: true }
];
var pos = C.posicoesParaPortal(ativos);
var por = {}; pos.itens.forEach(function (i) { por[i.tk || i.n] = i; });
eq("itens (liquidado fora)", pos.itens.length, 16);
eq("PETR4 na B3 pela CNBC", por.PETR4.s, "PETR4-BR");
eq("FII", por.XPML11.cl, "Fundos imobiliários");
eq("ETF da B3 marcado como FII vira ETF", por.BOVA11.cl, "ETFs");
eq("BDR", por.AAPL34.cl, "BDRs");
eq("fracionário vira ticker cheio", por.ITSA4F.s, "ITSA4-BR");
eq("EUA", por.VOO.pais, "Estados Unidos");
eq("UCITS sem sufixo vai para XETRA", por.VWCE.s, "VWCE.DE");
eq("UCITS moeda", por.VWCE.moeda, "EUR");
eq("Londres", por["VOD.L"].pais, "Reino Unido");
eq("Paris usa o formato da CNBC", por["MC.PA"].s, "MC-FR");
eq("cripto pela CoinGecko", por.BTC.s, "bitcoin");
eq("dólar em conta é câmbio", por["DÓLAR"].f, "fx");
var multi = pos.itens.filter(function (i) { return /MULTI/.test(i.n); })[0];
truth("CNPJ some do nome", multi && multi.n.indexOf("0001") < 0);
truth("nome com Courinvest não aparece", JSON.stringify(pos).toLowerCase().indexOf("courinvest") < 0);
var cdb = pos.itens.filter(function (i) { return i.rf && i.rf.i === "cdi" && i.rf.t === 110; })[0];
truth("CDB 110% do CDI", !!cdb);
truth("CDB pré 12,5%", pos.itens.some(function (i) { return i.rf && i.rf.i === "pre" && i.rf.t === 12.5; }));

/* horário de mercado */
var sab = C.statusMercado(new Date("2026-11-28T15:00:00-03:00"));
truth("sábado: tudo fechado", !sab.algumAberto && sab.CRIPTO.aberto);
var qua = C.statusMercado(new Date("2026-11-25T14:00:00-03:00"));
truth("quarta 14h: B3 e EUA abertos, Londres fechada (16h30 local)", qua.B3.aberto && qua.EUA.aberto && !qua.L.aberto);
truth("quarta 10h30: Londres e XETRA abertas, EUA não", (function (s) { return s.L.aberto && s.DE.aberto && !s.EUA.aberto; })(C.statusMercado(new Date("2026-11-25T10:30:00-03:00"))));
truth("julho 10h45: EUA abertos (horário de verão)", C.statusMercado(new Date("2026-07-15T10:45:00-03:00")).EUA.aberto);
truth("Tóquio aberto às 23h de Brasília", C.statusMercado(new Date("2026-11-25T23:00:00-03:00")).T.aberto);

/* fontes */
var cn = C.parseCNBC({ FormattedQuoteResult: { FormattedQuote: [
  { symbol: "PETR4-BR", code: 0, last: "42.14", change: "-1.05", last_time: "2026-11-27", currencyCode: "BRL" },
  { symbol: "VOO", code: 0, last: "1,234.50", change: "+4.50", last_time: "2026-11-27T16:00:00.000-0500", currencyCode: "USD" },
  { symbol: "XXXX", code: 1 }
] } });
eq("CNBC preço", cn["PETR4-BR"].p, 42.14);
eq("CNBC anterior = preço − variação", cn["PETR4-BR"].prev, 43.19);
eq("CNBC milhar com vírgula", cn.VOO.p, 1234.5);
truth("CNBC ignora erro", !cn.XXXX);
var b3 = C.parseB3({ Trad: [{ scty: { symb: "MXRF11", SctyQtn: { curPrc: 10.2, prcFlcn: 2 } } }] });
eq("B3 anterior", b3.q.prev, 10);
var fxp = C.parseAwesome({ USDBRL: { code: "USD", codein: "BRL", bid: "5.50", varBid: "-0.10", create_date: "2026-11-27 18:35:19" }, EURBRL: { code: "EUR", codein: "BRL", bid: "6", varBid: "0" } });
eq("dólar", fxp.USD.p, 5.5); eq("dólar anterior", fxp.USD.prev, 5.6); eq("euro", fxp.EUR.p, 6);
var cgp = C.parseCoinGecko({ bitcoin: { brl: 330000, brl_24h_change: 10 } });
eq("cripto em reais", cgp.bitcoin.p, 330000); eq("cripto 24 h", cgp.bitcoin.prev, 300000);
eq("CDI do dia", C.parseSGS([{ data: "26/11/2026", valor: "0.050788" }]), 0.050788);

/* cálculo */
var cot = {
  q: {
    "PETR4-BR": { p: 42, prev: 41, d: "2026-11-27", moeda: "BRL", f: "CNBC" },
    "XPML11-BR": { p: 101, prev: 100, d: "2026-11-27", moeda: "BRL", f: "CNBC" },
    "AAPL34-BR": { p: 80, prev: 79, d: "2026-11-27", moeda: "BRL", f: "CNBC" },
    VOO: { p: 500, prev: 495, d: "2026-11-27", moeda: "USD", f: "CNBC" },
    "VWCE.DE": { p: 170, prev: 168, d: "2026-11-27", moeda: "EUR", f: "CNBC" },
    "VOD.L": { p: 125, prev: 124, d: "2026-11-27", moeda: "GBp", f: "CNBC" },
    "MC-FR": { p: 400, prev: 400, d: "2026-11-27", moeda: "EUR", f: "CNBC" }
  },
  b3: { BOVA11: { p: 121, prev: 120, moeda: "BRL", f: "B3" } },
  cg: { bitcoin: { p: 330000, prev: 300000, f: "CoinGecko" } },
  fx: { USD: { p: 5.5, prev: 5.6, f: "AwesomeAPI" }, EUR: { p: 6, prev: 6, f: "AwesomeAPI" }, GBP: { p: 6, prev: 6, f: "AwesomeAPI" } },
  cdi: 0.05
};
var total = 89160;
var r = C.calcularVivo(pos, cot, total, { dadosAte: "2026-11-25", agora: new Date("2026-11-28T12:00:00-03:00") });
var it = {}; r.itens.forEach(function (x) { it[x.tk || x.n] = x; });
/* delta: PETR4 +200; XPML11 +10; BOVA11 (reserva B3) +10; AAPL34 trava; ITSA4 sem cotação; VOO 2×500×5,5=5500 → 0;
   VWCE 10×170×6=10200 → +200; VOD.L 1000×1,25×6=7500 → 0 (pence); MC.PA 2×400×6=4800 → 0; BTC 0,1×330000=33000 → +3000; Dólar 1000×5,5 → 0 */
eq("delta só dos cotados", r.delta, 3420);
eq("total = Gorila + delta", r.total, 92580);
eq("pence vira libra", it["VOD.L"].precoOrig, 1.25);
eq("moeda da cotação", it["VOD.L"].moedaCot, "GBP");
eq("reserva B3", it.BOVA11.vivo, 1210);
/* hoje: PETR4 100; XPML11 10; BOVA11 10; VOO 5500−2×495×5,6=−44; VWCE 10200−10×168×6=120; VOD.L 7500−1000×1,24×6=60; MC 0; BTC 3000; Dólar 5500−5600=−100 */
eq("hoje em R$ (com câmbio)", r.hoje, 3156);
truth("trava de 15% segura AAPL34", r.problemas.some(function (p) { return p.tk === "AAPL34" && /trava/.test(p.motivo); }));
truth("sem cotação fica no Gorila", it.ITSA4F.vivo === 50 && it.ITSA4F.status === "diario");
eq("status sábado ações", it.PETR4.status, "fechado");
eq("cripto é 24 h", it.BTC.status, "aovivo");
truth("sábado: mercados fechados (cripto não conta)", r.aberto === false);
var cdbR = r.itens.filter(function (x) { return /110% CDI/.test(x.n); })[0];
eq("renda fixa estimada", cdbR.status, "estimado");
eq("rendimento do dia do CDB", cdbR.diaEstimado, 5.5);
eq("caixa não rende", r.itens.filter(function (x) { return x.g === "caixa"; })[0].diaEstimado, 0);
var paises = {}; r.grupos.pais.forEach(function (g) { paises[g.nome] = g; });
truth("quebra por país", paises.Brasil && paises["Estados Unidos"] && paises.Alemanha && paises["Reino Unido"] && paises.França && paises.Global);
var moedas = r.grupos.moeda.map(function (g) { return g.nome; });
truth("quebra por moeda", ["BRL", "USD", "EUR", "GBP", "Cripto"].every(function (m) { return moedas.indexOf(m) >= 0; }));
var soma = r.grupos.classe.reduce(function (s, g) { return s + g.valor; }, 0);
eq("grupos somam o total ao vivo", soma, r.itens.reduce(function (s, x) { return s + x.vivo; }, 0));
eq("último pregão", r.ultimoPregao, "2026-11-27");
var t = C.textos(r, new Date("2026-11-28T11:57:00-03:00").getTime(), new Date("2026-11-28T12:00:00-03:00").getTime());
eq("rótulo fechado", t.rotulo, "Último pregão (sex, 27/11)");
truth("rodapé fechado com 'há X min'", /^Mercados fechados · fechamento de sex, 27\/11 · atualizado há 3 min \(11:57\)$/.test(t.rodape));

var rAb = C.calcularVivo({ itens: [por.PETR4] }, { q: { "PETR4-BR": { p: 39, prev: 41, d: "2026-11-25", moeda: "BRL", f: "CNBC" } } }, 4000, { agora: new Date("2026-11-25T14:00:00-03:00") });
truth("pregão aberto", rAb.aberto && rAb.itens[0].status === "aovivo");
var t2 = C.textos(rAb, new Date("2026-11-25T13:58:00-03:00").getTime(), new Date("2026-11-25T14:00:00-03:00").getTime());
eq("rótulo aberto", t2.rotulo, "Hoje");
eq("valor negativo", t2.valor, "−R$ 200,00 (−4,88%)");
truth("rodapé aberto", /^Cotações com atraso de até 15 min · atualizado há 2 min \(13:58\)$/.test(t2.rodape));
var rFer = C.calcularVivo({ itens: [por.PETR4] }, { q: { "PETR4-BR": { p: 42, prev: 41, d: "2026-11-19", moeda: "BRL", f: "CNBC" } } }, 4000, { agora: new Date("2026-11-20T14:00:00-03:00") });
truth("feriado: cotação de ontem em horário de pregão = fechado", rFer.aberto === false);
var rVelha = C.calcularVivo({ itens: [por.PETR4] }, { q: { "PETR4-BR": { p: 42, prev: 41, d: "2026-11-24", moeda: "BRL", f: "CNBC" } } }, 4000, { dadosAte: "2026-11-25" });
truth("cotação mais antiga que a carteira não mexe no total", rVelha.total === 4000 && rVelha.cotados === 0);
var rNada = C.calcularVivo(pos, {}, total, {});
eq("sem cotação nenhuma: total = Gorila", rNada.total, total);
truth("sem cotação: sem textos", C.textos(rNada) === null);
var rSemFx = C.calcularVivo({ itens: [por.VOO] }, { q: cot.q }, 5500, {});
truth("sem câmbio, exterior fica no Gorila", rSemFx.total === 5500 && /câmbio/.test(rSemFx.problemas[0].motivo));

/* busca com fetch falso: CNBC cai, B3 cobre a bolsa, AwesomeAPI o câmbio, CoinGecko a cripto; cache evita nova chamada */
var chamadas = [];
function fakeFetch(url) {
  chamadas.push(url);
  var body;
  if (/cnbc/.test(url)) return Promise.resolve({ ok: false, status: 503, json: function () { return Promise.resolve({}); } });
  if (/b3\.com\.br.*PETR4/.test(url)) body = { Trad: [{ scty: { symb: "PETR4", SctyQtn: { curPrc: 42, prcFlcn: 1 } } }] };
  else if (/b3\.com\.br/.test(url)) body = { BizSts: { cd: "NOK" } };
  else if (/awesomeapi/.test(url)) body = { USDBRL: { code: "USD", codein: "BRL", bid: "5.5", varBid: "0" }, EURBRL: { code: "EUR", codein: "BRL", bid: "6", varBid: "0" }, GBPBRL: { code: "GBP", codein: "BRL", bid: "7", varBid: "0" } };
  else if (/coingecko/.test(url)) body = { bitcoin: { brl: 330000, brl_24h_change: 1 } };
  else if (/bcb/.test(url)) body = [{ data: "26/11/2026", valor: "0.05" }];
  return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(body); } });
}
var agoraT = new Date("2026-11-28T12:00:00-03:00").getTime();
var cache = { q: {}, b3: {}, cg: {}, fx: {}, ts: {} };
C.buscar(pos, { fetch: fakeFetch, cache: cache, agora: agoraT }).then(function (c) {
  eq("B3 cobre PETR4 quando a CNBC cai", c.b3.PETR4 && c.b3.PETR4.f, "B3");
  eq("dólar pela AwesomeAPI", c.fx.USD && c.fx.USD.p, 5.5);
  eq("euro pela AwesomeAPI", c.fx.EUR && c.fx.EUR.p, 6);
  eq("cripto pela CoinGecko", c.cg.bitcoin && c.cg.bitcoin.p, 330000);
  eq("CDI", c.cdi, 0.05);
  truth("nenhuma URL com chave ou token", chamadas.every(function (u) { return !/key=|token=|apikey/i.test(u); }));
  /* com tudo em cache e válido, nenhuma chamada nova */
  pos.itens.forEach(function (i) { if (i.f === "cnbc") c.ts["q:" + i.s] = agoraT; if (i.f === "cg") c.ts["cg:" + i.s] = agoraT; });
  var n = chamadas.length;
  return C.buscar(pos, { fetch: fakeFetch, cache: c, agora: agoraT + 60000 }).then(function () {
    eq("cache válido: nenhuma chamada nova", chamadas.length - n, 0);
    if (chamadas.length - n) console.error(chamadas.slice(n));
  });
}).then(function () {
  if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); }
  console.log("Todos os testes de cotações passaram.");
});
