/* v587: casal num cadastro só (titular + cônjuge com carteira) COM Grupo Familiar
   vira linha de família na lista de clientes. Só dados inventados, sem rede. */
var fs = require("fs");
var F = require("./familia-core.js");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var falhas = 0;
function eq(nome, a, b) {
  if (a !== b) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); }
  else console.log("ok " + nome);
}
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

function extrairConst(nome) {
  var mark = "const " + nome + "=function";
  var i = html.indexOf(mark);
  if (i < 0) throw new Error("não achei " + nome);
  var j = html.indexOf("{", i);
  var d = 0, q = "";
  for (var k = j; k < html.length; k++) {
    var ch = html[k];
    if (q) {
      if (ch === "\\") { k++; continue; }
      if (ch === q) q = "";
      continue;
    }
    if (ch === "/" && html[k + 1] === "/") { while (k < html.length && html[k] !== "\n") k++; continue; }
    if (ch === "/" && html[k + 1] === "*") { k += 2; while (k < html.length && !(html[k] === "*" && html[k + 1] === "/")) k++; k++; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { q = ch; continue; }
    if (ch === "{") d++;
    else if (ch === "}") { d--; if (d === 0) return html.slice(i, k + 1); }
  }
  throw new Error("fim não achado " + nome);
}

var src = ["findRentMesAtual", "cvUltMesFechadoYM", "cvRendMesCli", "cvDadosAte", "cvCasalComoFamilia"].map(extrairConst).join(";\n") + ";\nreturn cvCasalComoFamilia;";
var cvCasalComoFamilia = new Function("window", src)({ FamiliaCore: F });

var titular = {
  id: "rafael",
  nome: "Rafael",
  status: "ativo",
  risco: "Moderado",
  sv: ["patrimonio"],
  tipoCli: "casal",
  grupoFamiliarId: "gf_rafael_lia",
  grupoFamiliarNome: "Família Rafael&Lia",
  patGorila: 900,
  conjuge: { nome: "Lia", patGorila: 100 }
};
var linha = {
  c: titular, gp: true, tipos: ["GP"], pat: 900, fee: 0,
  rend: { v: 1.2, gorila: true },
  dados: { iso: "2026-11-30", status: "ok", fonte: "Gorila" },
  semInter: false, nVenc: 0, acao: null, nAcoes: 0
};
var antes = JSON.stringify(titular);
var r = cvCasalComoFamilia(linha);

truth("vira família", !!(r && r.fam));
eq("2 membros", r.fam.membros.length, 2);
eq("nome da família vem do Grupo Familiar", r.fam.nome, "Família Rafael&Lia");
eq("nome da linha é o Grupo Familiar", r.c.nome, "Família Rafael&Lia");
eq("soma do casal", r.pat, 1000);
var conj = r.fam.membros.filter(function (m) { return m.c && /#conjuge$/.test(m.c.id); })[0];
var tit = r.fam.membros.filter(function (m) { return m.c && m.c.id === "rafael"; })[0];
truth("membro da cônjuge existe", !!conj);
eq("cônjuge abre a ficha do titular", conj && conj.abrir, titular);
eq("id da cônjuge termina em #conjuge", conj && conj.c.id, "rafael#conjuge");
eq("nome da cônjuge", conj && conj.c.nome, "Lia");
eq("titular continua o cadastro real", tit && tit.c, titular);
truth("titular da família é o mesmo objeto do cadastro", tit && tit.c === titular);
eq("nada é gravado no cadastro", JSON.stringify(titular), antes);
truth("cônjuge do cadastro não ganhou id de linha", !titular.conjuge.id);

function copia(extraC, extraL) {
  var c = JSON.parse(JSON.stringify(titular));
  if (extraC) Object.keys(extraC).forEach(function (k) { if (extraC[k] === undefined) delete c[k]; else c[k] = extraC[k]; });
  return Object.assign({}, linha, { c: c }, extraL || {});
}

var semGrupo = copia({ grupoFamiliarId: undefined, grupoFamiliarNome: undefined });
eq("sem Grupo Familiar não muda", cvCasalComoFamilia(semGrupo), semGrupo);
truth("sem Grupo Familiar segue o titular", cvCasalComoFamilia(semGrupo).c.nome === "Rafael" && !cvCasalComoFamilia(semGrupo).fam);

var semCarteira = copia();
semCarteira.c.conjuge = { nome: "Lia", patGorila: 0 };
eq("cônjuge sem carteira não muda", cvCasalComoFamilia(semCarteira), semCarteira);

var semGP = copia(null, { gp: false, pat: 0 });
eq("sem Gestão de Patrimônio não muda", cvCasalComoFamilia(semGP), semGP);

var jaFam = copia(null, { fam: { id: "gf_rafael_lia", nome: "Família Rafael&Lia", membros: [] } });
eq("linha que já é família não muda", cvCasalComoFamilia(jaFam), jaFam);

var porAtivos = copia();
porAtivos.c.conjuge = { nome: "Lia", _ativosImport: [{ tk: "CDB", qtd: 2, pa: 50 }] };
var rAt = cvCasalComoFamilia(porAtivos);
eq("carteira da cônjuge pelos ativos também soma 1000", rAt.pat, 1000);
truth("carteira pelos ativos também vira família de 2", rAt.fam && rAt.fam.membros.length === 2);
eq("ativos não gravam id no cônjuge do cadastro", porAtivos.c.conjuge.id, undefined);

truth("lista aplica cvCasalComoFamilia depois de agrupar", /return \(window\.FamiliaCore\?window\.FamiliaCore\.agruparLinhas\(linhasCli\):linhasCli\)\.map\(cvCasalComoFamilia\);/.test(html));
truth("clique abre o titular quando a linha é a da cônjuge", /onClick=\{function\(\)\{os\(l\.abrir\|\|c\)\}\}/.test(html));
truth("Enter abre o titular quando a linha é a da cônjuge", /onKeyDown=\{function\(e\)\{if\(e\.key==="Enter"\)os\(l\.abrir\|\|c\)\}\}/.test(html));
var iDel = html.indexOf('className="cv-row-del"');
truth("cônjuge virtual não tem botão de excluir", iDel > 0 && html.slice(iDel - 900, iDel).indexOf("{!l.abrir&&<button") >= 0);

eq("CV_VERSAO 590", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1], "590");
eq("SW_VERSION 590", (html.match(/var SW_VERSION = '(\d+)'/) || [])[1], "590");
eq("FamiliaCore 590", F.VERSAO, "590");
truth("Novidades menciona v587", /v587: Casal num cadastro só com Grupo Familiar aparece como família na lista de clientes/.test(html));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes do casal como família (v587) passaram");
