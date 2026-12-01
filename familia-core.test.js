/* Teste das famílias como um cliente só (v567). Só dados inventados. */
var F = require("./familia-core.js");
var falhas = 0;
function eq(nome, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }
var cl = [
  { id: "a", nome: "Ana Teste" },
  { id: "p1", nome: "Paulo Silvva", grupoFamiliarId: "p1_g", grupoFamiliarNome: "Família Silva" },
  { id: "p2", nome: "Marianna Silva", grupoFamiliarId: "p1_g", grupoFamiliarNome: "Família Silva" },
  { id: "p3", nome: "PMS Participações", grupoFamiliarId: "p1_g", grupoFamiliarNome: "Família Silva" },
  { id: "b", nome: "Bruno Teste" }
];
eq("contagem: família conta 1", F.contarClientes(cl), 3);
eq("membros", F.membros(cl[2], cl).map(function (c) { return c.id; }), ["p1", "p2", "p3"]);
eq("membros sem família", F.membros(cl[0], cl).map(function (c) { return c.id; }), ["a"]);
function L(c, o) { var l = { c: c, gp: true, tipos: ["GP"], pat: 0, fee: 0, rend: null, dados: { iso: "2026-11-30", status: "ok" }, semInter: false, nVenc: 0, acao: null, nAcoes: 0 }; for (var k in o) l[k] = o[k]; return l; }
var linhas = [
  L(cl[0], { pat: 100 }),
  L(cl[1], { pat: 300, rend: { v: 1, gorila: true }, dados: { iso: "2026-11-24", status: "ok", fonte: "Gorila" }, nVenc: 1 }),
  L(cl[2], { pat: 100, rend: { v: 2, gorila: true }, dados: { iso: "2026-11-26", status: "ok", fonte: "Gorila" }, semInter: true }),
  L(cl[3], { pat: 600, rend: { v: 0.5, gorila: true }, dados: { iso: "2026-10-10", status: "amber", fonte: "Gorila" }, acao: { ic: "x", ti: "Atualizar" }, nAcoes: 1 }),
  L(cl[4], { gp: false, tipos: ["GF"], fee: 900, dados: { status: "na" } })
];
var g = F.agruparLinhas(linhas);
eq("linhas agrupadas", g.length, 3);
var fam = g[1];
eq("nome da família", fam.c.nome, "Família Silva");
eq("patrimônio somado (sem duplicar)", fam.pat, 1000);
eq("total geral igual antes e depois", g.reduce(function (s, l) { return s + (l.gp ? l.pat : 0); }, 0), linhas.reduce(function (s, l) { return s + (l.gp ? l.pat : 0); }, 0));
eq("rentabilidade ponderada", Math.round(fam.rend.v * 1000) / 1000, Math.round(((1 * 300 + 2 * 100 + 0.5 * 600) / 1000) * 1000) / 1000);
eq("dados até = o mais atrasado", [fam.dados.iso, fam.dados.status], ["2026-10-10", "amber"]);
eq("vencimentos somados", fam.nVenc, 1);
eq("sem interação só se todos", fam.semInter, false);
eq("próxima ação herdada", fam.acao.ti, "Atualizar");
eq("integrantes por patrimônio", fam.fam.membros.map(function (l) { return l.c.id; }), ["p3", "p1", "p2"]);
eq("1 integrante na lista não vira família", F.agruparLinhas([linhas[2]]).length === 1 && !F.agruparLinhas([linhas[2]])[0].fam, true);
var dOk = F.dadosFamilia([L(cl[1], { dados: { iso: "2026-11-24", status: "ok" } }), L(cl[2], { dados: { iso: "2026-11-10", status: "ok" } })]);
eq("dados até ok = data mais antiga", dOk.iso, "2026-11-10");
eq("primeiro nome solto", [F.primeiroNome("Marianna Pereirra"), F.primeiroNome("Mariana Pereira"), F.primeiroNome("Éric")], ["mariana", "mariana", "eric"]);
eq("casar titulares com integrantes", F.casarTitulares([{ nome: "MARIANA SILVA" }, { nome: "Paulo Silva" }, { nome: "PMS PARTICIPACOES LTDA" }, { nome: "Zé" }], cl.slice(1, 4)), { "MARIANA SILVA": "p2", "Paulo Silva": "p1", "PMS PARTICIPACOES LTDA": "p3" });
var fs = require("fs"), html = fs.readFileSync(__dirname + "/index.html", "utf8");
eq("index.html carrega familia-core.js", html.indexOf('<script src="familia-core.js"></script>') >= 0, true);
var demo = html.slice(html.indexOf("?famdemo=1"), html.indexOf("?famdemo=1") + 4000);
var nomesDemo = Array.from(demo.matchAll(/nome:"([^"]+)"/g)).map(function (m) { return m[1]; });
eq("demonstração só com nomes inventados", nomesDemo.length > 0 && nomesDemo.every(function (n) { return /^(Roberto Moreira|Renata Moreira|RM Participações Ltda|Jonas e Clara Teixeira|Clara Teixeira|Jonas Teixeira)$/.test(n); }), true);
if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); } else console.log("tudo ok");
