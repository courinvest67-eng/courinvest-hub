/* v583: benchmark da carteira adaptado ao formato da carteira. Só dados inventados (séries sintéticas). */
var fs = require("fs");
var B = require("./benchmarks-core.js");
var PC = require("./portal-core.js");
var falhas = 0;
function eq(nome, a, b) {
  var ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { falhas++; console.error("FALHOU " + nome + ":", JSON.stringify(a), "!=", JSON.stringify(b)); }
  else console.log("ok " + nome);
}
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function aprox(nome, a, b) { truth(nome + " (" + a + " ≈ " + b + ")", a != null && Math.abs((+a) - (+b)) < 0.011); }

/* ---------- mapeamento de ativos ---------- */
eq("CDB → CDI", B.indiceDoAtivo({ tp: "cdb", tk: "CDB X" }), "cdi");
eq("caixa → CDI", B.indiceDoAtivo({ tp: "caixa" }), "cdi");
eq("ação → Ibovespa", B.indiceDoAtivo({ tp: "acao", tk: "PETR4" }), "ibov");
eq("FII → IFIX", B.indiceDoAtivo({ tp: "fii", tk: "HGLG11" }), "ifix");
eq("VOO → S&P 500", B.indiceDoAtivo({ tp: "etf_int", tk: "VOO" }), "sp500");
eq("IVV → S&P 500", B.indiceDoAtivo({ tp: "etf_int", tk: "IVV" }), "sp500");
eq("VT (amplo) → S&P 500 (padrão)", B.indiceDoAtivo({ tp: "etf_int", tk: "VT" }), "sp500");
eq("QQQ → Nasdaq", B.indiceDoAtivo({ tp: "etf_int", tk: "QQQ" }), "nasdaq");
eq("QQQM → Nasdaq", B.indiceDoAtivo({ tp: "etf_int", tk: "qqqm" }), "nasdaq");
eq("AAPL → Nasdaq", B.indiceDoAtivo({ tp: "stock_us", tk: "AAPL" }), "nasdaq");
eq("BDR de tecnologia (MSFT34) → Nasdaq", B.indiceDoAtivo({ tp: "bdr", tk: "MSFT34" }), "nasdaq");
eq("BDR comum (JPMC34) → S&P 500", B.indiceDoAtivo({ tp: "bdr", tk: "JPMC34" }), "sp500");
eq("IVVB11 (ETF B3 de S&P) → S&P 500", B.indiceDoAtivo({ tp: "etf_br", tk: "IVVB11" }), "sp500");
eq("NASD11 → Nasdaq", B.indiceDoAtivo({ tp: "etf_br", tk: "NASD11" }), "nasdaq");
eq("BOVA11 → Ibovespa", B.indiceDoAtivo({ tp: "etf_br", tk: "BOVA11" }), "ibov");
eq("XFIX11 → IFIX", B.indiceDoAtivo({ tp: "etf_br", tk: "XFIX11" }), "ifix");
eq("cripto fica fora", B.indiceDoAtivo({ tp: "cripto", tk: "BTC" }), null);
eq("sem tipo, classe imobiliária → IFIX", B.indiceDoAtivo({ tk: "ABCD11", _gClasse: "Fundos Imobiliários" }), "ifix");
eq("sem tipo, classe exterior → S&P 500", B.indiceDoAtivo({ tk: "XYZ", _gClasse: "Exterior" }), "sp500");

/* ---------- pesos por classe ---------- */
var conservadora = [
  { tk: "CDB A", tp: "cdb", posR: 70000 }, { tk: "LCI B", tp: "lci", posR: 10000 }, { tk: "CAIXA", tp: "caixa", posR: 5000 },
  { tk: "PETR4", tp: "acao", posR: 10000 }, { tk: "VOO", tp: "etf_int", posR: 5000 },
  { tk: "BTC", tp: "cripto", posR: 20000 } /* fora do cálculo */
];
var pc = B.pesosDaCarteira(conservadora);
aprox("CDI = (70+10+5)/100", pc.pesos.cdi * 100, 85);
aprox("Ibovespa 10%", pc.pesos.ibov * 100, 10);
aprox("S&P 500 5%", pc.pesos.sp500 * 100, 5);
truth("cripto fora e pesos somam 1", Math.abs(Object.keys(pc.pesos).reduce(function (s, k) { return s + pc.pesos[k]; }, 0) - 1) < 1e-9 && pc.foraDoCalculo === 20000);
truth("sem IFIX/Nasdaq quando o cliente não tem", pc.pesos.ifix == null && pc.pesos.nasdaq == null);
eq("composição em % fecha 100", B.composicaoPct(pc.pesos).reduce(function (s, x) { return Math.round((s + x.pct) * 10) / 10; }, 0), 100);
eq("carteira vazia → null", B.pesosDaCarteira([]), null);

