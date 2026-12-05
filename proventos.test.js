/* v572: importação do histórico de proventos do Gorila (parser + médias Brasil/exterior). Só dados inventados.
   Lê do index.html o bloco "v572 PROVENTOS PARSER" e os helpers de proventos (proventoEmBRL … kpisProventos). */
process.env.TZ = "America/Sao_Paulo"; /* v577: o horário de Brasília é o que pegava o bug do dia 1º */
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
var auto = trecho("/* ===== v572 PROVENTOS GORILA AUTO START", "/* ===== v573 YIELD RENDA PASSIVA START");
var yieldH = trecho("/* ===== v573 YIELD RENDA PASSIVA START", "/* === FEE BASE");
var ctx = { console: console };
vm.createContext(ctx);
vm.runInContext(parser + "\n" + helpers + "\n" + auto + "\n" + yieldH + "\nthis.R={parse:cvParseProventosGorila,ext:proventoEhExterior,kpis:kpisProventos,porMes:proventosPorMes,arq:cvProventosDoArquivoGorila,mesclar:cvMesclarProventosGorila,idg:cvIdProventoGorila,nomeArq:cvNomeDoArquivoProventos,ehArq:cvEhArquivoProventos,base:cvEhAtivoBaseRendaPassiva,rf:cvEhRendaFixaOuCaixa,custo:cvCustoAquisicaoBRL,yld:cvKpisRendaPassiva,fmt:cvFmtPct,rfProv:cvProventoDeRendaFixa,idxMes:cvIdxMesProvento,foraRP:cvProventoForaDaRendaPassiva,extTotal:cvEhAtivoExteriorTotal,vest:cvVestDoMes,nuvPlano:cvProvNuvPlano,nuvRestaurar:cvProvNuvRestaurar,nuvId:cvProvNuvId,nuvSig:cvProvNuvSig};", ctx);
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

