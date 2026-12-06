/* v580: saldos em conta corrente (Meuvista) e alerta interno "Saldo parado". Só dados inventados. */
process.env.TZ = "America/Sao_Paulo";
var fs = require("fs");
var vm = require("vm");
var S = require("./saldos-core.js");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var falhas = 0;
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function eq(nome, a, b) { var ok = JSON.stringify(a) === JSON.stringify(b); truth(nome + (ok ? "" : " (" + JSON.stringify(a) + " != " + JSON.stringify(b) + ")"), ok); }

/* mesma regra de nome do Hub (trecho real do index.html) */
function trecho(ini, fim) { var i = html.indexOf(ini), f = html.indexOf(fim, i); if (i < 0 || f < 0) throw new Error("trecho não encontrado: " + ini); return html.slice(i, f); }
var ctx = { console: console };
vm.createContext(ctx);
vm.runInContext(trecho("/* ===== v578 IMPORT NOME E EFG START", "/* ===== v578 IMPORT NOME E EFG END") + "\nthis.bate=cvArquivoBateComFicha;", ctx);
var batem = function (nf, c) { return ctx.bate(nf, c); };

var CAB = S.COLUNAS.join(",");
function lin(d, fam, fid, inst, integ, tipo, saldo, ativo) {
  return [d + "T09:12-03:00", fam, fid, inst, "sim", integ, d + "T02:35-03:00", "", "Conta", "12345-6", tipo, saldo, ativo || "sim"].join(",");
}

/* ---- leitura do CSV ---- */
var csv = [CAB,
  lin("2026-12-03", "Ana Teste", "1", "Itaú", "Atualizado", "Conta Corrente", "7000.50"),
  lin("2026-12-03", "Ana Teste", "1", "Inter", "Desatualizado", "Conta Corrente", "2000.00"),
  lin("2026-12-03", "Ana Teste", "1", "Itaú", "Atualizado", "Cartão de Crédito", "-900.00"),
  lin("2026-12-03", "Ana Teste", "1", "XP", "Atualizado", "Poupança", "100.25"),
  lin("2026-12-03", "Ana Teste", "1", "Velha", "Atualizado", "Conta Corrente", "50.00", "nao"),
  '2026-12-03T09:12-03:00,"Bruno, o Teste",2,BTG,sim,Atualizado,2026-12-03T02:35-03:00,,"BTG ""Banking""",9-9,Conta Corrente,0.00,sim'
].join("\r\n");
var L = S.lerCSV("\uFEFF" + csv);
eq("sem erros", L.erros, []);
eq("só conta corrente e poupança ativas (cartão e inativa fora)", L.linhas.length, 5 - 1 + 0);
eq("data da coleta", L.data, "2026-12-03");
eq("aspas e vírgula no nome da família", L.linhas.filter(function (l) { return l.familiaId === "2"; })[0].familia, "Bruno, o Teste");
var G = S.agruparFamilias(L.linhas);
eq("duas famílias", G.length, 2);
eq("total só com Atualizado (7000,50 + 100,25)", G[0].total, 7100.75);
eq("Desatualizado fica à parte", G[0].totalVelho, 2000);
truth("CSV sem as colunas pede o arquivo certo", S.lerCSV("a,b\n1,2").erros.length === 1 && /não parece/.test(S.lerCSV("a,b\n1,2").erros[0]));
truth("arquivo vazio", S.lerCSV("").erros.length === 1);
truth("saldo inválido vira erro de linha, sem derrubar o resto", (function () { var r = S.lerCSV([CAB, lin("2026-12-03", "X Y", "3", "Itaú", "Atualizado", "Conta Corrente", "abc"), lin("2026-12-03", "X Y", "3", "Itaú", "Atualizado", "Conta Corrente", "10.00")].join("\n")); return r.erros.length === 1 && r.linhas.length === 1; })());
eq("número da conta só guarda os 4 últimos dígitos", L.linhas[0].fim, "3456");
truth("número completo não vai para o estado", JSON.stringify(G).indexOf("12345-6") < 0 && JSON.stringify(G).indexOf("123456") < 0);

