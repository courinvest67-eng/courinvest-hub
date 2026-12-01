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
var demo = html.slice(html.indexOf("?famdemo=1"), html.indexOf("cl:[ana,", html.indexOf("?famdemo=1")));
var nomesDemo = Array.from(demo.matchAll(/nome:"([^"]+)"/g)).map(function (m) { return m[1]; });
eq("demonstração só com nomes inventados", nomesDemo.length > 0 && nomesDemo.every(function (n) { return /^(Roberto Moreira|Renata Moreira|RM Participações Ltda|Jonas e Clara Teixeira|Clara Teixeira|Jonas Teixeira|Tiago Duarte|Bianca Lemos|Caio e Luana Prado|Luana Prado)$/.test(n); }), true);

/* v568 — regressão: relatório da família somava errado quando os integrantes tinham o MESMO ativo
   (Tesouro, saldo em conta, FII…): a lista juntada sobrescrevia pelo ticker e ficava só um valor. */
var ativosCasal = function (pref, total, n, comuns) {
  var arr = [], k, cada = Math.round(total / n * 100) / 100, acum = 0;
  for (k = 0; k < n; k++) {
    var v = k === n - 1 ? Math.round((total - acum) * 100) / 100 : cada; acum += v;
    arr.push({ tk: k < comuns ? "COMUM " + k : pref + " " + k, tp: "cdb", inst: "XP Investimentos", qtd: 1, pm: v * 0.97, pa: v, posR: v, _gRentPct: 0.01, _gRentRs: v * 0.01 });
  }
  return arr;
};
var casal = [
  { id: "t1", nome: "Tiago Duarte", status: "ativo", sv: ["patrimonio"], grupoFamiliarId: "t1_g", grupoFamiliarNome: "Família Bianca&Tiago", pat: 184250.40, patGorila: 184250.40, _ativosImport: ativosCasal("TIAGO", 184250.40, 23, 11), _gorilaRent: { periods: [{ p: "No mês", rent: 0.009 }], dataFim: "2026-11-30" } },
  { id: "b1", nome: "Bianca Lemos", status: "ativo", sv: ["patrimonio"], grupoFamiliarId: "t1_g", grupoFamiliarNome: "Família Bianca&Tiago", pat: 207318.60, patGorila: 207318.60, _ativosImport: ativosCasal("BIANCA", 207318.60, 18, 11), _gorilaRent: { periods: [{ p: "No mês", rent: 0.0104 }], dataFim: "2026-11-30" } }
];
var vc = F.montarClienteFamilia(casal[0], casal);
var somaPos = function (arr) { return Math.round(arr.reduce(function (s, a) { return s + (+a.posR || 0); }, 0) * 100) / 100; };
eq("família sem principal marcado: o maior é o principal", vc.id, "b1");
eq("família: patrimônio somado", Math.round(vc.patGorila * 100) / 100, 391569);
eq("família: 41 ativos juntados", vc._ativosImport.length, 41);
var juntos = F.somarAtivosIguais(vc._ativosImport);
eq("ativos iguais viram uma linha (41 − 11 em comum)", juntos.length, 30);
eq("ativos iguais: soma das posições = soma das carteiras", somaPos(juntos), 391569);
eq("ativo em comum: dos dois", juntos.filter(function (a) { return a.tk === "COMUM 0"; })[0]._titular, "Tiago Duarte + Bianca Lemos");
eq("ativo em comum: quantidade somada", juntos.filter(function (a) { return a.tk === "COMUM 0"; })[0].qtd, 2);
eq("moeda misturada não junta", F.somarAtivosIguais([{ tk: "M", posR: 3 }, { tk: "M", qtd: 1, pa: 4 }]).length, 2);
/* A ficha (CD) monta a carteira do relatório em ativosBase — roda o trecho real do index.html com o cliente virtual */
var iAB = html.indexOf("const ativosBase=(function(){"), fAB = html.indexOf("})();", iAB);
eq("index.html: ativosBase encontrado", iAB > 0 && fAB > iAB, true);
var srcAB = html.slice(iAB + "const ativosBase=".length, fAB + 4);
eq("index.html: ativosBase não sobrescreve mais pelo ticker", /t\.forEach\(function\(a\)\{map\[a\.tk\]=Object\.assign\(\{\},a\);\}\)/.test(srcAB), false);
var rodaAB = new Function("c", "viewCasal", "window", "return " + srcAB);
eq("relatório da família (ativosBase): patrimônio = soma dos dois", somaPos(rodaAB(vc, "consolidado", { FamiliaCore: F })), 391569);
eq("relatório da família (ativosBase, sem FamiliaCore): patrimônio = soma dos dois", somaPos(rodaAB(vc, "consolidado", {})), 391569);
var casalAntigo = { tipoCli: "casal", _ativosImport: [{ tk: "X", posR: 10 }, { tk: "X", posR: 5 }], conjuge: { _ativosImport: [{ tk: "X", posR: 1 }, { tk: "Y", posR: 2 }] } };
eq("casal (consolidado): repetidos somam", somaPos(rodaAB(casalAntigo, "consolidado", { FamiliaCore: F })), 18);
eq("casal (só titular): intacto", somaPos(rodaAB(casalAntigo, "titular", { FamiliaCore: F })), 15);

