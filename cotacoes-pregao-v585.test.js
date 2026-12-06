/* v585: "Último pregão" e "Mercados fechados" sempre num pregão real (nunca sábado, domingo ou feriado).
   Só dados sintéticos, sem rede. */
var C = require("./cotacoes-core.js");
var falhas = 0;
function eq(nome, a, b) { if (a !== b) { falhas++; console.error("FALHOU " + nome + ": " + a + " != " + b); } else console.log("ok " + nome + " = " + a); }
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

/* calendário */
eq("Páscoa 2026", C.pascoa(2026), "2026-04-05");
eq("Páscoa 2027", C.pascoa(2027), "2027-03-28");
truth("sábado e domingo não são pregão", !C.ehPregao("B3", "2026-12-05") && !C.ehPregao("EUA", "2026-12-06"));
truth("sexta 04/12/2026 é pregão nos dois", C.ehPregao("B3", "2026-12-04") && C.ehPregao("EUA", "2026-12-04"));
truth("B3 fecha: Consciência Negra 20/11/2026", !C.ehPregao("B3", "2026-11-20") && C.ehPregao("EUA", "2026-11-20"));
truth("B3 fecha: Carnaval 2026 (16 e 17/02) e Sexta-feira Santa (03/04)", !C.ehPregao("B3", "2026-02-16") && !C.ehPregao("B3", "2026-02-17") && !C.ehPregao("B3", "2026-04-03"));
truth("B3 fecha: Corpus Christi 2026 (04/06)", !C.ehPregao("B3", "2026-06-04"));
truth("B3 fecha: 24 e 31/12", !C.ehPregao("B3", "2026-12-24") && !C.ehPregao("B3", "2026-12-31"));
truth("EUA fecham: Ação de Graças 26/11/2026", !C.ehPregao("EUA", "2026-11-26") && C.ehPregao("B3", "2026-11-26"));
truth("EUA fecham: 4 de julho de 2026 observado na sexta 03/07", !C.ehPregao("EUA", "2026-07-03"));
truth("EUA fecham: Natal 2026 e Juneteenth 2026 (19/06)", !C.ehPregao("EUA", "2026-12-25") && !C.ehPregao("EUA", "2026-06-19"));
truth("EUA: Ano-Novo 2028 no sábado não fecha a sexta 31/12/2027", C.ehPregao("EUA", "2027-12-31"));

/* último pregão */
eq("domingo 06/12 → B3 sexta 04/12", C.ultimoPregaoDe("B3", new Date("2026-12-06T15:00:00-03:00")), "2026-12-04");
eq("sábado 05/12 → EUA sexta 04/12", C.ultimoPregaoDe("EUA", new Date("2026-12-05T10:00:00-03:00")), "2026-12-04");
eq("segunda 07/12 às 8h (antes da abertura) → sexta", C.ultimoPregaoDe("B3", new Date("2026-12-07T08:00:00-03:00")), "2026-12-04");
eq("segunda 07/12 às 11h → hoje", C.ultimoPregaoDe("B3", new Date("2026-12-07T11:00:00-03:00")), "2026-12-07");
eq("Consciência Negra (sex 20/11) → B3 quinta 19/11", C.ultimoPregaoDe("B3", new Date("2026-11-20T15:00:00-03:00")), "2026-11-19");
eq("sexta pós-Ação de Graças antes da abertura → EUA quarta 25/11", C.ultimoPregaoDe("EUA", new Date("2026-11-27T09:00:00-03:00")), "2026-11-25");
eq("1º/01/2027 → B3 30/12/2026 (31/12 sem pregão)", C.ultimoPregaoDe("B3", new Date("2027-01-01T12:00:00-03:00")), "2026-12-30");
truth("feriado: mercado não abre", !C.mercadoAberto("B3", new Date("2026-11-20T14:00:00-03:00")).aberto && !C.mercadoAberto("EUA", new Date("2026-11-26T14:00:00-03:00")).aberto);