/* ---- casamento família → cliente ---- */
var cls = [{ id: "c1", nome: "Ana Teste" }, { id: "c2", nome: "Bruno Souza" }, { id: "c3", nome: "Carla Souza" }, { id: "c4", nome: "Diego Lima" }];
var fam = function (nome, id) { return { familia: nome, familiaId: id, data: "2026-12-03", contas: [], total: 10, totalVelho: 0 }; };
var R1 = S.casarFamilias([fam("Ana Teste", "1")], cls, batem);
eq("nome igual casa", R1.casados.map(function (m) { return m.cliente.id; }), ["c1"]);
eq("acento e maiúscula", S.casarFamilias([fam("DIEGO LÍMA", "9")], cls, batem).casados.length, 1);
var R2 = S.casarFamilias([fam("Souza", "2")], cls, batem);
eq("sobrenome comum: ambíguo, não importa", [R2.casados.length, R2.ambiguos.length, R2.ambiguos[0].candidatos.length], [0, 1, 2]);
var R3 = S.casarFamilias([fam("Fulano Inexistente", "3")], cls, batem);
eq("sem cliente: lista, não importa", [R3.casados.length, R3.semCliente.length], [0, 1]);
eq("vínculo manual vence o nome", S.casarFamilias([fam("Souza", "2")], cls, batem, { "2": "c3" }).casados.map(function (m) { return [m.cliente.id, m.via]; }), [["c3", "vinculo"]]);
eq("vínculo para cliente que não existe mais é ignorado", S.casarFamilias([fam("Fulano Inexistente", "3")], cls, batem, { "3": "zzz" }).semCliente.length, 1);

/* ---- histórico e alerta ---- */
function reg(pontos, contas, coleta) {
  return { familia: "Ana Teste", familiaId: "1", coleta: coleta || pontos[pontos.length - 1][0], contas: contas || [{ inst: "Itaú", tp: "cc", desc: "", fim: "", saldo: pontos[pontos.length - 1][1], integ: "ok", ult: "" }], hist: pontos.map(function (p) { return { d: p[0], t: p[1], v: 0 }; }) };
}
var cfg = { limite: 5000, dias: 3 };
var HOJE = "2026-12-03";
var a = S.avaliarCliente(reg([["2026-12-01", 6000], ["2026-12-02", 6100], ["2026-12-03", 6200]]), cfg, HOJE);
eq("3 dias seguidos ≥ 5.000: alerta", [a.alerta, a.dias, a.valor], [true, 3, 6200]);
a = S.avaliarCliente(reg([["2026-12-02", 6100], ["2026-12-03", 6200]]), cfg, HOJE);
eq("2 dias: ainda não alerta", [a.alerta, a.dias], [false, 2]);
a = S.avaliarCliente(reg([["2026-12-01", 6000], ["2026-12-02", 900], ["2026-12-03", 6200]]), cfg, HOJE);
eq("caiu no meio: sequência recomeça", [a.alerta, a.dias], [false, 1]);
a = S.avaliarCliente(reg([["2026-11-30", 6000], ["2026-12-01", 6000], ["2026-12-03", 6200]]), cfg, HOJE);
eq("um dia sem coleta não quebra a sequência", [a.alerta, a.dias], [true, 4]);
a = S.avaliarCliente(reg([["2026-11-20", 6000], ["2026-12-03", 6200]]), cfg, HOJE);
eq("buraco grande quebra a sequência", [a.alerta, a.dias], [false, 1]);
a = S.avaliarCliente(reg([["2026-12-01", 4999.99], ["2026-12-02", 4999.99], ["2026-12-03", 4999.99]]), cfg, HOJE);
eq("abaixo do limite não alerta", a.alerta, false);
a = S.avaliarCliente(reg([["2026-12-01", 5000], ["2026-12-02", 5000], ["2026-12-03", 5000]]), cfg, HOJE);
eq("exatamente no limite alerta (≥)", a.alerta, true);
a = S.avaliarCliente(reg([["2026-11-25", 9000], ["2026-11-26", 9000], ["2026-11-27", 9000]]), cfg, HOJE);
eq("coleta velha demais: sem alerta, marca dados antigos", [a.alerta, a.dadosAntigos], [false, true]);
a = S.avaliarCliente(reg([["2026-12-01", 6000], ["2026-12-02", 6000], ["2026-12-03", 6000]]), { limite: 8000, dias: 3 }, HOJE);
eq("limite configurável", a.alerta, false);
a = S.avaliarCliente(reg([["2026-12-02", 6000], ["2026-12-03", 6000]]), { limite: 5000, dias: 2 }, HOJE);
eq("dias configuráveis", a.alerta, true);
a = S.avaliarCliente(reg([["2026-12-01", 6000]]), { limite: "abc", dias: 0 }, "2026-12-01");
eq("config inválida cai no padrão", [a.limite, a.diasMin], [5000, 3]);