/* ---------- índice principal ---------- */
eq("majoritariamente renda fixa → CDI", B.indicePrincipal(pc.pesos).id, "cdi");
truth("frase do CDI para o cliente", /majoritariamente de renda fixa/.test(B.indicePrincipal(pc.pesos).texto));
eq("RV Brasil maior, mais ações → Ibovespa", B.indicePrincipal({ cdi: 0.4, ibov: 0.35, ifix: 0.25 }).id, "ibov");
eq("RV Brasil maior, mais FIIs → IFIX", B.indicePrincipal({ cdi: 0.3, ibov: 0.2, ifix: 0.5 }).id, "ifix");
eq("RV somada (ações+FIIs) vence renda fixa mesmo com cada uma menor", B.indicePrincipal({ cdi: 0.4, ibov: 0.3, ifix: 0.3 }).id, "ibov");
eq("exterior maior, mais Nasdaq → Nasdaq-100", B.indicePrincipal({ cdi: 0.1, ibov: 0.2, sp500: 0.2, nasdaq: 0.5 }).id, "nasdaq");
eq("exterior maior, empate → S&P 500", B.indicePrincipal({ cdi: 0.2, sp500: 0.4, nasdaq: 0.4 }).id, "sp500");
eq("empate renda fixa × Brasil → CDI", B.indicePrincipal({ cdi: 0.5, ibov: 0.5 }).id, "cdi");