/* data da cotação → pregão real */
eq("data no sábado vira sexta", C.dataDoPregao("EUA", "2026-12-05", new Date("2026-12-06T12:00:00-03:00")), "2026-12-04");
eq("data no futuro não passa do último pregão", C.dataDoPregao("B3", "2026-12-07", new Date("2026-12-06T12:00:00-03:00")), "2026-12-04");
eq("data em feriado vira o pregão anterior", C.dataDoPregao("B3", "2026-11-20", new Date("2026-11-23T12:00:00-03:00")), "2026-11-19");
eq("data certa fica", C.dataDoPregao("B3", "2026-12-03", new Date("2026-12-06T12:00:00-03:00")), "2026-12-03");
eq("cripto (24h) não é mexida", C.dataDoPregao("CRIPTO", "2026-12-05", new Date("2026-12-06T12:00:00-03:00")), "2026-12-05");

/* horário com fuso → data de São Paulo */
eq("UTC sábado 01h = sexta em São Paulo", C.dataLocalDe("2026-12-05T01:00:00.000+0000"), "2026-12-04");
eq("Z", C.dataLocalDe("2026-12-05T02:30:00Z"), "2026-12-04");
eq("fuso -05:00", C.dataLocalDe("2026-12-04T16:00:00-05:00"), "2026-12-04");
eq("só data fica", C.dataLocalDe("2026-12-04"), "2026-12-04");
var cn = C.parseCNBC({ FormattedQuoteResult: { FormattedQuote: [{ code: "0", symbol: "VOO", last: "600.00", change: "2.00", last_time: "2026-12-05T01:00:00.000+0000", currencyCode: "USD" }] } });
eq("parseCNBC usa a data de São Paulo", cn.VOO && cn.VOO.d, "2026-12-04");

/* o caso relatado: domingo, cotações com data de sábado */
var pos = C.posicoesParaPortal([
  { tk: "PETR4", nm: "PETR4", tp: "acao", qtd: 100, pa: 40, posR: 4000, inst: "Banco A", _gClasse: "Renda Variável", _gSubCl: "Ações" },
  { tk: "VOO", nm: "VOO", tp: "stock_us", qtd: 1, pa: 3000, posR: 3000, inst: "Corretora US", _gClasse: "Investimento No Exterior", _gSubCl: "Renda Variável" }
]);
var por = {}; pos.itens.forEach(function (i) { por[i.tk || i.n] = i; });
var agora = new Date("2026-12-06T10:00:00-03:00");
var cot = { q: {}, fx: { USD: { p: 5.4, prev: 5.4, f: "CNBC" } } };
cot.q[por.PETR4.s] = { p: 41, prev: 40, d: "2026-12-05", moeda: "BRL", f: "CNBC" };
cot.q[por.VOO.s] = { p: 560, prev: 555, d: "2026-12-05", moeda: "USD", f: "CNBC" };
var r = C.calcularVivo(pos, cot, 7000, { agora: agora });
eq("último pregão = sexta 04/12", r.ultimoPregao, "2026-12-04");
truth("nenhuma data de sábado nas cotações", Object.keys(r.datas).every(function (k) { return r.datas[k] === "2026-12-04"; }));
var t = C.textos(r, agora.getTime() - 60000, agora.getTime());
eq("rótulo", t.rotulo, "Último pregão (sex, 04/12)");
truth("rodapé: fechamento de sexta", /^Mercados fechados · fechamento de sex, 04\/12/.test(t.rodape));
truth("nunca sáb/dom no texto", !/s[aá]b|dom,/.test(t.rotulo + t.rodape));
/* trava final: um resultado antigo guardado com sábado também sai como sexta */
var tVelho = C.textos(Object.assign({}, r, { ultimoPregao: "2026-12-05" }), agora.getTime(), agora.getTime());
eq("resultado antigo com sábado", tVelho.rotulo, "Último pregão (sex, 04/12)");
/* cotação sem data (reserva da B3): usa o último pregão real, não o dia de hoje */
var cot2 = { q: {} }; cot2.q[por.PETR4.s] = { p: 41, prev: 40, moeda: "BRL", f: "B3" };
eq("sem data: último pregão real", C.calcularVivo({ itens: [por.PETR4] }, cot2, 4000, { agora: agora }).ultimoPregao, "2026-12-04");

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes do último pregão (v585) passaram");