/* Desatualizado: fora do valor, com aviso */
var r = reg([["2026-12-01", 800], ["2026-12-02", 800], ["2026-12-03", 800]], [{ inst: "Inter", tp: "cc", saldo: 9000, integ: "velho", ult: "2026-11-23" }, { inst: "BTG", tp: "cc", saldo: 800, integ: "ok", ult: "" }]);
a = S.avaliarCliente(r, cfg, HOJE);
eq("Desatualizado não entra no valor nem no alerta", [a.alerta, a.valor, a.totalVelho, a.desatualizadas], [false, 800, 9000, ["Inter"]]);
eq("instituições do alerta só as atualizadas", a.instituicoes.map(function (i) { return i.inst; }), ["BTG"]);

/* texto */
a = S.avaliarCliente(reg([["2026-12-01", 6000], ["2026-12-02", 6000], ["2026-12-03", 6000]], [{ inst: "Itaú", tp: "cc", saldo: 5000, integ: "ok" }, { inst: "Nubank", tp: "cc", saldo: 1000, integ: "ok" }]), cfg, HOJE);
truth("texto do alerta", /^Saldo parado: R\$\s6\.000,00 há 3 dias \(Itaú, Nubank\)$/.test(S.textoAlerta(a).replace(/\u00a0/g, " ")));

/* ---- mesclar ---- */
var cl1 = [{ id: "c1", nome: "Ana Teste" }];
var estado = S.estadoVazio();
for (var i = 1; i <= 3; i++) {
  var csvD = [CAB, lin("2026-12-0" + i, "Ana Teste", "1", "Itaú", "Atualizado", "Conta Corrente", "6000.00")].join("\n");
  var ld = S.lerCSV(csvD), cas = S.casarFamilias(S.agruparFamilias(ld.linhas), cl1, batem);
  estado = S.mesclar(estado, cas.casados, ld.data);
}
eq("3 coletas = 3 pontos", estado.clientes.c1.hist.length, 3);
var ant = JSON.stringify(estado);
var lr = S.lerCSV([CAB, lin("2026-12-03", "Ana Teste", "1", "Itaú", "Atualizado", "Conta Corrente", "6500.00")].join("\n"));
var e2 = S.mesclar(estado, S.casarFamilias(S.agruparFamilias(lr.linhas), cl1, batem).casados, lr.data);
eq("reimportar o mesmo dia troca o ponto (não duplica)", [e2.clientes.c1.hist.length, e2.clientes.c1.hist[2].t], [3, 6500]);
eq("mesclar não altera o estado recebido", JSON.stringify(estado), ant);
var av = S.avaliarTodos(estado, "2026-12-03");
eq("avaliarTodos: alerta com 3 dias", [av[0].cid, av[0].alerta, av[0].dias], ["c1", true, 3]);
/* arquivo antigo reimportado não troca as contas atuais */
var lo = S.lerCSV([CAB, lin("2026-11-20", "Ana Teste", "1", "Itaú", "Atualizado", "Conta Corrente", "1.00")].join("\n"));
var e3 = S.mesclar(estado, S.casarFamilias(S.agruparFamilias(lo.linhas), cl1, batem).casados, lo.data);
eq("arquivo antigo entra no histórico mas não troca o saldo atual", [e3.clientes.c1.coleta, e3.clientes.c1.contas[0].saldo, e3.clientes.c1.hist[0].d], ["2026-12-03", 6000, "2026-11-20"]);
/* vínculo manual guarda o alias */
var g9 = fam("Souza", "2"); g9.contas = [{ inst: "Itaú", tp: "cc", saldo: 10, integ: "ok", ult: "" }];
var e4 = S.mesclar(S.estadoVazio(), [{ grupo: g9, cliente: cls[2], via: "vinculo" }], "2026-12-03");
eq("vínculo manual fica guardado para os próximos arquivos", e4.aliases, { "2": "c3" });
/* histórico limitado e documento pequeno */
var big = S.estadoVazio(), pts = [];
for (var k = 0; k < 120; k++) { var dd = new Date(Date.UTC(2026, 0, 1 + k)).toISOString().slice(0, 10); big = S.mesclar(big, [{ grupo: Object.assign(fam("Ana Teste", "1"), { data: dd, contas: [{ inst: "Itaú", tp: "cc", saldo: 1, integ: "ok", ult: "" }] }), cliente: cls[0], via: "nome" }], dd); }
eq("histórico limitado a " + S.HIST_MAX + " dias", big.clientes.c1.hist.length, S.HIST_MAX);
var muitos = S.estadoVazio();
for (var q = 0; q < 300; q++) { var cc = { id: "x" + q, nome: "Cliente " + q }; muitos = S.mesclar(muitos, [{ grupo: Object.assign(fam("Cliente " + q, "f" + q), { contas: [1, 2, 3, 4, 5, 6].map(function (n) { return { inst: "Instituição longa " + n, tp: "cc", desc: "Conta corrente principal", fim: "1234", saldo: 12345.67, integ: "ok", ult: "2026-12-03" }; }) }), cliente: cc, via: "nome" }], "2026-12-03"); }
truth("300 clientes cabem folgados no teto de 1 MiB", JSON.stringify(muitos).length < 900000);