/* ---------- séries e períodos ---------- */
function serieDiaria(ini, fim, v0, passo) {
  var d = new Date(ini + "T12:00:00Z"), out = [], v = v0;
  while (d.toISOString().slice(0, 10) <= fim) {
    var w = d.getUTCDay();
    if (w !== 0 && w !== 6) { out.push([d.toISOString().slice(0, 10), Math.round(v * 1e6) / 1e6]); v = v * (1 + passo); }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return { d: out };
}
var series = {
  cdi: serieDiaria("2025-01-01", "2026-11-30", 1, 0.0005),
  ibov: serieDiaria("2025-01-01", "2026-11-30", 100000, 0.001),
  ifix: serieDiaria("2025-01-01", "2026-11-30", 3000, -0.0002),
  sp500: serieDiaria("2025-01-01", "2026-11-30", 6000, 0.0008),
  nasdaq: serieDiaria("2025-01-01", "2026-11-30", 20000, 0.0012),
  usdbrl: serieDiaria("2025-01-01", "2026-11-30", 5, 0.0001)
};
eq("início do mês = último dia do mês anterior", B.inicioDoPeriodo("mes", "2026-11-28"), "2026-10-31");
eq("início do ano = 31/12 do ano anterior", B.inicioDoPeriodo("ano", "2026-11-28"), "2025-12-31");
eq("início de 12 meses", B.inicioDoPeriodo("12m", "2026-11-28"), "2025-11-28");
eq("12 meses a partir de 29/02 cai no fim do mês", B.inicioDoPeriodo("12m", "2028-02-29"), "2027-02-28");
eq("ponto em fim de semana usa o dia útil anterior", B.pontoEm(series.ibov, "2026-11-29").data, "2026-11-27");
var ibovMes = B.retornoIndice(series, "ibov", "mes", "2026-11-28");
var esperadoIbovMes = (B.pontoEm(series.ibov, "2026-11-28").v / B.pontoEm(series.ibov, "2026-10-31").v - 1) * 100;
aprox("Ibovespa do mês pela série", ibovMes, esperadoIbovMes);
var spUsd = B.variacao(series.sp500, "2025-12-31", "2026-11-28"), fx = B.variacao(series.usdbrl, "2025-12-31", "2026-11-28");
aprox("S&P 500 em reais = (1+US$)×(1+dólar)−1", B.retornoIndice(series, "sp500", "ano", "2026-11-28"), ((1 + spUsd) * (1 + fx) - 1) * 100);
eq("série que termina antes do fim → em branco", B.retornoIndice(series, "ibov", "mes", "2026-12-20"), null);
eq("série que começa depois do início → em branco", B.retornoIndice({ ibov: serieDiaria("2026-06-01", "2026-11-30", 1, 0.001) }, "ibov", "12m", "2026-11-28"), null);
eq("S&P sem dólar → em branco", B.retornoIndice({ sp500: series.sp500 }, "sp500", "mes", "2026-11-28"), null);
eq("sem séries → em branco", B.retornoIndice(null, "ifix", "mes", "2026-11-28"), null);

/* ---------- benchmark ponderado ---------- */
aprox("média ponderada", B.benchmarkComposto({ cdi: 0.5, ibov: 0.3, sp500: 0.2 }, { cdi: 1, ibov: 3, sp500: -2 }), 0.5 + 0.9 - 0.4);
eq("faltou um índice com peso → benchmark em branco", B.benchmarkComposto({ cdi: 0.5, ifix: 0.5 }, { cdi: 1 }), null);

var rentGorila = PC.rentabilidadeParaPortal({ periods: [
  { p: "Último Mês", rent: 0.0115, cdi: 0.0089, ipca: 0.0033, ibov: 0.012 },
  { p: "Ano", rent: 0.102, cdi: 0.098, ipca: 0.041 },
  { p: "12m", rent: 0.118, cdi: 0.107, ipca: 0.046, ibov: 0.17 }
] });
var ativosMix = [
  { tk: "CDB", tp: "cdb", posR: 50000 }, { tk: "ITUB4", tp: "acao", posR: 20000 }, { tk: "KNRI11", tp: "fii", posR: 10000 },
  { tk: "VOO", tp: "etf_int", posR: 10000 }, { tk: "QQQ", tp: "etf_int", posR: 10000 }
];
var rb = B.enriquecer(rentGorila, ativosMix, series, "2026-11-28");
var mes = rb.rentabilidade.periodos[0];
aprox("CDI do relatório da carteira tem prioridade", mes.cdi, 0.89);
aprox("Ibovespa do relatório da carteira tem prioridade", mes.ibov, 1.2);
truth("IFIX, S&P 500 e Nasdaq preenchidos pela série", mes.ifix != null && mes.sp500 != null && mes.nasdaq != null);
aprox("benchmark do mês = Σ peso × índice", mes.bench, 0.5 * mes.cdi + 0.2 * mes.ibov + 0.1 * mes.ifix + 0.1 * mes.sp500 + 0.1 * mes.nasdaq);
aprox("diferença = carteira − benchmark", mes.difBench, mes.carteira - mes.bench);
truth("ano sem Ibovespa no relatório: completado pela série", rb.rentabilidade.periodos[1].ibov != null);
eq("composição do benchmark", rb.benchmark.composicao.map(function (x) { return x.id + ":" + x.pct; }), ["cdi:50", "ibov:20", "ifix:10", "sp500:10", "nasdaq:10"]);
eq("principal = CDI (50% renda fixa × 30% RV Brasil × 20% exterior)", rb.benchmark.principal.id, "cdi");

var rbSem = B.enriquecer(rentGorila, ativosMix, null, "2026-11-28");
truth("sem séries: sem benchmark e sem IFIX/S&P/Nasdaq inventados", rbSem.rentabilidade.periodos.every(function (p) { return p.bench == null && p.ifix == null && p.sp500 == null && p.nasdaq == null; }));
truth("sem séries: CDI/IPCA/Ibovespa do relatório continuam", rbSem.rentabilidade.periodos[0].cdi === 0.89 && rbSem.rentabilidade.periodos[0].ipca === 0.33);
truth("sem séries: índice principal continua (depende só da carteira)", rbSem.benchmark.principal.id === "cdi");

var exterior = [
  { tk: "QQQM", tp: "etf_int", posR: 150000 }, { tk: "VOO", tp: "etf_int", posR: 75000 }, { tk: "AAPL", tp: "stock_us", posR: 50000 },
  { tk: "ITUB4", tp: "acao", posR: 60000 }, { tk: "KNRI11", tp: "fii", posR: 45000 }, { tk: "TESOURO", tp: "tesouro", posR: 40000 }
];
var rbExt = B.enriquecer(rentGorila, exterior, series, "2026-11-28");
eq("carteira majoritariamente exterior em tecnologia → Nasdaq-100", rbExt.benchmark.principal.id, "nasdaq");
truth("frase do exterior fala em reais", /em reais/.test(rbExt.benchmark.principal.texto));

/* ---------- documento do portal ---------- */
var doc = PC.projetarPortal({ nome: "Cliente Exemplo" }, { rentabilidade: rb.rentabilidade, benchmark: Object.assign({}, rb.benchmark, { pesosInternos: { x: 1 }, regra: "interna" }) });
eq("portal leva só composição, índices e principal", Object.keys(doc.benchmark).sort(), ["composicao", "indices", "principal"]);
eq("rótulos fixos no portal", doc.benchmark.composicao.map(function (x) { return x.rotulo; }), ["CDI", "Ibovespa", "IFIX", "S&P 500", "Nasdaq-100"]);
truth("portal sem palavra interna", !PC.contemPalavraInterna(doc.benchmark) && !PC.contemPalavraInterna(doc.rentabilidade));
var docLixo = PC.projetarPortal({ nome: "X" }, { rentabilidade: { periodos: [{ chave: "mes", carteira: 1, cdi: 0.9, taxa: 0.5, fee: 1 }, { chave: "24m", carteira: 2 }] } });
eq("rentabilidade do portal só com campos conhecidos", Object.keys(docLixo.rentabilidade.periodos[0]).sort(), ["carteira", "cdi", "chave", "rotulo"]);
truth("período desconhecido cai fora", docLixo.rentabilidade.periodos.length === 1);
eq("benchmark com id desconhecido some", PC.benchmarkParaPortal({ composicao: [{ id: "taxa", pct: 100 }] }), null);

/* ---------- Hub ---------- */
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
truth("index carrega benchmarks-core.js?v=583", /<script src="benchmarks-core\.js\?v=583"><\/script>/.test(html));
truth("painel mostra 'Benchmark da sua carteira' e 'Índice principal'", /Benchmark da sua carteira/.test(html) && /Índice principal/.test(html));
truth("relatório em PDF usa cvBenchPdf", /cvBenchPdf\(c,enr,tipo/.test(html));
truth("ficha (vs Benchmarks) usa o mesmo benchmark", /cv-ficha-benchmark/.test(html));
truth("séries: ramo de dados + arquivo do site", /dados-benchmarks\/benchmarks\.json/.test(html) && /"benchmarks\.json\?v=583"/.test(html));
var bj = JSON.parse(fs.readFileSync(__dirname + "/benchmarks.json", "utf8"));
truth("benchmarks.json tem as 6 séries", ["ibov", "ifix", "sp500", "nasdaq", "usdbrl", "cdi"].every(function (k) { return bj.series[k] && bj.series[k].d.length > 200; }));
truth("benchmarks.json só tem dados de mercado", !/cpf|email|cliente|@/i.test(JSON.stringify(bj).replace(/"fonte":"[^"]*"/g, "")));
truth("datas em ordem crescente", Object.keys(bj.series).every(function (k) { var d = bj.series[k].d; for (var i = 1; i < d.length; i++) if (d[i][0] <= d[i - 1][0]) return false; return true; }));
var wf = __dirname + "/.github/workflows/benchmarks.yml";
if (fs.existsSync(wf)) truth("workflow publica no ramo de dados (não no main)", /dados-benchmarks/.test(fs.readFileSync(wf, "utf8")) && !/push[^\n]*\bmain\b/.test(fs.readFileSync(wf, "utf8")));
truth("script de atualização existe e não tem dado de cliente", /B3[\s\S]*Yahoo[\s\S]*Banco Central/.test(fs.readFileSync(__dirname + "/scripts/atualizar-benchmarks.js", "utf8")));

if (falhas) { console.error("\n" + falhas + " falha(s)"); process.exit(1); }
console.log("\nTodos os testes do benchmark da carteira passaram");