/* v568 — casal num cadastro só (titular + cônjuge): mesmo relatório da família, tudo somado */
var casalUm = { id: "cl1", nome: "Caio e Luana Prado", status: "ativo", sv: ["patrimonio"], pat: 248410.55, patGorila: 248410.55,
  _ativosImport: ativosCasal("CAIO", 248410.55, 12, 4), _gorilaRent: { periods: [{ p: "Periodo", rent: 0.0087 }, { p: "Último Mês", rent: 0.0087, ipca: 0.0033 }], resultado: 2161.2, dataFim: "2026-11-30" },
  patHistorico: [{ ym: "2026-10", pat: 240000 }, { ym: "2026-11", pat: 248410.55 }], _gorila12mPerf: { periods: [{ p: "12m", rent: 0.1 }] },
  conjuge: { nome: "Luana Prado", patGorila: 131377.2, _ativosImport: ativosCasal("LUANA", 131377.2, 9, 4), _gorilaRent: { periods: [{ p: "Periodo", rent: 0.0112 }, { p: "Último Mês", rent: 0.0112, ipca: 0.0033 }], resultado: 1471.4, dataFim: "2026-11-30" } } };
var vk = F.montarClienteCasal(casalUm);
eq("casal: vira cliente do relatório (mesmo id)", [vk.id, vk._familiaVirtual, vk._familia.casal, vk.conjuge], ["cl1", true, true, null]);
eq("casal: patrimônio = titular + cônjuge", Math.round(vk.patGorila * 100) / 100, 379787.75);
eq("casal: quadro por titular", vk._familia.membros.map(function (m) { return [m.nome, Math.round(m.pct * 1000) / 10]; }), [["Caio Prado", 65.4], ["Luana Prado", 34.6]]);
eq("casal: ativos dos dois (12 + 9)", vk._ativosImport.length, 21);
eq("casal: ativos iguais somados (21 − 4)", F.somarAtivosIguais(vk._ativosImport).length, 17);
eq("casal (ativosBase): patrimônio = soma dos dois", somaPos(rodaAB(vk, "consolidado", { FamiliaCore: F })), 379787.75);
var rmC = vk._gorilaRent.periods.filter(function (x) { return x.p === "Último Mês"; })[0].rent;
eq("casal: rentabilidade do mês ponderada pelo patrimônio", Math.round(rmC * 1e6) / 1e6, Math.round((0.0087 * 248410.55 + 0.0112 * 131377.2) / 379787.75 * 1e6) / 1e6);
eq("casal: ganho do mês = soma dos resultados", Math.round(vk._gorilaRent.resultado * 100) / 100, 3632.6);
eq("casal: histórico de um só não entra", [vk.patHistorico.length, vk._gorila12mPerf], [0, undefined]);
eq("casal: nome do titular sai do nome do casal", F.carteiras({ id: "d", nome: "Davi e Marta", conjuge: { nome: "Marta Brito", patGorila: 1 } }).map(function (u) { return u.nome; }), ["Davi", "Marta Brito"]);
eq("sem cônjuge com carteira não é casal", F.montarClienteCasal({ id: "x", nome: "Solo", _ativosImport: [{ tk: "A", posR: 1 }] }), null);
eq("casal: cônjuge sem resultado em R$ entra estimado", Math.round(F.montarClienteCasal(Object.assign({}, casalUm, { conjuge: Object.assign({}, casalUm.conjuge, { _gorilaRent: { periods: [{ p: "Último Mês", rent: 0.01 }] } }) }))._gorilaRent.resultado * 100) / 100, Math.round((2161.2 + 1313.772) * 100) / 100);
/* família em que um integrante tem cônjuge: o cônjuge vira uma linha própria e entra na rentabilidade com o patrimônio dele */
var famConj = [Object.assign({}, casal[0], { conjuge: { nome: "Cônjuge Teste", patGorila: 100000, _ativosImport: [{ tk: "COMUM 0", posR: 100000, qtd: 1 }], _gorilaRent: { periods: [{ p: "No mês", rent: 0.02 }], resultado: 2000 } } }), casal[1]];
var vfc = F.montarClienteFamilia(famConj[0], famConj);
eq("família com cônjuge: 3 carteiras no quadro", vfc._familia.membros.length, 3);
eq("família com cônjuge: patrimônio somado", Math.round(vfc.patGorila * 100) / 100, 491569);
eq("família com cônjuge (ativosBase): soma bate", somaPos(rodaAB(vfc, "consolidado", { FamiliaCore: F })), 491569);
var hFam = [Object.assign({}, casal[0], { patHistorico: [{ ym: "2026-10", pat: 1 }, { ym: "2026-11", pat: 2 }] }), Object.assign({}, casal[1], { patHistorico: [{ ym: "2026-09", pat: 5 }, { ym: "2026-10", pat: 10 }, { ym: "2026-11", pat: 20 }] })];
eq("família: histórico somado só nos meses de todos", F.montarClienteFamilia(hFam[0], hFam).patHistorico.map(function (h) { return [h.ym, h.pat]; }), [["2026-10", 11], ["2026-11", 22]]);
eq("index.html: relatório usa cvClienteRelatorio (família ou casal)", (html.match(/cvClienteRelatorio\(c\)/g) || []).length >= 2 && /montarClienteCasal\(c\)\|\|c/.test(html), true);
/* v569 — o Resumo (Patrimônio, ganho do mês, rentabilidade) tem que bater com o quadro "Patrimônio por Integrante".
   Caso real (dados inventados aqui): o patrimônio de cada integrante veio do extrato novo, mas a lista de ativos de um
   deles ainda tinha um ativo de uma importação anterior (soma ≠ patrimônio), e o resultado em R$ de outro era antigo. */