/* ---- só interno: nada de saldo no Painel do Cliente, relatório ou PDF ---- */
var portal = fs.readFileSync(__dirname + "/portal-core.js", "utf8");
truth("portal-core.js (Painel do Cliente) não conhece saldos", !/saldos?_cc|SaldosCore|saldo parado/i.test(portal));
var cliHtml = fs.readFileSync(__dirname + "/client-portal.html", "utf8");
truth("client-portal.html não conhece saldos em conta", !/saldos_cc|SaldosCore|Saldo parado/i.test(cliHtml));
var fora = html.slice(0, html.indexOf("/* ===== v580 SALDOS EM CONTA START")) + html.slice(html.indexOf("/* ===== v580 SALDOS EM CONTA END"));
var usos = fora.split("\n").filter(function (l) { return /SaldosCore|cvSaldos|useSaldosCC|SaldosFichaCard|SaldosView|saldosCC/.test(l); });
var permitido = [/var sp=cvSaldosAlertas\(saldosCC/, /v580: \?saldos=1/, /^\s*if\(\/\[\?&\]saldos=1/, /^\s*var sd/, /^\s*window\._cvPreviewSaldos/, /^\s*var sdCas=/, /^\s*sdEst=/, /^\s*var sdLido/, /^\s*var sdEst/, /^\s*const saldosCC=useSaldosCC/, /cvSaldosAlertas\(saldosCC/, /<SaldosFichaCard c=\{c\}\/>/, /pg==="saldos" && <SaldosView/, /saldos-core\.js/, /\/\* ===== v580 SALDOS EM CONTA END/];
var estranhos = usos.filter(function (l) { return !permitido.some(function (re) { return re.test(l); }); });
eq("saldos só aparecem no Dashboard, na ficha, na página própria e na pré-visualização (nunca no relatório/PDF/portal)", estranhos, []);
truth("o documento principal não carrega saldos (documento próprio saldos_cc)", html.indexOf('doc("saldos_cc")') > 0 && !/c\.saldosCC|cp\.saldos/.test(html));
truth("saldos-core.js carregado no index.html", /<script src="saldos-core\.js\?v=582"><\/script>/.test(html));
truth("página, cartão da ficha e alerta do Dashboard ligados", /pg==="saldos" && <SaldosView/.test(html) && /<SaldosFichaCard c=\{c\}\/>/.test(html) && /cvSaldosAlertas\(saldosCC\.estado,clAtivos\)/.test(html));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes de saldos passaram");
