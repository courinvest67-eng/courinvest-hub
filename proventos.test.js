/* v572: importação do histórico de proventos do Gorila (parser + médias Brasil/exterior). Só dados inventados.
   Lê do index.html o bloco "v572 PROVENTOS PARSER" e os helpers de proventos (proventoEmBRL … kpisProventos). */
var fs = require("fs");
var vm = require("vm");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
function trecho(ini, fim) {
  var i = html.indexOf(ini), f = html.indexOf(fim, i);
  if (i < 0 || f < 0) throw new Error("trecho não encontrado: " + ini);
  return html.slice(i, f);
}
var parser = trecho("/* ===== v572 PROVENTOS PARSER START", "/* ===== v572 PROVENTOS PARSER END");
var helpers = trecho("const proventoEmBRL=function", "/* ===== v572 PROVENTOS GORILA AUTO START");
var auto = trecho("/* ===== v572 PROVENTOS GORILA AUTO START", "/* === FEE BASE");
var ctx = { console: console };
vm.createContext(ctx);
vm.runInContext(parser + "\n" + helpers + "\n" + auto + "\nthis.R={parse:cvParseProventosGorila,ext:proventoEhExterior,kpis:kpisProventos,porMes:proventosPorMes,arq:cvProventosDoArquivoGorila,mesclar:cvMesclarProventosGorila,idg:cvIdProventoGorila,nomeArq:cvNomeDoArquivoProventos,ehArq:cvEhArquivoProventos};", ctx);
var R = ctx.R, falhas = 0;
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function eq(nome, a, b) { var ok = JSON.stringify(a) === JSON.stringify(b); truth(nome + (ok ? "" : " (" + JSON.stringify(a) + " != " + JSON.stringify(b) + ")"), ok); }

