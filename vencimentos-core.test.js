/* Teste dos vencimentos e avisos push (v566). Só dados inventados, sem rede. */
var V = require("./vencimentos-core.js");
var fs = require("fs");
var falhas = 0;
function eq(nome, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

/* 1. A cópia da Cloud Function é idêntica */
eq("functions/vencimentos-core.js idêntico", fs.readFileSync(__dirname + "/functions/vencimentos-core.js", "utf8"), fs.readFileSync(__dirname + "/vencimentos-core.js", "utf8"));

/* 2. Datas */
eq("serial Excel", V.normVencData(46310), "2026-10-15");
eq("dd/mm/aaaa", V.normVencData("15/03/2028"), "2028-03-15");
eq("mm/aaaa → último dia", V.normVencData("02/2028"), "2028-02-29");
eq("nome com data", V.inferVencNome({ nm: "CDB 100% CDI BANCO X 28/07/2029" }), "2029-07-28");
eq("nome NOV/2028", V.inferVencNome({ nm: "CRI EMPRESA NOV/2028 23K0022041" }), "2028-11-30");
eq("Tesouro IPCA+ 2035", V.inferVencNome({ nm: "Tesouro IPCA+ 2035" }), "2035-05-15");

/* 3. Fuso de São Paulo e contagem de dias (o bug do "1D RESTANTES" no dia do vencimento) */
eq("23h de SP ainda é o mesmo dia", V.hojeISO(new Date("2026-12-01T02:00:00Z")), "2026-11-30");
eq("08h de SP", V.hojeISO(new Date("2026-11-30T11:00:00Z")), "2026-11-30");
eq("vence hoje = 0", V.diasEntre("2026-11-30", "2026-11-30"), 0);
eq("amanhã = 1", V.diasEntre("2026-11-30", "2026-12-01"), 1);
eq("ontem = -1", V.diasEntre("2026-11-30", "2026-11-29"), -1);
eq("virada de ano", V.diasEntre("2026-12-31", "2027-01-30"), 30);
eq("diasAte com relógio às 23h50 de SP", V.diasAte("2026-11-30", new Date("2026-12-01T02:50:00Z")), 0);

/* 4. Coleta */
var HOJE = "2026-11-30";
function addDias(n) { var d = new Date(Date.UTC(2026, 10, 30 + n)); return d.toISOString().slice(0, 10); }
var clientes = [
  { id: "c1", nome: "Cliente Um", status: "ativo", _ativosImport: [
    { tk: "CDB X", nm: "CDB 110% CDI BANCO X", tp: "cdb", inst: "Banco A", posR: 1000, venc: addDias(0) },
    { tk: "LCA Y", nm: "LCA 95% CDI BANCO Y", tp: "lca", inst: "Banco A", posR: 2000, venc: addDias(7) },
    { tk: "LCI Z", nm: "LCI 92% CDI " + "BANCO Z", tp: "lci", inst: "Banco B", posR: 3000, venc: addDias(30) },
    { tk: "TESOURO", nm: "Tesouro Selic 2029", tp: "tesouro", inst: "Banco B", posR: 9000, venc: addDias(31) },
    { tk: "PETR4", nm: "PETR4", tp: "acao", inst: "Banco A", posR: 500 },
    { tk: "CDB VELHO", nm: "CDB VELHO", tp: "cdb", inst: "Banco A", posR: 0, venc: addDias(-1), _liquidado: true }
  ], vencOperacional: {
    "CDB SAIU|Banco A": { status: "contatar", vencIso: addDias(-3), ativo: "CDB Saiu", tipo: "cdb", inst: "Banco A", valor: 4000 },
    "CDB FEITO|Banco A": { status: "reinvestido", vencIso: addDias(-2), ativo: "CDB Feito", tipo: "cdb", inst: "Banco A", valor: 5000 }
  } },
  { id: "c2", nome: "Cliente Inativo", status: "inativo", _ativosImport: [{ tk: "CDB I", nm: "CDB", tp: "cdb", inst: "B", posR: 100, venc: addDias(1) }] },
  { id: "c3", nome: "Cliente Três", status: "ativo", vencManual: { "CDB SEM DATA|Banco C": addDias(5) }, rendaFixa: [{ id: "rf1", nm: "CDB lançado à mão", tp: "cdb", inst: "Banco D", valorAporte: 7000, dataVenc: addDias(-1) }] }
];
/* o doc main_ativos (Cloud Function) vem separado dos clientes */
var ativosMap = { c3: { ativos: [{ tk: "CDB SEM DATA", nm: "CDB SEM DATA", tp: "cdb", inst: "Banco C", posR: 600 }] } };
var itens = V.coletarItens(clientes, ativosMap, HOJE);
eq("itens coletados", itens.map(function (i) { return i.ativo + ":" + i.dias; }), ["CDB Saiu:-3", "CDB Feito:-2", "CDB lançado à mão:-1", "CDB 110% CDI BANCO X:0", "CDB SEM DATA:5", "LCA 95% CDI BANCO Y:7", "LCI 92% CDI BANCO Z:30", "Tesouro Selic 2029:31"]);
truth("cliente inativo fora", !itens.some(function (i) { return i.clienteId === "c2"; }));
truth("data digitada no Hub vale (main_ativos)", itens.some(function (i) { return i.ativo === "CDB SEM DATA" && i.origemData === "manual"; }));
var r = V.resumir(itens);
eq("resumo vencidos sem reinvestir", [r.vencidos.n, r.vencidos.valor], [2, 11000]);
eq("resumo hoje/30/90", [r.hoje.n, r.d30.n, r.d90.n], [1, 4, 5]);

/* 5. Etapas */
function et(d, st) { return V.etapaAtual({ dias: d, status: st || "" }); }
eq("etapas", [et(45), et(30), et(8), et(7), et(1), et(0), et(-1), et(-2), et(-3), et(-6), et(-7), et(-13), et(-14), et(-21), et(-60), et(-61), et(-5, "reinvestido")],
  [null, "d30", "d30", "d7", "d7", "d0", "v1", "v1", "v3", "v3", "v7", "v7", "vs2", "vs3", "vs8", null, null]);

/* 6. Planejamento sem repetição */
var av1 = V.planejarAvisos(itens, null);
eq("avisos de hoje (ordem por urgência)", av1.map(function (a) { return a.item.ativo + ":" + a.etapa; }), ["CDB 110% CDI BANCO X:d0", "CDB lançado à mão:v1", "CDB Saiu:v3", "LCA 95% CDI BANCO Y:d7", "CDB SEM DATA:d7", "LCI 92% CDI BANCO Z:d30"]);
var ja = {}; av1.forEach(function (a) { ja[a.id] = true; });
eq("no dia seguinte, nada repetido", V.planejarAvisos(V.coletarItens(clientes, ativosMap, HOJE), ja).length, 0);
var amanha = V.coletarItens(clientes, ativosMap, addDias(1));
eq("amanhã: só etapas novas", V.planejarAvisos(amanha, ja).map(function (a) { return a.item.ativo + ":" + a.etapa; }), ["CDB 110% CDI BANCO X:v1", "Tesouro Selic 2029:d30"]);
truth("id estável", V.idAviso(itens[0], "d0") === V.idAviso(JSON.parse(JSON.stringify(itens[0])), "d0") && /^v_[0-9a-f]{16}$/.test(V.idAviso(itens[0], "d0")));
truth("ids diferentes por etapa", V.idAviso(itens[0], "d7") !== V.idAviso(itens[0], "d30"));
truth("aceita Set", V.planejarAvisos(itens, new Set(Object.keys(ja))).length === 0);

/* 7. Textos */
var t0 = V.textoAviso(av1[0]);
eq("título no dia", t0.titulo, "🔔 Cliente Um: vence HOJE");
truth("corpo com valor em reais", t0.corpo.indexOf("R$ 1.000,00") >= 0 && t0.corpo.indexOf("Avise Cliente para reinvestir") >= 0);
eq("título vencido", V.textoAviso(av1[2]).titulo, "⛔ Cliente Um: venceu há 3 dias, sem reinvestimento");
eq("título 7 dias", V.textoAviso(av1[3]).titulo, "⏰ Cliente Um: vence em 7 dias");
eq("brl", V.brl(1234567.891), "R$ 1.234.567,89");

/* 8. Agrupamento: até 4 saem um a um; acima disso, 3 + resumo */
eq("4 avisos = 4 notificações", V.montarNotificacoes(av1.slice(0, 4)).length, 4);
var ns = V.montarNotificacoes(av1, { max: 4 });
eq("6 avisos = 3 + resumo", ns.length, 4);
eq("resumo cobre os ids restantes", ns[3].ids.length, 3);
eq("título do resumo", ns[3].titulo, "⏰ Mais 3 vencimentos para acompanhar");
truth("todos os ids estão em alguma notificação", ns.reduce(function (s, n) { return s + n.ids.length; }, 0) === av1.length);
truth("resumo do dia", /vence hoje/.test(V.resumoDoDia(itens).corpo) && /2 vencidos sem reinvestir/.test(V.resumoDoDia(itens).corpo));

/* 9. Nada de taxa ou CPF nos textos */
var tudo = JSON.stringify(ns) + JSON.stringify(V.resumoDoDia(itens));
truth("sem taxa Courinvest nos avisos", !/taxa courinvest|\bfee\b|\d{3}\.\d{3}\.\d{3}-\d{2}/i.test(tudo));

if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); }
console.log("Todos os testes de vencimentos passaram.");
