/* v582: detalhamento das caixinhas no Painel do Cliente. Só dados inventados. */
var fs = require("fs");
var PC = require("./portal-core.js");
var FC = require("./familia-core.js");
var falhas = 0;
function eq(nome, a, b) { var ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function soma(l) { return Math.round(l.reduce(function (t, x) { return t + x.valor; }, 0) * 100) / 100; }

var ativos = [
  { tk: "CDB INTER 105% CDI", nm: "CDB Inter 105% CDI", tp: "cdb", inst: "Inter", posR: 48000 },
  { tk: "CAIXA INTER", nm: "Saldo em conta", tp: "caixa", inst: "Inter", posR: 12500 },
  { tk: "HGLG11", nm: "CSHG Logística", tp: "fii", inst: "Inter", posR: 9800 },
  { tk: "PETR4", nm: "Petrobras PN", tp: "acao", inst: "Rico", posR: 22000 },
  { tk: "IVV", nm: "iShares Core S&P 500", tp: "etf_int", inst: "Avenue", posR: 31000 },
  { tk: "CDB BTG", nm: "CDB BTG 110% CDI", tp: "cdb", inst: "BTG Pactual", posR: 40000 }
];
var reserva = { id: "r", nome: "Reserva de emergência", prioridade: 1, alvo: 100000, semPrazo: true, modo: "ativos", regras: [{ tipo: "instituicao", valor: "Inter", exceto: ["rv", "ext"] }] };
var liberdade = { id: "l", nome: "Liberdade financeira", prioridade: 2, alvo: 0, semPrazo: true, modo: "ativos", regras: [{ tipo: "classe", valor: "rv" }, { tipo: "classe", valor: "ext" }] };
var viagem = { id: "v", nome: "Viagem", prioridade: 3, modo: "ativos", alvo: 20000, semPrazo: true, alocacoes: [{ chave: "cdb btg", tk: "CDB BTG", nome: "CDB BTG 110% CDI", pct: 40 }, { chave: "petr4", tk: "PETR4", nome: "Petrobras PN", pct: 50 }], ativosVinculados: ["CDB BTG", "PETR4"] };
var manual = { id: "m", nome: "Aposentadoria", prioridade: 4, modo: "manual", acumuladoManual: 5000, alvo: 9000, semPrazo: true };
var cli = { id: "c1", nome: "Cliente Teste", pat: 163300, patGorila: 163300, objetivos: [reserva, liberdade, viagem, manual], _ativosImport: ativos };
var doc = PC.projetarPortal(cli, {});
function g(id) { return doc.objetivos.filter(function (x) { return x.id === id; })[0]; }

/* a soma do detalhe é o valor da caixinha, para regra, vínculo manual e mistura */
["r", "l", "v"].forEach(function (id) { eq("soma do detalhe = valor da caixinha (" + id + ")", soma(g(id).detalhe), g(id).atual); });
eq("Reserva: itens por valor, do maior para o menor", g("r").detalhe.map(function (i) { return i.nome; }), ["CDB Inter 105% CDI", "Saldo em conta"]);
eq("Reserva: campos do item", g("r").detalhe[0], { nome: "CDB Inter 105% CDI", inst: "Inter", classe: "Renda Fixa", valor: 48000, pct: 100 });
eq("Liberdade: RV e exterior, ordenados por valor (sobra da Petrobras incluída)", g("l").detalhe.map(function (i) { return [i.nome, i.valor]; }), [["iShares Core S&P 500", 31000], ["Petrobras PN", 11000], ["CSHG Logística", 9800]]);
eq("Viagem manual parcial: valor e % do investimento", g("v").detalhe.map(function (i) { return [i.nome, i.valor, i.pct]; }), [["CDB BTG 110% CDI", 16000, 40], ["Petrobras PN", 11000, 50]]);
eq("Liberdade fica com a sobra de 50% da Petrobras (manual vale primeiro)", g("l").detalhe.filter(function (i) { return i.nome === "Petrobras PN"; })[0].valor, 11000);
eq("Liberdade: instituição e classe de cada item", g("l").detalhe.map(function (i) { return [i.inst, i.classe]; }), [["Avenue", "Exterior"], ["Rico", "Renda Variável · Ações"], ["Inter", "Renda Variável"]]);
eq("objetivo manual: sem lista e marcado como valor acompanhado", [g("m").detalhe, g("m").valorManual, g("m").atual], [[], true, 5000]);

/* vínculo + regra no mesmo investimento vira uma linha só, soma preservada */
var misto = { id: "x", nome: "Misto", prioridade: 1, modo: "ativos", alvo: 1000, semPrazo: true, alocacoes: [{ chave: "petr4", tk: "PETR4", nome: "Petrobras PN", pct: 30 }], ativosVinculados: ["PETR4"], regras: [{ tipo: "classe", valor: "rv" }] };
var dm = PC.projetarPortal({ id: "c2", nome: "X", objetivos: [misto], _ativosImport: ativos }, {}).objetivos[0];
eq("uma linha por investimento", dm.detalhe.filter(function (i) { return i.nome === "Petrobras PN"; }).length, 1);
eq("Petrobras 30% + 70% = 100%", dm.detalhe.filter(function (i) { return i.nome === "Petrobras PN"; })[0].pct, 100);
eq("soma preservada", soma(dm.detalhe), dm.atual);

/* nada de regra, vínculo interno ou configuração no que vai para o painel */
var json = JSON.stringify(doc);
truth("sem 'regra', 'regras', 'exceto', 'vinculos', 'valorRegras', 'alocacoes', 'ativosVinculados' no documento do painel", !/regra|exceto|vinculos|valorRegras|alocacoes|ativosVinculados|ausente/i.test(json));
truth("objetivo do painel só tem campos conhecidos", Object.keys(g("r")).sort().join() === ["alvo", "aporteComTaxa", "aporteMensal", "atual", "cor", "detalhe", "falta", "icone", "id", "mesesRestantes", "nome", "prioridade", "progresso", "reserva", "semPrazo", "taxaMensal", "valorManual"].sort().join());
truth("a ficha continua com os vínculos internos", PC.avaliarObjetivos(cli)[0].vinculos.length === 2 && PC.avaliarObjetivos(cli)[0].vinculos[0].regra === true);
truth("sem palavras internas nem taxa no detalhe", !/gorila|importad|extrato|difere|courinvest|taxa|fee/i.test(JSON.stringify(doc.objetivos.map(function (o) { return o.detalhe; }))));

/* limite de tamanho: muitos investimentos viram uma linha 'Outros N', com a soma intacta */
var muitos = []; for (var i = 0; i < 400; i++) muitos.push({ tk: "A" + i, nm: "Fundo " + i, tp: "fundo_rf", inst: "Inter", posR: 1000 + i });
var tudo = { id: "t", nome: "Tudo", prioridade: 1, modo: "ativos", alvo: 0, semPrazo: true, regras: [{ tipo: "instituicao", valor: "Inter" }] };
var dt = PC.projetarPortal({ id: "c3", nome: "Y", objetivos: [tudo], _ativosImport: muitos }, {}).objetivos[0];
truth("lista limitada", dt.detalhe.length <= 150 && /^Outros \d+ investimentos$/.test(dt.detalhe[dt.detalhe.length - 1].nome));
eq("soma intacta com o limite", soma(dt.detalhe), dt.atual);
truth("documento do painel com 400 ativos cabe com folga", JSON.stringify(dt).length < 60000);

/* família: o detalhe respeita a carteira dona do objetivo */
var g1 = { grupoFamiliarId: "fam_g", grupoFamiliarNome: "Família Teste" };
var a1 = Object.assign({ id: "m1", nome: "Lara Teste", status: "ativo", sv: ["patrimonio"], patGorila: 60500, pat: 60500, _ativosImport: [ativos[0], ativos[1]], objetivos: [reserva] }, g1);
var a2 = Object.assign({ id: "m2", nome: "Outro Teste", status: "ativo", sv: ["patrimonio"], patGorila: 30000, pat: 30000, _ativosImport: [{ tk: "CDB INTER X", nm: "CDB Inter X", tp: "cdb", inst: "Inter", posR: 30000 }], objetivos: [] }, g1);
var virt = FC.montarClienteFamilia(a1, [a1, a2]);
var df = PC.projetarPortal(virt, {}).objetivos[0];
eq("família: detalhe só com a carteira dona", df.detalhe.map(function (i) { return i.nome; }), ["CDB Inter 105% CDI", "Saldo em conta"]);

/* código do painel */
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
truth("caixinha é botão que abre o detalhe", /className="cv-caixinha"/.test(html) && /aria-haspopup="dialog"/.test(html) && /sCaixaAberta\(g\.id\|\|g\.nome\)/.test(html));
var ini = html.indexOf("{caixaAberta&&(function(){");
var fim = html.indexOf("})()}", ini);
var folha = html.slice(ini, fim);
truth("folha de detalhe existe, fecha por fundo, botão e Esc", ini > 0 && /sCaixaAberta\(""\)/.test(folha) && /id="cv-fechar-caixinha"/.test(folha) && /e\.key==="Escape"/.test(html));
truth("folha usa portal para fora do card (sem transform pai)", /ReactDOM\.createPortal\(folha,document\.body\)/.test(folha));
truth("texto do painel sem palavras internas", !/gorila|importad|extrato|difere|regra|taxa de adm|\bfee\b/i.test(folha + html.slice(html.indexOf('id="cv-meus-objetivos"'), html.indexOf('id="cv-meus-objetivos"') + 3500)));
truth("painel não lê vinculos", !/g\.vinculos|doc\.objetivos[^;]*vinculos/.test(html.slice(html.indexOf("function PainelCliente"), html.indexOf("function PainelCliente") + 60000)));
truth("o detalhe sai do mesmo cálculo gravado em portalClientes (cvProjetarPortal)", /col\.doc\(email\)\.set\(doc\)/.test(html) && /doc=cvProjetarPortal\(c\)/.test(html));
eq("CV_VERSAO 592", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1], "592");
eq("SW_VERSION 592", (html.match(/var SW_VERSION = '(\d+)'/) || [])[1], "592");
eq("familia-core 592", FC.VERSAO, "592");
truth("Novidades menciona v582", /v582: Painel do Cliente: cada caixinha agora é clicável/.test(html));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes do detalhe das caixinhas passaram");
