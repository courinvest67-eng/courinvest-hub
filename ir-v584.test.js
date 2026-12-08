/* v584: o quadro “Regras fiscais v553 — corrigidas e a conferir” saiu da aba Relatório Anual de IR.
   A apuração do relatório não muda. Só confere o HTML; sem dados de cliente real. */
var fs = require("fs");
var falhas = 0;
function eq(nome, a, b) {
  var ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { falhas++; console.error("FALHOU " + nome + ":", JSON.stringify(a), "!=", JSON.stringify(b)); }
  else console.log("ok " + nome);
}
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

var html = fs.readFileSync(__dirname + "/index.html", "utf8");

eq("CV_VERSAO 587", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1], "587");
eq("SW_VERSION 587", (html.match(/var SW_VERSION = '(\d+)'/) || [])[1], "587");
truth("quadro de regras fiscais v553 saiu da aba", html.indexOf("Regras fiscais v553 — corrigidas e a conferir") < 0 || (html.indexOf("fontWeight:800}}>Regras fiscais v553 — corrigidas e a conferir</span>") < 0));
truth("título do quadro não é mais um heading da aba", html.indexOf("fontWeight:800}}>Regras fiscais v553 — corrigidas e a conferir</span>") < 0);
truth("IR_CONFERIR_ITENS removido", html.indexOf("IR_CONFERIR_ITENS") < 0);
truth("estado conferirAberto removido", html.indexOf("conferirAberto") < 0 && html.indexOf("sConferirAberto") < 0);
truth("apuração do relatório anual permanece", html.indexOf("function montarRelatorioIRAnualHTML") >= 0);
truth("dossiê do ano permanece", html.indexOf("Dossiê do ano — documentos por cliente") >= 0);
truth("aba Relatório Anual de IR permanece", /irAnual:"Relatório Anual de IR"/.test(html) && html.indexOf("AbaRelatorioIR") >= 0);
truth("Novidades menciona v584", /v584: /.test(html));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes da v584 do Relatório IR passaram");
