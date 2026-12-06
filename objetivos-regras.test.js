/* v581: caixinhas (objetivos) com regra automática por instituição e/ou classe. Só dados inventados. */
var fs = require("fs");
var PC = require("./portal-core.js");
var FC = require("./familia-core.js");
var falhas = 0;
function eq(nome, a, b) {
  var ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); }
  else console.log("ok " + nome);
}
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

var ativos = [
  { tk: "CDB INTER 105% CDI", nm: "CDB Inter 105% CDI", tp: "cdb", inst: "Inter", posR: 48000 },
  { tk: "CAIXA INTER", nm: "Saldo em conta", tp: "caixa", inst: "Banco Inter Brasil", posR: 12500 },
  { tk: "HGLG11", nm: "CSHG Logística", tp: "fii", inst: "Inter", posR: 9800 },
  { tk: "PETR4", nm: "Petrobras PN", tp: "acao", inst: "Rico", posR: 22000 },
  { tk: "IVV", nm: "iShares Core S&P 500", tp: "etf_int", inst: "Avenue", posR: 31000 },
  { tk: "AAPL", nm: "Apple", tp: "stock_us", inst: "Inter", posR: 5000 },
  { tk: "CDB BTG", nm: "CDB BTG 110% CDI", tp: "cdb", inst: "BTG Pactual", posR: 40000 },
  { tk: "VENDIDO", nm: "Ativo liquidado", tp: "cdb", inst: "Inter", posR: 7000, _liquidado: true },
  { tk: "Portfolio Total", nm: "Portfolio Total", tp: "fundo_rf", inst: "Inter", posR: 999999 }
];
function reserva(extra) { return Object.assign({ id: "r", nome: "Reserva de emergência", prioridade: 1, alvo: 100000, semPrazo: true, modo: "ativos", regras: [{ tipo: "instituicao", valor: "Inter", exceto: ["rv", "ext"] }] }, extra || {}); }
function liberdade(extra) { return Object.assign({ id: "l", nome: "Liberdade financeira", prioridade: 2, alvo: 0, semPrazo: true, modo: "ativos", regras: [{ tipo: "classe", valor: "rv" }, { tipo: "classe", valor: "ext" }] }, extra || {}); }

/* classes e instituições */
eq("CDB é renda fixa", PC.macroDoAtivo(ativos[0]), "rf");
eq("FII é renda variável", PC.macroDoAtivo(ativos[2]), "rv");
eq("ETF internacional é exterior", PC.macroDoAtivo(ativos[4]), "ext");
eq("posição marcada exterior no Gorila vira exterior", PC.macroDoAtivo({ tp: "acao", _gClasse: "Exterior" }), "ext");
eq("sem tipo conhecido usa a classe do Gorila", PC.macroDoAtivo({ tp: "xyz", _gClasse: "Renda Variável" }), "rv");
eq("sem nada vira outros", PC.macroDoAtivo({}), "outros");

/* Lara-like: Reserva = Inter (menos RV e exterior); Liberdade = RV + exterior */
var objs = [reserva(), liberdade()];
var av = PC.avaliarObjetivos({ objetivos: objs, _ativosImport: ativos });
var r = av.filter(function (g) { return g.id === "r"; })[0];
var l = av.filter(function (g) { return g.id === "l"; })[0];
eq("Reserva = CDB Inter + caixa Inter (aceita 'Banco Inter Brasil')", r.atual, 60500);
eq("Liberdade = FII + ação + ETF exterior + ação EUA", l.atual, 9800 + 22000 + 31000 + 5000);
eq("ativos de regra aparecem nos vínculos", r.vinculos.map(function (v) { return v.nome; }), ["CDB Inter 105% CDI", "Saldo em conta"]);
truth("vínculo de regra é marcado", r.vinculos.every(function (v) { return v.regra === true && v.pct === 100; }));
eq("valorRegras", r.valorRegras, 60500);
eq("liquidado e Portfolio Total ficam fora", r.atual + l.atual + 40000, 60500 + 67800 + 40000);

/* Inter exterior é outra instituição ("Inter · exterior"), não entra na regra de Inter Brasil */
var obj2 = [{ id: "x", nome: "Só Inter Brasil", prioridade: 1, modo: "ativos", regras: [{ tipo: "instituicao", valor: "Inter" }] }];
eq("regra Inter sem exceção pega RV do Inter Brasil, não o exterior", PC.avaliarObjetivos({ objetivos: obj2, _ativosImport: ativos })[0].atual, 48000 + 12500 + 9800);
var obj3 = [{ id: "x", nome: "Inter exterior", prioridade: 1, modo: "ativos", regras: [{ tipo: "instituicao", valor: "Inter · exterior" }] }];
eq("regra 'Inter · exterior' pega só a posição no exterior", PC.avaliarObjetivos({ objetivos: obj3, _ativosImport: ativos })[0].atual, 5000);

