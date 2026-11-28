/* Teste do aporte por classe no Rebalanceamento (v564). Só dados sintéticos.
   Lê a lógica pura do index.html (bloco "REB START" … "REB END") e roda fora do navegador. */
var fs = require("fs");
var vm = require("vm");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var ini = html.indexOf("/* ===== v534 REB START");
var fim = html.indexOf("/* ===== v534 REB END");
if (ini < 0 || fim < 0) throw new Error("bloco REB não encontrado no index.html");
var ctx = { console: console, chaveVencAtivo: function (a) { return String(a.tk || a.nm || "") + "|"; }, resolveVencAtivo: function () { return null; } };
vm.createContext(ctx);
vm.runInContext(html.slice(ini, fim) + "\nthis.R={rebPlano:rebPlano,rebPolitica:rebPolitica,rebDividirAporteClasses:rebDividirAporteClasses,rebClassesAporte:rebClassesAporte};", ctx);
var R = ctx.R;
var falhas = 0;
function eq(nome, a, b, tol) {
  if (Math.abs(a - b) > (tol == null ? 1 : tol)) { falhas++; console.error("FALHOU " + nome + ": " + a + " != " + b); }
  else console.log("ok " + nome + " = " + Math.round(a * 100) / 100);
}
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

function ativo(key, classe, valor, extra) {
  return Object.assign({ key: key, keyAlt: key, nm: key, tk: key, tp: classe === "rv" ? "acao" : "cdb", inst: "Banco X", classe: classe, idx: classe === "rf" ? "pos" : null, sub: classe === "rv" ? "acoes" : null, valor: valor, pm: valor, ganho: 0, dias: null, liq: "alta", liqS: 0.9 }, extra || {});
}
function carteira(ativos) {
  var c = { pat: 0, ativos: ativos, classe: { rf: 0, rv: 0, ext: 0, cx: 0, prev: 0, alt: 0 }, idx: { pos: 0, pre: 0, ipca: 0, out: 0 }, sub: { rv: { acoes: 0, fii: 0 }, ext: {} }, rfTotal: 0 };
  ativos.forEach(function (a) { c.pat += a.valor; c.classe[a.classe] += a.valor; if (a.idx) { c.idx[a.idx] += a.valor; c.rfTotal += a.valor; } if (a.sub && c.sub[a.classe]) c.sub[a.classe][a.sub] = (c.sub[a.classe][a.sub] || 0) + a.valor; });
  return c;
}
/* Carteira 600 mil: RF 400, RV 100, Exterior 100. Alvo: RF 50, RV 30, Ext 20. */
var cart = carteira([ativo("CDB A", "rf", 400000), ativo("ACAO A", "rv", 100000), ativo("ETF A", "ext", 100000, { tp: "etf_int" })]);
var pol = R.rebPolitica({ rebal: { classes: { rf: 50, rv: 30, ext: 20 }, minMov: 100 } });

truth("todas = sem restrição", R.rebClassesAporte([]) === null && R.rebClassesAporte(["rf", "rv", "ext", "cx", "prev", "alt"]) === null);
truth("classe inválida sai", JSON.stringify(R.rebClassesAporte(["rv", "xx", "rv"])) === "[\"rv\"]");

/* 1) Só RV, aporte 200 mil, só com aporte: falta da RV = 30% de 800 − 100 = 140; os outros 60 também vão para a RV (única escolhida). */
var p1 = R.rebPlano({}, cart, pol, { aporte: 200000, modo: "so_aporte", classes: ["rv"] });
eq("so RV: aplica tudo", p1.totalComprar, 200000);
eq("so RV: nada vendido", p1.totalVender, 0);
truth("so RV: só compra RV", p1.moves.every(function (m) { return m.classe === "rv"; }));
eq("so RV: RF intacta", p1.depoisClasse.rf, 400000);
eq("so RV: RV recebe 200", p1.depoisClasse.rv, 300000);
truth("so RV: regra falta+alvo", p1.aporteClasses.regra === "falta+alvo");

/* 2) Sem restrição, mesmo aporte: comportamento antigo (RV e Ext recebem). */
var p2 = R.rebPlano({}, cart, pol, { aporte: 200000, modo: "so_aporte" });
truth("todas: RV e Ext recebem", p2.moves.some(function (m) { return m.classe === "ext" && m.delta > 0; }) && p2.classesAporte === null);

/* 3) RV e Exterior, aporte 100 mil (patrimônio 700): faltas 110 e 40 (soma 150 > 100) → divide na proporção 110:40. */
var p3 = R.rebPlano({}, cart, pol, { aporte: 100000, modo: "so_aporte", classes: ["rv", "ext"] });
eq("rv+ext: rv 73,3", p3.depoisClasse.rv - 100000, 100000 * 110 / 150);
eq("rv+ext: ext 26,7", p3.depoisClasse.ext - 100000, 100000 * 40 / 150);

/* 4) Classe já acima do alvo: só RF (alvo 50%, já tem 400 de 700 → 57%). Aporte 100 vai todo para a RF mesmo assim. */
var p4 = R.rebPlano({}, cart, pol, { aporte: 100000, modo: "so_aporte", classes: ["rf"] });
eq("acima do alvo ainda recebe", p4.totalComprar, 100000);
truth("acima do alvo: regra alvo", p4.aporteClasses.regra === "alvo");

/* 5) Comprar e vender com só RV: não vende RF para comprar RV; o dinheiro novo vai para a RV. */
var p5 = R.rebPlano({}, cart, pol, { aporte: 200000, modo: "completo", classes: ["rv"] });
eq("completo so RV: nada vendido fora", p5.totalVender, 0);
eq("completo so RV: compra = aporte", p5.totalComprar, 200000);
eq("completo so RV: sem sobra", p5.sobra, 0);

/* 6) Dentro da RV os alvos por tipo dividem o aporte (Ações 50 / FII 50). */
var cart6 = carteira([ativo("CDB A", "rf", 400000), ativo("ACAO A", "rv", 100000), ativo("FII A", "rv", 0.01, { sub: "fii", tp: "fii" })]);
var pol6 = R.rebPolitica({ rebal: { classes: { rf: 50, rv: 50 }, sub: { rv: { acoes: 50, fii: 50 } }, minMov: 100 } });
var p6 = R.rebPlano({}, cart6, pol6, { aporte: 100000, modo: "so_aporte", classes: ["rv"] });
var fii = p6.moves.filter(function (m) { return m.sub === "fii"; })[0];
eq("tipos: total na RV", p6.totalComprar, 100000);
eq("tipos: FII recebe 100", fii ? fii.delta : 0, 100000);

/* 7) Classe sem alvo escolhida (Caixa): recebe o aporte direto. */
var p7 = R.rebPlano({}, cart, pol, { aporte: 50000, modo: "so_aporte", classes: ["cx"] });
eq("sem alvo: caixa recebe", p7.totalComprar, 50000);

/* 8) Divisão: falta maior que o aporte. */
var d = R.rebDividirAporteClasses(cart, pol, 10000, ["rv", "ext"], 610000);
eq("divisão proporcional à falta", d.porClasse.rv / (d.porClasse.rv + d.porClasse.ext), 83 / 105, 0.001);

if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); }
console.log("tudo certo");
