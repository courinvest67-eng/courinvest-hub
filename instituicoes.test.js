/* v575: aba Instituições da Carteira não pode quebrar por normI indefinido.
   Só dados inventados. Lê do index.html o bloco "v575 NORMA INSTITUICAO". */
var fs = require("fs");
var vm = require("vm");
var falhas = 0;
function eq(nome, a, b) {
  var ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); }
  else console.log("ok " + nome);
}
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var m = html.match(/\/\* ===== v575 NORMA INSTITUICAO START =====[\s\S]*?\n(var normI=function[\s\S]*?;)\n\/\* ===== v575 NORMA INSTITUICAO END ===== \*\//);
if (!m) { console.error("FALHOU bloco v575 NORMA INSTITUICAO não encontrado"); process.exit(1); }
var ctx = {};
vm.runInNewContext(m[1], ctx);
var normI = ctx.normI;

eq("vazio vira Sem instituição", normI(""), "Sem instituição");
eq("null vira Sem instituição", normI(null), "Sem instituição");
eq("XP Investimentos vira Rico", normI("XP Investimentos"), "Rico");
eq("xp minúsculo vira Rico", normI("xp"), "Rico");
eq("Rico permanece Rico", normI("Rico"), "Rico");
eq("Passfolio vira Vest", normI("Passfolio"), "Vest");
eq("PASSFOLIO vira Vest", normI("PASSFOLIO"), "Vest");
eq("passfólio vira Vest", normI("passfólio"), "Vest");
eq("Sproutfi vira Vest", normI("Sproutfi"), "Vest");
eq("J. Safra vira Safra", normI("J. Safra"), "Safra");
eq("J Safra vira Safra", normI("J Safra"), "Safra");
eq("BTG Pactual permanece", normI("BTG Pactual"), "BTG Pactual");
eq("Avenue permanece", normI("Avenue"), "Avenue");

/* A função precisa existir no escopo global do script, ANTES de function CD,
   senão a aba Instituições (cTab==="inst") cai com ReferenceError. */
var idxNorm = html.indexOf("/* ===== v575 NORMA INSTITUICAO START =====");
var idxCD = html.indexOf("function CD(");
var idxUso = html.indexOf('cTab==="inst" && (()=>{');
eq("bloco global existe", idxNorm > 0, true);
eq("normI global vem antes da ficha CD", idxNorm < idxCD, true);
eq("aba Instituições existe", idxUso > idxCD, true);
eq("aba Instituições ainda chama normI", html.slice(idxUso, idxUso + 400).indexOf("normI(a.inst)") >= 0, true);

var swv = (html.match(/var CV_VERSAO="(\d+)"/) || [])[1];
eq("CV_VERSAO 576", swv, "576");

if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); }
console.log("todos os testes de instituições passaram");