var txt = [
  "Data", "Evento", "Ativo", "Valor recebido", "Valor unitário", "Quantidade", "Data de pgto.", "Custodiante",
  "03/11/2026", "Rendimentos", "ABCD11", "R$ 21,00", "R$ 1,0000", "21", "09/11/2026", "CORRETORA X",
  "12/11/2026", "Dividendos", "O", "R$ 5,45", "US$ 0,26750000", "3,59295437", "16/11/2026", "BROKER US",
  "12/11/2026", "Dividendos", "BRK.B", "R$ 1.234,56", "US$ 1,5", "100", "20/11/2026", "BROKER US",
  "01/12/2026", "Rendimentos", "ABCD11", "R$ 24,20", "R$ 1,10", "22", "14/12/2026", "CORRETORA X",
  "01/08/2026", "Amortizações", "NTN-BP20260815", "R$ 8.679,22", "R$ 4.300,00", "2", "17/08/2026", "CORRETORA X",
  "01/12/2025", "Restituição", "EFGH11", "R$ 77,51", "R$ 0,50", "155", "09/12/2025", "CORRETORA X",
  "01/07/2026", "Amortização", "WXYZ11", "R$ 10,00", "R$ 0,10", "100", "10/07/2026", "CORRETORA X"
].join("\n");
var r = R.parse(txt, "2026-12-01");
var ok = r.filter(function (x) { return !x.erro; }), er = r.filter(function (x) { return x.erro; });
eq("7 eventos lidos (cabeçalho ignorado)", r.length, 7);
eq("5 válidos", ok.length, 5);
truth("pagamento futuro fica de fora", er.some(function (x) { return /ainda não aconteceu/.test(x.erro) && /14\/12\/2026/.test(x.erro); }));
truth("amortização de renda fixa fica de fora", er.some(function (x) { return /renda fixa/.test(x.erro) && /NTN-BP/.test(x.linhaOrig); }));
truth("amortização de FII entra como restituição", ok.some(function (x) { return x.ticker === "WXYZ11" && x.tipo === "restituicao"; }));
var o = ok.filter(function (x) { return x.ticker === "O"; })[0];
truth("ticker de 1 letra (O) aceito", !!o);
eq("valor unitário com 8 casas", o && o.valorOriginal, 0.2675);
eq("quantidade", o && o.quantidade, 3.59295437);
eq("câmbio calculado", o && o.cambio, Math.round(5.45 / (0.2675 * 3.59295437) * 10000) / 10000);
var b = ok.filter(function (x) { return x.ticker === "BRK.B"; })[0];
eq("ticker com ponto e valor com milhar", b && [b.valor, b.valorOriginal, b.quantidade], [1234.56, 1.5, 100]);
var f = ok.filter(function (x) { return x.ticker === "ABCD11"; })[0];
eq("FII: datas, tipo, BRL sem câmbio", [f.dataEvento, f.dataPagamento, f.tipo, f.moeda, f.valorOriginal === undefined, f.custodiante], ["2026-11-03", "2026-11-09", "rendimento", "BRL", true, "CORRETORA X"]);
eq("restituição", ok.filter(function (x) { return x.ticker === "EFGH11"; })[0].tipo, "restituicao");
eq("sem data de hoje: futuro não é filtrado", R.parse(txt, "").filter(function (x) { return !x.erro; }).length, 6);
/* formato tabular */
var t = R.parse("HGLG11 30/04/2026 Rendimento R$ 234,12\nXPTO 31/12/2030 Dividendo R$ 1,00\nsem nada aqui", "2026-12-01");
eq("tabular: 1 válido, futuro e sem data recusados", [t.filter(function (x) { return !x.erro; }).length, t[0].valor, t[1].erro.indexOf("ainda não aconteceu") >= 0, !!t[2].erro], [1, 234.12, true, true]);
eq("vazio", R.parse("", "2026-12-01"), []);
/* exterior x Brasil nos KPIs (datas relativas a hoje) */
function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
var h = new Date(), m1 = new Date(h.getFullYear(), h.getMonth() - 1, 10), m2 = new Date(h.getFullYear(), h.getMonth() - 2, 10), velho = new Date(h.getFullYear() - 2, h.getMonth(), 10);
var c = { proventos: [
  { ativo: "ABCD11", tipo: "rendimento", dataPagamento: iso(m1), valor: 100, moeda: "BRL" },
  { ativo: "ABCD11", tipo: "rendimento", dataPagamento: iso(m2), valor: 50, moeda: "BRL" },
  { ativo: "O", tipo: "dividendo", dataPagamento: iso(m1), valor: 60, moeda: "BRL", valorOriginal: 2, quantidade: 5, cambio: 6 },
  { ativo: "XYZ", tipo: "dividendo", dataPagamento: iso(m1), valor: 10, moeda: "USD", cambio: 5 },
  { ativo: "ABCD11", tipo: "rendimento", dataPagamento: iso(velho), valor: 999, moeda: "BRL" }
] };
var k = R.kpis(c);
eq("total 12m (velho fora)", Math.round(k.total12m * 100) / 100, 260);
eq("Brasil: total, meses, média", [k.totalBR12m, k.mesesBR, k.mediaBR], [150, 2, 75]);
eq("Exterior: total, meses, média R$, média US$", [k.totalEXT12m, k.mesesEXT, k.mediaEXT, k.mediaEXTUSD], [110, 1, 110, 20]);
truth("exterior: valorOriginal×quantidade ou moeda USD", R.ext(c.proventos[2]) && R.ext(c.proventos[3]) && !R.ext(c.proventos[0]));
eq("sem proventos: médias zeradas", [R.kpis({}).mediaBR, R.kpis({}).mediaEXT], [0, 0]);
/* index.html usa o parser no modal e tem o botão de arquivo */
truth("modal usa cvParseProventosGorila", /var preview=cvParseProventosGorila\(provBulkText,hojeProvISO\)/.test(html));
truth("botão Carregar arquivo", html.indexOf('id="prov-bulk-file"') >= 0);
truth("cards Brasil/Exterior na ficha", html.indexOf("MÉDIA MENSAL · BRASIL") >= 0 && html.indexOf("MÉDIA MENSAL · EXTERIOR") >= 0);

