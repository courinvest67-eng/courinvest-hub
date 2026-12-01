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

/* v567b — taxa somada, relatório e painel da família */
var gr = function (fim, rent, res) { return { periods: [{ p: "No mês", rent: rent, cdi: 0.009 }], dataIni: "2026-11-01", dataFim: fim, resultado: res, importedAt: 1 }; };
var fam = [
  { id: "f1", nome: "Paulo Silva", status: "ativo", sv: ["patrimonio"], patGorila: 1000000, grupoFamiliarId: "g", grupoFamiliarNome: "Família Silva", email: "p@example.com", _ativosImport: [{ tk: "CDB X", posR: 1000000 }], _gorilaRent: gr("2026-11-24", 0.01, 10000), particularidades: { relatorios: { "2026-11": { aprovado: true } } } },
  { id: "f2", nome: "Mariana Silva", status: "ativo", sv: ["patrimonio"], patGorila: 3000000, grupoFamiliarId: "g", grupoFamiliarNome: "Família Silva", _ativosImport: [{ tk: "CDB X", posR: 3000000 }], _gorilaRent: gr("2026-11-10", 0.02, 60000) },
  { id: "f3", nome: "Ex Integrante", status: "encerrado", sv: ["patrimonio"], patGorila: 999, grupoFamiliarId: "g" },
  { id: "s1", nome: "Solo", status: "ativo", sv: ["patrimonio"], patGorila: 5 }
];
eq("família ativa (encerrado não conta)", F.membrosAtivos(fam[0], fam).map(function (m) { return m.id; }), ["f1", "f2"]);
eq("principal = maior patrimônio", F.principal(F.membrosAtivos(fam[0], fam)).id, "f2");
eq("principal marcado vence", F.principal([fam[0], Object.assign({}, fam[1])].map(function (m, i) { return i === 0 ? Object.assign({}, m, { grupoFamiliarPrincipal: true }) : m; })).id, "f1");
var r = F.ratear(5000, [1000000, 3000000]);
eq("rateio proporcional", r.map(function (x) { return x.valor; }), [1250, 3750]);
var r3 = F.ratear(100, [1, 1, 1]);
eq("rateio fecha no centavo", Math.round(r3.reduce(function (s, x) { return s + x.valor; }, 0) * 100), 10000);
var v = F.montarClienteFamilia(fam[1], fam);
eq("virtual: id do principal", v.id, "f2");
eq("virtual: nome da família", v.nome, "Família Silva");
eq("virtual: patrimônio somado", v.patGorila, 4000000);
eq("virtual: ativos de todos, com titular", v._ativosImport.map(function (a) { return a._titular; }), ["Paulo Silva", "Mariana Silva"]);
eq("virtual: rentabilidade ponderada", Math.round(v._gorilaRent.periods[0].rent * 1e6) / 1e6, Math.round(((0.01 * 1e6 + 0.02 * 3e6) / 4e6) * 1e6) / 1e6);
eq("virtual: resultado somado", v._gorilaRent.resultado, 70000);
eq("virtual: dados até = mais antigo", v._gorilaRent.dataFim, "2026-11-10");
eq("virtual: integrantes na capa", v.integrantes.map(function (i) { return i.nome; }), ["Mariana Silva", "Paulo Silva"]);
eq("virtual: sem cônjuge, tipo família", [v.conjuge, v.tipoCli, v._familiaVirtual], [null, "familia", true]);
eq("virtual: parte de cada um", v._familia.membros.map(function (m) { return [m.id, m.pct]; }), [["f1", 0.25], ["f2", 0.75]]);
eq("virtual: não mexe no cadastro", fam[1].patGorila, 3000000);
eq("virtual de virtual = null", F.montarClienteFamilia(v, fam), null);
eq("sozinho não é família", F.montarClienteFamilia(fam[3], fam), null);
var lista = F.colapsarParaRelatorio([fam[0], fam[1], fam[3]], fam);
eq("relatórios: 1 por família", lista.map(function (c) { return c.id + (c._familiaVirtual ? "*" : ""); }), ["f2*", "s1"]);
var fs = require("fs"), html = fs.readFileSync(__dirname + "/index.html", "utf8");
eq("index.html carrega familia-core.js", html.indexOf('<script src="familia-core.js"></script>') >= 0, true);
var demo = html.slice(html.indexOf("?famdemo=1"), html.indexOf("?famdemo=1") + 4000);
var nomesDemo = Array.from(demo.matchAll(/nome:"([^"]+)"/g)).map(function (m) { return m[1]; });
eq("demonstração só com nomes inventados", nomesDemo.length > 0 && nomesDemo.every(function (n) { return /^(Roberto Moreira|Renata Moreira|RM Participações Ltda|Jonas e Clara Teixeira|Clara Teixeira|Jonas Teixeira)$/.test(n); }), true);
if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); } else console.log("tudo ok");