/* ===== v573: DY/DoC só sobre renda variável ===== */
var at = [
  { tk: "ABCD11", tp: "fii", posR: 10000, qtd: 100, pm: 80, pa: 100, _gClasse: "Renda Variável", _gSubCl: "FIIs" },
  { tk: "IFRA11", tp: "fii", posR: 2000, qtd: 20, pm: 90, pa: 100, _gClasse: "Renda Variável", _gSubCl: "FIIs" },
  { tk: "AAPL", tp: "stock_us", posR: 8000, qtd: 10, pm: 100, pa: 800, ehUSD: true, _gClasse: "Investimento No Exterior", _gSubCl: "Renda Variável" },
  { tk: "SHY", tp: "etf_int", posR: 5000, qtd: 20, pm: 50, pa: 250, ehUSD: true, _gClasse: "Investimento No Exterior", _gSubCl: "Renda Variável" },
  { tk: "BOXX", tp: "etf_int", posR: 3000, qtd: 10, pm: 60, pa: 300, _gClasse: "Investimento No Exterior", _gSubCl: "Renda Variável" },
  { tk: "LFT 2027", tp: "tesouro", posR: 20000, qtd: 1, pm: 18000, pa: 20000, _gClasse: "Renda Fixa", _gSubCl: "Indexado a Juros" },
  { tk: "Dólar", tp: "caixa", posR: 600, qtd: 100, pm: 5.5, pa: 6, _gClasse: "Moedas", _gSubCl: "Moeda" }
];
truth("FII e FI-Infra (classe Renda Variável) entram na base", R.base(at[0]) && R.base(at[1]));
truth("ação no exterior entra na base", R.base(at[2]));
truth("SHY e BOXX (renda fixa / caixa no exterior) ficam de fora da base", !R.base(at[3]) && !R.base(at[4]) && R.rf(at[3]) && R.rf(at[4]));
truth("Tesouro e caixa ficam de fora", !R.base(at[5]) && !R.base(at[6]) && R.rf(at[5]) && R.rf(at[6]));
eq("v577: custo de ação do exterior = q × PM (em dólar no Gorila) × câmbio (10×100×5,5 = 5500)", R.custo(at[2], 5.5), 5500);
eq("v577: cliente do exterior (moeda nativa) não converte", R.custo(at[2], 5.5, true), 1000);
var perdedor = { tk: "SGML", tp: "stock_us", posR: 876.54, qtd: 37.56162026, pm: 32.57, pa: 23.34, _gClasse: "Investimento No Exterior" };
eq("v577: ativo no exterior que perdeu valor (PM maior que o preço em R$) também converte o PM de dólar", Math.round(R.custo(perdedor, 5.57)), Math.round(37.56162026 * 32.57 * 5.57));
var usdPm = { tk: "MSFT", tp: "stock_us", posR: 5500, qtd: 10, pm: 80, pa: 100, _gClasse: "Investimento No Exterior" };
eq("custo converte o PM em dólar pelo câmbio (10×80×5,5)", Math.round(R.custo(usdPm, 5.5)), 4400);
var hoje = new Date(2026, 11, 1); /* 1/12/2026 */
var cli = { proventos: [
  { ativo: "ABCD11", tipo: "rendimento", dataPagamento: "2026-06-10", valor: 120, moeda: "BRL" },
  { ativo: "IFRA11", tipo: "rendimento", dataPagamento: "2026-06-10", valor: 80, moeda: "BRL" },
  { ativo: "AAPL", tipo: "dividendo", dataPagamento: "2026-06-15", valor: 50, moeda: "BRL", valorOriginal: 1, quantidade: 10 },
  { ativo: "SHY", tipo: "rendimento", dataPagamento: "2026-06-15", valor: 40, moeda: "BRL", valorOriginal: 0.1, quantidade: 20 },
  { ativo: "LFT 2027", tipo: "rendimento", dataPagamento: "2026-06-15", valor: 200, moeda: "BRL" },
  { ativo: "ABCD11", tipo: "rendimento", dataPagamento: "2024-06-10", valor: 999, moeda: "BRL" }
] };
var y = R.yld(cli, at, { hoje: hoje, cambio: 5.5 });
eq("numerador consolidado: só RV (120+80+50), SHY e Tesouro fora, velho fora (SHY segue só no yield do exterior)", [Math.round(y.recebido), y.nProv, y.nProvRF, y.nProvEXTRF], [250, 3, 1, 1]);
eq("patrimônio da base: FII+FI-Infra+AAPL, sem SHY/BOXX/LFT/caixa", [y.pat, y.patBR, y.patEXT, y.nAtivos], [20000, 12000, 8000, 3]);
eq("custo da base (8000+1800+5500: PM do exterior em dólar × 5,5)", [y.custo, y.custoBR, y.custoEXT], [15300, 9800, 5500]);
/* v578 (regra do Igor): Brasil = proventos do Brasil ÷ patrimônio em renda variável no Brasil (sem renda fixa);
   Exterior = proventos do exterior ÷ patrimônio em dólar investido no exterior (tudo o que está lá: AAPL + SHY + BOXX = 16000);
   consolidado = renda variável (Brasil + exterior). */