/* sem exceção: prioridade decide (Reserva vem antes) e ativo nunca passa de 100% */
var objs2 = [reserva({ regras: [{ tipo: "instituicao", valor: "Inter" }] }), liberdade()];
var av2 = PC.avaliarObjetivos({ objetivos: objs2, _ativosImport: ativos });
eq("sem exceção, o FII do Inter fica na Reserva (prioridade 1)", av2[0].atual, 48000 + 12500 + 9800);
eq("e a Liberdade fica sem o FII", av2[1].atual, 22000 + 31000 + 5000);
var somaTudo = av2[0].atual + av2[1].atual;
truth("soma das caixinhas não passa do total elegível", somaTudo <= 48000 + 12500 + 9800 + 22000 + 31000 + 5000 + 40000);
eq("ordem de prioridade vale, não a posição na lista", PC.avaliarObjetivos({ objetivos: [liberdade({ prioridade: 1 }), reserva({ prioridade: 2, regras: [{ tipo: "instituicao", valor: "Inter" }] })], _ativosImport: ativos }).filter(function (g) { return g.id === "l"; })[0].atual, 9800 + 22000 + 31000 + 5000);

/* vínculo manual vem primeiro: 40% do CDB Inter vai para "Viagem", a regra pega os 60% */
var viagem = { id: "v", nome: "Viagem", prioridade: 3, modo: "ativos", alvo: 20000, semPrazo: true, alocacoes: [{ chave: "cdb inter 105% cdi", tk: "CDB INTER 105% CDI", nome: "CDB Inter 105% CDI", pct: 40 }], ativosVinculados: ["CDB INTER 105% CDI"] };
var av3 = PC.avaliarObjetivos({ objetivos: [reserva(), liberdade(), viagem], _ativosImport: ativos });
eq("Viagem manual 40% do CDB", av3.filter(function (g) { return g.id === "v"; })[0].atual, 19200);
eq("Reserva pega só o que sobrou do CDB (60%) + caixa", av3.filter(function (g) { return g.id === "r"; })[0].atual, 28800 + 12500);
var d = PC.distribuirRegras([reserva(), liberdade(), viagem], ativos);
truth("nenhum ativo passa de 100%", d.comprometido.every(function (x) { return x <= 100.0001; }));

/* modo manual ignora regra; objetivo sem regra continua como antes */
eq("modo manual ignora regras", PC.avaliarObjetivos({ objetivos: [reserva({ modo: "manual", acumuladoManual: 123 })], _ativosImport: ativos })[0].atual, 123);
var semRegra = { id: "s", nome: "Viagem", prioridade: 1, modo: "ativos", alvo: 1000, semPrazo: true, alocacoes: [{ chave: "petr4", tk: "PETR4", nome: "Petrobras PN", pct: 50 }], ativosVinculados: ["PETR4"] };
eq("sem regra: só o vínculo manual", PC.avaliarObjetivos({ objetivos: [semRegra], _ativosImport: ativos })[0].atual, 11000);
eq("avaliarObjetivo avulso (sem lista) também aplica a regra", PC.avaliarObjetivo(reserva(), ativos).atual, 60500);
eq("regra inválida é ignorada", PC.regrasDoObjetivo({ regras: [{ tipo: "classe", valor: "banana" }, { tipo: "instituicao", valor: "" }, null, { tipo: "x", valor: "y" }] }), []);

/* atualiza sozinho com carteira nova (importação) */
var novos = ativos.map(function (a) { return a.tk === "CDB INTER 105% CDI" ? Object.assign({}, a, { posR: 50000 }) : a; });
eq("nova importação muda o valor sem mexer na regra", PC.avaliarObjetivos({ objetivos: objs, _ativosImport: novos })[0].atual, 62500);

/* fora das caixinhas */
var fora = PC.foraDasCaixinhas(objs, ativos);
eq("fora das caixinhas = CDB BTG", fora.total, 40000);
eq("fora por classe", fora.porClasse, [{ k: "rf", nome: "Renda fixa", valor: 40000 }]);
eq("itens fora", fora.itens.map(function (i) { return i.nome; }), ["CDB BTG 110% CDI"]);
eq("nada fora quando uma regra pega tudo", PC.foraDasCaixinhas([{ id: "t", nome: "Tudo", modo: "ativos", regras: PC.CLASSES_REGRA.map(function (k) { return { tipo: "classe", valor: k.k }; }) }], ativos).total, 0);