function gr569(rent, res) { return { periods: [{ p: "Periodo", rent: rent }, { p: "Último Mês", rent: rent, ipca: 0.0034 }], resultado: res, dataIni: "2026-11-01", dataFim: "2026-11-30" }; }
var fam569 = [
  { id: "f1", nome: "Rita Campos", status: "ativo", sv: ["patrimonio"], grupoFamiliarId: "f1_g", grupoFamiliarNome: "Família Campos", pat: 210000.5, patGorila: 210000.5,
    _ativosImport: ativosCasal("RITA", 210000.5, 15, 5).concat([{ tk: "RITA VELHO", nm: "Ativo que já saiu da carteira", posR: 1250.3, qtd: 1, pa: 1250.3, tp: "cdb" }]), _gorilaRent: gr569(0.0096, 2010.4) },
  { id: "f2", nome: "Otto Campos", status: "ativo", sv: ["patrimonio"], grupoFamiliarId: "f1_g", grupoFamiliarNome: "Família Campos", pat: 170500.25, patGorila: 170500.25,
    _ativosImport: ativosCasal("OTTO", 170500.25 - 512.3, 20, 5), _gorilaRent: gr569(0.0123, 0) }
];
var v569 = F.montarClienteFamilia(fam569[0], fam569);
var tot569 = v569._familia.membros.reduce(function (s, m) { return s + m.pat; }, 0);
eq("v569: total da família = soma dos patrimônios", Math.round(tot569 * 100) / 100, 380500.75);
eq("v569: card Patrimônio (ativosBase) = total da família", somaPos(rodaAB(v569, "consolidado", { FamiliaCore: F })), 380500.75);
eq("v569: cada carteira soma o próprio patrimônio", fam569.map(function (m) { var nm = m.nome; return Math.round(v569._ativosImport.filter(function (a) { return a._titular === nm; }).reduce(function (s, a) { return s + a.posR; }, 0) * 100) / 100; }), [210000.5, 170500.25]);
eq("v569: diferença encontrada fica registrada", v569._familia.membros.map(function (m) { return m.ajusteAtivos; }), [-1250.3, 512.3]);
var gm569 = v569._familia.membros.map(function (m) { return m.ganhoMes; });
eq("v569: ganho de cada integrante (resultado; sem resultado = pat × rent)", gm569.map(function (x) { return Math.round(x * 100) / 100; }), [2010.4, Math.round(170500.25 * 0.0123 * 100) / 100]);
eq("v569: ganho do mês = soma dos ganhos dos integrantes", Math.round(v569._gorilaRent.resultado * 100) / 100, Math.round((gm569[0] + gm569[1]) * 100) / 100);
eq("v569: rentabilidade do mês = média ponderada dos integrantes", Math.round(F.rentMesDe(v569._gorilaRent) * 1e8), Math.round((0.0096 * 210000.5 + 0.0123 * 170500.25) / 380500.75 * 1e8));
/* nenhum integrante com resultado em R$: o ganho ainda é a soma pat × rent (antes caía na estimativa pelo total da lista de ativos) */
var semRes = fam569.map(function (m) { return Object.assign({}, m, { _gorilaRent: gr569(m.id === "f1" ? 0.0096 : 0.0123, 0) }); });
var vSR = F.montarClienteFamilia(semRes[0], semRes);
eq("v569: sem resultado em R$ → ganho = soma pat × rent", Math.round(vSR._gorilaRent.resultado * 100) / 100, Math.round((210000.5 * 0.0096 + 170500.25 * 0.0123) * 100) / 100);
/* casal num cadastro só com a mesma inconsistência */
var casal569 = Object.assign({}, fam569[0], { id: "c569", nome: "Rita e Otto Campos", grupoFamiliarId: undefined, conjuge: { nome: "Otto Campos", patGorila: 170500.25, _ativosImport: fam569[1]._ativosImport, _gorilaRent: gr569(0.0123, 1500) } });
var vc569 = F.montarClienteCasal(casal569);
eq("v569 casal: card = total do casal", somaPos(rodaAB(vc569, "consolidado", { FamiliaCore: F })), 380500.75);
eq("v569 casal: ganho = soma dos dois", Math.round(vc569._gorilaRent.resultado * 100) / 100, 3510.4);
/* lista que já bate com o patrimônio fica intacta */
var ok569 = F.conciliarAtivos([{ tk: "A", posR: 100 }, { tk: "B", posR: 50.5 }], 150.5);
eq("v569: lista certa não é mexida", [ok569.ajustado, ok569.ativos[0].posR, ok569.ativos[1].posR], [false, 100, 50.5]);
eq("v569: ativo sem posição em R$ (ex.: dólar) → não ajusta", F.conciliarAtivos([{ tk: "A", posR: 100 }, { tk: "US", qtd: 2, pa: 10 }], 300).ajustado, false);
/* "📥 Gorila" da ficha: extrato completo substitui a lista e atualiza a rentabilidade (não junta com a lista velha) */
eq("v569 index.html: 📥 Gorila da ficha substitui a lista e atualiza _gorilaRent", /_extratoCompleto=!!\(isExcel&&patBruto>0&&headerRow>=0\)/.test(html) && /_gorilaRent:_grNovo\|\|null/.test(html) && /var cvGorilaRentDoAoa=function\(aoa,pv\)/.test(html), true);
eq("v569 index.html: quadro por integrante mostra o ganho de cada um", /Ganho no mês<\/th>/.test(html) && /m\.ganhoMes/.test(html), true);
if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); } else console.log("tudo ok");