eq("v578: base do exterior = todo o patrimônio em dólar (AAPL 8000 + SHY 5000 + BOXX 3000), sem Tesouro nem caixa", [y.patEXTTotal, y.nAtivosEXTTotal], [16000, 3]);
eq("v578: base do Brasil = só renda variável do Brasil (FII 10000 + FI-Infra 2000), sem o Tesouro de 20000", [y.patBR, y.nAtivosBR], [12000, 2]);
eq("v578: base do consolidado segue só renda variável (20000)", y.pat, 20000);
eq("v578: custo do exterior = tudo em dólar (5500 + 5500 + 3300)", y.custoEXTTotal, 14300);
eq("v578: recebido do exterior inclui o ETF de renda fixa em dólar (50 + 40)", [Math.round(y.recebidoEXTTotal), Math.round(y.recebidoEXT)], [90, 50]);
eq("DY geral / BR / EXT (EXT = 90 ÷ 16000)", [+y.dy.toFixed(4), +y.dyBR.toFixed(4), +y.dyEXT.toFixed(4)], [1.25, 1.6667, 0.5625]);
eq("DoC geral / BR / EXT (EXT = 90 ÷ 14300)", [+y.doc.toFixed(4), +y.docBR.toFixed(2), +y.docEXT.toFixed(2)], [+(250/15300*100).toFixed(4), +((200/9800)*100).toFixed(2), +((90/14300)*100).toFixed(2)]);
eq("v578: o yield do exterior só de renda variável continua disponível (50 ÷ 8000)", +y.dyEXTRV.toFixed(4), 0.625);
truth("v578: Tesouro e caixa não entram na base do exterior; bond e money market em dólar entram", !R.extTotal(at[5]) && !R.extTotal(at[6]) && R.extTotal({ tk: "BNDX", tp: "bond_intl", posR: 100 }) && R.extTotal({ tk: "SGOV", tp: "fundo_mm_intl", posR: 100 }));
truth("v578: renda fixa do Brasil sai da renda passiva; ETF de renda fixa em dólar fica", R.foraRP({ ativo: "CDB_PRE_17.5_1_2024_12_18_2026_05_25", moeda: "BRL" }, {}) === true && R.foraRP({ ativo: "TIP", moeda: "BRL", valorOriginal: 0.3, quantidade: 10 }, {}) === false);
var soRF = R.yld({ proventos: [{ ativo: "LFT 2027", tipo: "rendimento", dataPagamento: "2026-06-15", valor: 200, moeda: "BRL" }] }, [at[5]], { hoje: hoje });
eq("carteira só de renda fixa: DY e DoC zerados (não usa patrimônio total)", [soRF.dy, soRF.doc, soRF.pat, soRF.recebido], [0, 0, 0, 0]);
eq("formato pt-BR do percentual", R.fmt(12.641), "12,64%");
truth("ficha e relatório usam cvKpisRendaPassiva", html.indexOf("var yld=cvKpisRendaPassiva(c,enr") >= 0 && html.indexOf("var yldRel=cvKpisRendaPassiva(c,enr") >= 0);
truth("v579: relatório mostra a base usada em cada cartão de Dividend Yield (Brasil, Exterior, consolidado)", /Base do DY:/.test(html) && /patrimônio em renda variável no Brasil/.test(html) && /patrimônio investido no exterior/.test(html) && /renda variável \(Brasil \+ exterior\)/.test(html) && /Rendimento da carteira — Dividend Yield/.test(html));
truth("barra lateral deriva a versão de CV_VERSAO, não fica em v571", /\{"v"\+\(typeof CV_VERSAO==="string"&&CV_VERSAO\?CV_VERSAO:"\d{3}"\)\}/.test(html) && /var CV_VERSAO="\d{3}"/.test(html));
var relY = trecho("v573: DY/DoC só sobre renda variável", "MOVIMENTAÇÕES DO PERÍODO");
var relYVisivel = relY.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
truth("relatório: sem termos internos na seção de yield", !/Gorila|importad|extrato/i.test(relYVisivel));
truth("v579: na seção de proventos do relatório não aparece DoC, custo de aquisição nem preço médio", !/Dividend on Cost/.test(relYVisivel) && !/Base do DoC:/.test(relYVisivel) && !/custo de aquisição/i.test(relYVisivel) && !/DoC \(Dividend on Cost\)/.test(relYVisivel) && !/preço médio/.test(relYVisivel) && !/base de custo/.test(relYVisivel));
truth("v579: a ficha de proventos não mostra Investido RV nem DoC", !/\{l:"INVESTIDO RV"/.test(html) && !/\{l:"DoC \(12M\)"/.test(html) && !/sub:"custo de aquisição"/.test(html));
/* ===== v577: renda passiva do relatório (carteira auditada: CDB e ETFs de renda fixa somados, DoC do exterior ~5x, dia 1º no mês errado) ===== */
truth("v577: juro de CDB com ticker 'CDB_PRE_17.5_…' é renda fixa", R.rfProv({ ativo: "CDB_PRE_17.5_92894922000108_2024_12_18_2026_05_25" }, {}) === true);
truth("v577: LFT/LTN/NTN-B/LCI/LCA/CRI/CRA/debênture continuam renda fixa", ["LFT 2027", "NTNB PRINCIPAL", "LCA_BANCO", "CRI123", "DEB_XPTO", "LTN-2028"].every(function (t) { return R.rfProv({ ativo: t }, {}) === true; }));
truth("v577: FI-Infra DEBA11, ações e ETFs de ações NÃO são renda fixa", ["DEBA11", "CRFB3", "LCAM3", "KDIF11", "VOO", "COST", "O"].every(function (t) { return R.rfProv({ ativo: t }, {}) === false; }));
truth("v577: ETF de renda fixa (TIP, TFLO, GOVT) é renda fixa", ["TIP", "TFLO", "GOVT"].every(function (t) { return R.rfProv({ ativo: t }, {}) === true; }));
var arqRF = JSON.stringify({ formato: "courinvest-proventos-v1", portfolio: "Cliente Exemplo", eventos: [
  { eventType: "CASH_INCOME", symbol: "CDB_PRE_17.5_123_2024_12_18_2026_05_25", type: "CORPORATE_BONDS_CDB", assetClass: "FIXED INCOME", fixingDate: "2026-05-25", paymentDate: "2026-05-25", receivedValue: 7496.03, unitValue: 7496.03, quantity: 1, paymentCurrency: "BRL", broker: "RICO DTVM" },
  { eventType: "CASH_INCOME", symbol: "ABCD11", type: "FII", assetClass: "STOCKS", fixingDate: "2026-05-03", paymentDate: "2026-05-10", receivedValue: 21, unitValue: 1, quantity: 21, paymentCurrency: "BRL", broker: "CORRETORA X" }
] });
var rfImp = R.arq(arqRF, "2026-12-01");
eq("v577: importador não traz o juro do CDB como provento", [rfImp.eventos.length, rfImp.eventos[0].ticker, rfImp.ignorados.length, /renda fixa/.test(rfImp.ignorados[0].motivo)], [1, "ABCD11", 1, true]);
eq("v577: pagamento no dia 1º fica no mês certo (dez/2026 = índice 12 de uma janela que começa em dez/2025)", [R.idxMes("2026-12-01", 2025, 11), R.idxMes("2026-04-01", 2025, 11), R.idxMes("2026-11-30", 2025, 11), R.idxMes("2025-12-01", 2025, 11), R.idxMes("lixo", 2025, 11)], [12, 4, 11, 0, null]);
truth("v577: o bug existia — new Date('2026-04-01') cai em março no horário de Brasília", new Date("2026-04-01").getMonth() === 2);
truth("v577: relatório filtra renda fixa nos cartões, no gráfico e no Ganho Líquido", /_porTkProvRel/.test(html) && /!cvProventoForaDaRendaPassiva\(p,_porTkProvRel\)/.test(html) && /cvProventoForaDaRendaPassiva\(p,_porTkGraf\)/.test(html) && /cvProventoForaDaRendaPassiva\(p,_porTkGanho\)/.test(html));
truth("v577: gráfico mensal usa o helper do mês (sem new Date na data de pagamento)", /cvIdxMesProvento\(p\.dataPagamento,dtGraphIni\.getFullYear\(\),dtGraphIni\.getMonth\(\)\)/.test(html) && !/var pData=new Date\(p\.dataPagamento\)/.test(html));
truth("v577: Ganho Líquido só soma proventos até o mês do relatório", /_limGanho/.test(html));
truth("v577: DoC do relatório usa o câmbio do mês e respeita cliente do exterior", /semConversaoCambial:/.test(html));

/* ===== v578: extrato antigo da Vest não vale em outro mês ===== */
var vestAntigo = { dataIni: "2026-09-01", dataFim: "2026-09-30", beginning: 1000, ending: 1100, rentPct: 0.0085, rentUSD: 9.5 };
truth("v578: extrato de outro mês não vale (rentabilidade em dólar de setembro não vai para o relatório de novembro)", R.vest({ _vestRent: vestAntigo, _gorilaRent: { dataFim: "2026-11-30" } }) === null);
truth("v578: extrato do mesmo mês vale", R.vest({ _vestRent: Object.assign({}, vestAntigo, { dataFim: "2026-11-28" }), _gorilaRent: { dataFim: "2026-11-30" } }) !== null);
truth("v578: sem posições importadas, o extrato continua valendo", R.vest({ _vestRent: vestAntigo }) !== null && R.vest({}) === null);
truth("v578: data do câmbio vem do mês do relatório, não do extrato antigo", /if\(c\._gorilaRent && c\._gorilaRent\.dataFim\) dataRefStr=c\._gorilaRent\.dataFim;\s*else if\(c\._vestRent/.test(html));
truth("v578: rentabilidade em dólar e câmbio derivado só usam o extrato do mês", /cvVestDoMes\(c\) && typeof c\._vestRent\.rentPct==="number"/.test(html) && /cvVestDoMes\(c\) && c\._vestRent\.ending/.test(html));
truth("v578: rentabilidade negativa em dólar mostra o sinal de menos no valor", /\(rentUSDvalor>=0\?'\+':'-'\)\+'US\$ '/.test(html));

/* ===== v578: proventos grandes vão para documentos próprios (teto de 1 MiB do documento principal) ===== */
function fakeProv(n, pref) { var l = []; for (var i = 0; i < n; i++) l.push({ id: pref + "_" + i, ativo: "ABCD11", tipo: "rendimento", dataPagamento: "2026-" + String(1 + (i % 12)).padStart(2, "0") + "-10", valor: 10 + i, moeda: "BRL", observacao: "", origem: "gorila", dataEvento: "2026-01-05", custodiante: "CORRETORA X" }); return l; }
var tam = function (o) { return JSON.stringify(o).length; };
var grande = { id: "c_big", nome: "Cliente Grande", proventos: fakeProv(3000, "g"), _updatedAt: 5 };
var pequeno = { id: "c_peq", nome: "Cliente Pequeno", proventos: fakeProv(40, "p"), _updatedAt: 6 };
var outros = []; for (var oi = 0; oi < 10; oi++) outros.push({ id: "c_o" + oi, nome: "Outro " + oi, proventos: fakeProv(120, "o" + oi), obs: "x".repeat(40000) });
var todos = [grande, pequeno].concat(outros);
var pl = R.nuvPlano(todos);
var docsIds = Object.keys(pl.docs);
eq("v578: 3000 proventos viram 3 documentos de 1000", [docsIds.length, docsIds.map(function (k) { return pl.docs[k].proventos.length; })], [3, [1000, 1000, 1000]]);
eq("v578: o documento principal fica só com a marca do cliente grande", [pl.cl[0].proventos.length, pl.cl[0]._provNuv], [0, { n: 3000, k: 3 }]);
truth("v578: cliente pequeno segue inline, sem marca", pl.cl[1].proventos.length === 40 && !pl.cl[1]._provNuv);
var LIMITE = 1048576;
truth("v578: sem a separação o documento principal passaria de 1 MiB; com ela cabe", tam({ cl: todos }) > LIMITE && tam({ cl: pl.cl }) < LIMITE);
truth("v578: cada documento de proventos cabe com folga no teto", docsIds.every(function (k) { return tam(pl.docs[k]) < LIMITE / 2; }));
/* nuvem de mentira com o mesmo teto do Firestore: set recusa documento maior que 1 MiB */
function nuvemFalsa() { var docs = {}; return { docs: docs, set: function (id, o) { if (tam(o) > LIMITE) return Promise.reject(new Error("exceeds the maximum size")); docs[id] = JSON.parse(JSON.stringify(o)); return Promise.resolve(); }, get: function (id) { return Promise.resolve(docs[id] ? JSON.parse(JSON.stringify(docs[id])) : null); } }; }
var nv = nuvemFalsa();
var antes = nv.set("main", { cl: todos });
var depois = Promise.all(docsIds.map(function (k) { return nv.set(k, pl.docs[k]); })).then(function () { return nv.set("main", { cl: pl.cl }); });
Promise.all([antes.then(function () { return "gravou"; }, function (e) { return e.message; }), depois.then(function () { return "gravou"; }, function (e) { return e.message; })]).then(function (r) {
  eq("v578: o salvamento antigo era recusado pela nuvem; o novo grava", r, ["exceeds the maximum size", "gravou"]);
  return R.nuvRestaurar(nv.docs.main.cl, function (id) { return nv.get(id); }, []);
}).then(function (cl) {
  eq("v578: ao reabrir, os 3000 proventos voltam inteiros e na mesma ordem", [cl[0].proventos.length, JSON.stringify(cl[0].proventos) === JSON.stringify(grande.proventos), cl[1].proventos.length], [3000, true, 40]);
  var lidos = 0;
  return R.nuvRestaurar(nv.docs.main.cl, function (id) { lidos++; return nv.get(id); }, [grande]).then(function (c2) { eq("v578: com a lista já na memória e a mesma quantidade, não lê a nuvem de novo", [lidos, c2[0].proventos.length], [0, 3000]); });
}).then(function () {
  return R.nuvRestaurar(nv.docs.main.cl, function () { return Promise.reject(new Error("offline")); }, []).then(function (cl) {
    truth("v578: se a leitura falhar, o cliente fica pendente e não é gravado por cima", cl[0]._provNuvPendente === true && cl[0].proventos.length === 0);
    var p2 = R.nuvPlano(cl);
    eq("v578: pendente: não gera documento de proventos e mantém a marca da nuvem", [Object.keys(p2.docs).length, p2.cl[0].proventos.length, p2.cl[0]._provNuv, p2.cl[0]._provNuvPendente], [0, 0, { n: 3000, k: 3 }, undefined]);
  });
}).then(function () {
  var cortado = Object.assign({}, grande, { proventos: fakeProv(30, "g") });
  var p3 = R.nuvPlano([Object.assign({}, cortado, { _provNuv: { n: 3000, k: 3 } })]);
  eq("v578: ao ficar pequeno de novo, volta inline e perde a marca", [p3.cl[0].proventos.length, p3.cl[0]._provNuv, Object.keys(p3.docs).length], [30, undefined, 0]);
  eq("v578: assinatura muda quando o conteúdo muda e fica igual quando não muda", [R.nuvSig(pl.docs[docsIds[0]]) === R.nuvSig(JSON.parse(JSON.stringify(pl.docs[docsIds[0]]))), R.nuvSig(pl.docs[docsIds[0]]) === R.nuvSig(pl.docs[docsIds[1]])], [true, false]);
  truth("v578: salvar grava primeiro os proventos e depois o principal; carregar e ouvir a nuvem restauram", /_gravaProv\.then\(function\(\)\{\s*var ops=\[mainRef\.set\(mainPayload\)\]/.test(html) && /_restaurarProventosNuvem\(_d0\.cl,d\.cl\)/.test(html) && /_restaurarProventosNuvem\(data\.cl,clRef\.current\)/.test(html));
  console.log(falhas ? falhas + " falha(s)" : "tudo ok");
  process.exit(falhas ? 1 : 0);
});