/* ===== v572: arquivo do robô (JSON) + mescla idempotente ===== */
var J = JSON.stringify({ formato: "courinvest-proventos-v1", portfolio: "Fulano Teste", ate: "2026-12-01", eventos: [
  { eventType: "CASH_INCOME", symbol: "ABCD11", type: "FII", fixingDate: "2026-11-03", paymentDate: "2026-11-16", receivedValue: 13.2, unitValue: 1.1, quantity: 12, paymentCurrency: "BRL", broker: "CORRETORA X" },
  { eventType: "CASH_DIVIDEND", symbol: "O", type: "OFFSHORE_REIT", fixingDate: "2026-11-01", paymentDate: "2026-11-14", receivedValue: 20.123456, unitValue: 0.2675, quantity: 14.5, paymentCurrency: "USD", broker: "BROKER US" },
  { eventType: "CASH_DIVIDEND", symbol: "XYZ", type: "OFFSHORE_STOCK", fixingDate: "2026-11-24", paymentDate: "2026-12-08", receivedValue: 36.37, unitValue: 1.34, quantity: 4.6, paymentCurrency: "USD", broker: "BROKER US" },
  { eventType: "CASH_AMORTIZATION", symbol: "LTN20260101", type: "TREASURY_LOCAL_LTN", fixingDate: "2026-01-01", paymentDate: "2026-01-02", receivedValue: 4820, unitValue: 1000, quantity: 4.82, paymentCurrency: "BRL", broker: "CORRETORA X" },
  { eventType: "CASH_AMORTIZATION", symbol: "WXYZ11", type: "FII", fixingDate: "2026-07-01", paymentDate: "2026-07-10", receivedValue: 10, unitValue: 0.1, quantity: 100, paymentCurrency: "BRL", broker: "CORRETORA X" },
  { eventType: "CASH_RETURN_OF_CAPITAL", symbol: "EFGH11", type: "FII", fixingDate: "2025-12-01", paymentDate: "2025-12-09", receivedValue: 77.51, unitValue: 0.5, quantity: 155, paymentCurrency: "BRL", broker: "CORRETORA X" }
] });
var A = R.arq(J, "2026-12-01");
eq("JSON: portfólio", A.portfolio, "Fulano Teste");
eq("JSON: 4 entram, futuro e LTN ficam de fora", [A.eventos.length, A.ignorados.map(function (x) { return x.motivo; })], [4, ["pagamento futuro", "amortização de renda fixa"]]);
var Ao = A.eventos.filter(function (x) { return x.ticker === "O"; })[0];
eq("JSON: exterior com unitário, qtd e câmbio; valor em centavos", [Ao.valor, Ao.valorOriginal, Ao.quantidade, Ao.cambio], [20.12, 0.2675, 14.5, Math.round(20.12 / (0.2675 * 14.5) * 10000) / 10000]);
eq("JSON: amortização de FII = restituição", A.eventos.filter(function (x) { return x.ticker === "WXYZ11"; })[0].tipo, "restituicao");
eq("arquivo inválido", !!R.arq('{"x":1}', "2026-12-01").erro, true);
eq("txt também é aceito", R.arq(txt, "2026-12-01").eventos.length, 5);
eq("nome do portfólio pelo nome do arquivo", R.nomeArq("proventos_Fulano-de-Tal_01-11-2026_30-11-2026.json"), "Fulano de Tal");
truth("reconhece arquivo de proventos", R.ehArq({ name: "proventos_X_01-11-2026_30-11-2026.json" }) && R.ehArq({ name: "a/b/proventos_X.txt" }) && !R.ehArq({ name: "relatorio_X_01-11-2026_30-11-2026.xlsx" }));
var manuais = [
  { id: "m1", ativo: "ABCD11", tipo: "rendimento", dataPagamento: "2026-11-16", valor: 13.2, moeda: "BRL" },          /* mesmo do arquivo → sai */
  { id: "m2", ativo: "O", tipo: "dividendo", dataPagamento: "2026-11-15", valor: 3.8, moeda: "USD", cambio: 5.3 },   /* R$ 20,14 ≈ 20,12, 1 dia → sai */
  { id: "m3", ativo: "ZZZZ11", tipo: "rendimento", dataPagamento: "2026-10-10", valor: 50, moeda: "BRL" },          /* não está no arquivo → fica */
  { id: "m4", ativo: "ABCD11", tipo: "rendimento", dataPagamento: "2020-01-10", valor: 13.2, moeda: "BRL" }         /* antigo → fica */
];
var M1 = R.mesclar(manuais, A.eventos);
eq("1ª importação: 4 do arquivo + 2 manuais mantidos, 2 manuais repetidos removidos", [M1.lista.length, M1.gorila, M1.manuaisMantidos, M1.manuaisDuplicados], [6, 4, 2, 2]);
truth("origem gorila marcada", M1.lista.filter(function (p) { return p.origem === "gorila"; }).length === 4);
truth("manuais preservados por id", M1.lista.some(function (p) { return p.id === "m3"; }) && M1.lista.some(function (p) { return p.id === "m4"; }));
var M2 = R.mesclar(M1.lista, A.eventos);
eq("reimportar o mesmo arquivo não muda nada (idempotente)", JSON.stringify(M2.lista), JSON.stringify(M1.lista));
eq("reimportar: substitui os 4 antigos de origem gorila", [M2.antigosGorila, M2.gorila, M2.manuaisDuplicados], [4, 4, 0]);
var A2 = R.arq(J, "2026-12-31");
var M3 = R.mesclar(M2.lista, A2.eventos);
eq("mês seguinte: entra o que foi pago, sem duplicar", [M3.gorila, M3.lista.length], [5, 7]);
truth("ids estáveis", R.idg({ ticker: "O", dataPagamento: "2026-11-14", tipo: "dividendo", valor: 20.12, custodiante: "BROKER US" }) === R.idg({ ticker: "O", dataPagamento: "2026-11-14", tipo: "dividendo", valor: 20.12, custodiante: "BROKER US" }));
eq("dois eventos idênticos no arquivo não colidem o id", (function () { var e = A.eventos[0]; var m = R.mesclar([], [e, e]); return [m.lista.length, m.lista[0].id !== m.lista[1].id]; })(), [2, true]);
/* index.html: reducer, ficha e lote */
truth("reducer PROV_GORILA usa a lista mais nova", /ac\.t==="PROV_GORILA"/.test(html) && /cvMesclarProventosGorila\(_pgAlvo\.proventos/.test(html));
truth("📥 Gorila da ficha aceita vários arquivos e separa os de proventos", /ref=\{corrFileRef\} type="file" multiple/.test(html) && /importarProventosGorilaFicha\(_pv/.test(html));
truth("import em lote aplica os proventos depois das posições", /importarProventosLote\(provFiles/.test(html));
/* relatório: janela no mês do relatório, pt-BR, recebido no mês, sem termos internos */
var rel = trecho("HISTÓRICO REAL DE PROVENTOS", "MOVIMENTAÇÕES DO PERÍODO");
truth("relatório: 12 meses terminam no mês do relatório", /provMesFim=_provMesKey\(_provRef\)/.test(rel) && /dataRef/.test(rel));
truth("relatório: recebido no mês", /Recebido em '\+provMesLbl/.test(rel));
truth("relatório: sem en-US nem toFixed em valores de dinheiro", !/en-US/.test(rel) && !/usdRateRel\.toFixed/.test(rel));
truth("relatório: sem termos internos no texto", !/Gorila|importad|extrato/i.test(rel.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").match(/'[^'\n]*'|"[^"\n]*"/g).join(" ")));
console.log(falhas ? falhas + " falha(s)" : "tudo ok");
process.exit(falhas ? 1 : 0);
