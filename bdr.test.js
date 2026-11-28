/* Teste dos BDRs como grupo próprio (v564). Só dados sintéticos/tickers públicos.
   Lê do index.html: cvTkBdr/cvEhBdr e o bloco do Rebalanceamento ("REB START" … "REB END"). */
var fs = require("fs");
var vm = require("vm");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
function trecho(ini, fim) {
  var i = html.indexOf(ini), f = html.indexOf(fim, i);
  if (i < 0 || f < 0) throw new Error("trecho não encontrado: " + ini);
  return html.slice(i, f);
}
var helpers = trecho("function cvTkBdr(", "const tipoAtivoDisplay=");
var reb = trecho("/* ===== v534 REB START", "/* ===== v534 REB END");
var ctx = { console: console, chaveVencAtivo: function (a) { return String(a.tk || a.nm || "") + "|"; }, resolveVencAtivo: function () { return null; }, parseProdutoRF: function () { return { indexador: "CDI" }; } };
vm.createContext(ctx);
vm.runInContext(helpers + "\n" + reb + "\nthis.R={cvTkBdr:cvTkBdr,cvEhBdr:cvEhBdr,rebSubAtivo:rebSubAtivo,rebCarteira:rebCarteira,rebPolitica:rebPolitica,rebPlano:rebPlano,REB_SUB:REB_SUB};", ctx);
var R = ctx.R, falhas = 0;
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function eq(nome, a, b) { truth(nome + " (" + a + " = " + b + ")", Math.abs(a - b) <= 1); }

["M1TA34", "MSFT34", "JPMC34", "BERK34", "TSLA34", "AAPL34", "ABCD32", "ABCD33", "ABCD35", " msft34 "].forEach(function (t) { truth("BDR: " + t, R.cvTkBdr(t)); });
["PETR4", "ITUB3", "VALE3", "BOVA11", "TAEE11", "ABCD36", "ABCD31", "ABCD3", "MSFT", "XPTO134"].forEach(function (t) { truth("não BDR: " + t, !R.cvTkBdr(t)); });
truth("Gorila diz BDR", R.cvEhBdr({ tp: "acao", tk: "XYZW3", _gSubCl: "BDRs" }));
truth("tp bdr", R.cvEhBdr({ tp: "bdr", tk: "QQQQ" }));
truth("fundo de BDR não vira BDR", !R.cvEhBdr({ tp: "fundo_acoes", tk: "", nm: "FIA BDR Nível I", _gSubCl: "Fundos" }));
truth("ação comum não é BDR", !R.cvEhBdr({ tp: "acao", tk: "PETR4", _gSubCl: "Ações" }));
truth("REB_SUB tem BDRs em RV", R.REB_SUB.rv.some(function (x) { return x.id === "bdr" && x.l === "BDRs"; }));
truth("sub: MSFT34 → bdr", R.rebSubAtivo({ tp: "acao", tk: "MSFT34" }, "rv") === "bdr");
truth("sub: tp bdr → bdr", R.rebSubAtivo({ tp: "bdr", tk: "QQQQ34" }, "rv") === "bdr");
truth("sub: PETR4 → acoes", R.rebSubAtivo({ tp: "acao", tk: "PETR4" }, "rv") === "acoes");

/* Carteira sintética: RF 500, Ações 300, BDR 200 (todos em mil). */
var c = { _ativosImport: [
  { tk: "", nm: "CDB Banco X", tp: "cdb", posR: 500000, inst: "Banco X" },
  { tk: "AAAA3", nm: "AAAA3", tp: "acao", posR: 300000, inst: "Banco X" },
  { tk: "QWER34", nm: "QWER34", tp: "acao", posR: 200000, inst: "Banco X" }
], rebal: {} };
var cart = R.rebCarteira(c, "titular");
eq("carteira: Ações só BR", cart.sub.rv.acoes, 300000);
eq("carteira: BDRs separados", cart.sub.rv.bdr, 200000);

/* Política antiga com alvo só para Ações (100% da RV): BDRs ficam como estão e há aviso. */
var polAntiga = R.rebPolitica({ rebal: { classes: { rf: 50, rv: 50 }, sub: { rv: { acoes: 100 } }, minMov: 100 } });
var p1 = R.rebPlano(c, cart, polAntiga, { aporte: 100000, modo: "so_aporte", classes: ["rv"] });
truth("sem alvo de BDR: não compra nem vende BDR", p1.moves.every(function (m) { return m.sub !== "bdr" && String(m.tk || "") !== "QWER34"; }));
truth("sem alvo de BDR: aviso", p1.avisos.some(function (s) { return /BDRs agora formam um grupo/.test(s); }));
eq("aporte vai para Ações", p1.totalComprar, 100000);

/* Com alvo de BDR (Ações 50 / BDR 50): aporte em RV se divide para chegar perto do alvo. */
var polNova = R.rebPolitica({ rebal: { classes: { rf: 50, rv: 50 }, sub: { rv: { acoes: 50, bdr: 50 } }, minMov: 100 } });
var p2 = R.rebPlano(c, cart, polNova, { aporte: 100000, modo: "so_aporte", classes: ["rv"] });
var compraBdr = p2.moves.filter(function (m) { return m.delta > 0 && (m.sub === "bdr" || String(m.tk || "") === "QWER34" || /BDR/.test(String(m.label || ""))); }).reduce(function (s, m) { return s + m.delta; }, 0);
eq("com alvo: BDR recebe 100 (300/300)", compraBdr, 100000);
truth("com alvo: sem aviso de BDR", !p2.avisos.some(function (s) { return /BDRs agora formam um grupo/.test(s); }));

if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); }
console.log("tudo certo");