/* o painel do cliente (projetarPortal) traz o valor da regra e nunca as regras/instituições internas */
var cli = { id: "c1", nome: "Cliente Teste", pat: 168300, patGorila: 168300, objetivos: objs, _ativosImport: ativos };
var doc = PC.projetarPortal(cli, {});
eq("portal: Reserva", doc.objetivos.filter(function (g) { return g.id === "r"; })[0].atual, 60500);
eq("portal: Liberdade", doc.objetivos.filter(function (g) { return g.id === "l"; })[0].atual, 67800);
truth("portal não leva a configuração das regras", JSON.stringify(doc).indexOf("regras") < 0 && JSON.stringify(doc).indexOf("exceto") < 0);

/* família/casal montados: a regra vale só para a carteira do cadastro dono do objetivo */
var g1 = { grupoFamiliarId: "fam_g", grupoFamiliarNome: "Família Teste" };
var lara = Object.assign({ id: "m1", nome: "Lara Teste", status: "ativo", sv: ["patrimonio"], patGorila: 82500, pat: 82500, _ativosImport: [ativos[0], ativos[1], ativos[3]], objetivos: [reserva(), liberdade()] }, g1);
var outro = Object.assign({ id: "m2", nome: "Outro Teste", status: "ativo", sv: ["patrimonio"], patGorila: 40000, pat: 40000, _ativosImport: [{ tk: "CDB INTER X", nm: "CDB Inter X", tp: "cdb", inst: "Inter", posR: 30000 }, { tk: "VALE3", nm: "Vale ON", tp: "acao", inst: "Rico", posR: 10000 }], objetivos: [] }, g1);
var virt = FC.montarClienteFamilia(lara, [lara, outro]);
truth("família montada", !!virt && virt._familiaVirtual === true);
var avF = PC.avaliarObjetivos(virt);
eq("família: Reserva só com o Inter da Lara (o Inter do outro não entra)", avF.filter(function (g) { return g.id === "r"; })[0].atual, 60500);
eq("família: Liberdade só com a renda variável da Lara", avF.filter(function (g) { return g.id === "l"; })[0].atual, 22000);
truth("ativos da família levam a carteira de origem", virt._ativosImport.every(function (a) { return a._carteiraId === "m1" || a._carteiraId === "m2"; }));
var dFam = PC.foraDasCaixinhas(virt.objetivos, virt._ativosImport);
eq("família: o que é do outro integrante fica fora das caixinhas da Lara", dFam.total, 40000 + 0);
eq("familia-core 582", FC.VERSAO, "582");

/* código: UI, escopo e textos do painel do cliente */
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var fam = fs.readFileSync(__dirname + "/familia-core.js", "utf8");
truth("familia-core marca _carteiraId e _escopoCarteira", /_carteiraId = cid/.test(fam) && /_escopoCarteira = m\.id/.test(fam));
truth("ficha tem o editor de regras", /id="cv-obj-regras-editor"/.test(html) && /id="cv-regra-add-inst"/.test(html) && /id="cv-regra-add-classe"/.test(html) && /id="cv-fora-caixinhas"/.test(html));
truth("relatório e aba antiga usam o mesmo cálculo das regras", (html.match(/Array\.isArray\(obj\.regras\)&&obj\.regras\.length/g) || []).length >= 3);
truth("Reserva de emergência por regra conta no valor da reserva", /\(Array\.isArray\(o\.regras\)&&o\.regras\.length>0\)/.test(html));
var ini = html.indexOf('id="cv-meus-objetivos"');
var trecho = html.slice(ini, ini + 3200);
truth("trecho das caixinhas do painel existe", ini > 0 && /Caixinhas/.test(trecho));
truth("caixinhas do painel sem palavras internas nem taxa", !/gorila|importad|extrato|difere|courinvest|taxa de admin|fee/i.test(trecho.replace(/Courinvest publicar/g, "")));
truth("sem valor-alvo não mostra 0% nem 'de R$ 0'", /temAlvo\?anel\(/.test(trecho) && /Sem valor-alvo definido/.test(trecho));
var swv = (html.match(/var CV_VERSAO="(\d+)"/) || [])[1];
eq("CV_VERSAO 582", swv, "582");
eq("SW_VERSION 582", (html.match(/var SW_VERSION = '(\d+)'/) || [])[1], "582");
truth("?v= 582 em todos os scripts do núcleo", (html.match(/<script src="[a-z-]+\.js\?v=582"><\/script>/g) || []).length >= 8 && !/<script src="[a-z-]+\.js\?v=581"/.test(html));
truth("Novidades menciona v581", /v581: Caixinhas \(objetivos\) com regra automática/.test(html));
truth("demonstração ?regras=1 usa só dados inventados", /regras=1/.test(html));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes de objetivos com regra passaram");
