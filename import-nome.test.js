/* v578: conferência do nome na importação e patrimônio EFG só com posições atuais. Só dados inventados. */
process.env.TZ = "America/Sao_Paulo";
var fs = require("fs");
var vm = require("vm");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
function trecho(ini, fim) {
  var i = html.indexOf(ini), f = html.indexOf(fim, i);
  if (i < 0 || f < 0) throw new Error("trecho não encontrado: " + ini);
  return html.slice(i, f);
}
var bloco = trecho("/* ===== v578 IMPORT NOME E EFG START", "/* ===== v578 IMPORT NOME E EFG END");
var ctx = { console: console };
vm.createContext(ctx);
vm.runInContext(bloco + "\nthis.R={norm:cvNormNomeCli,tokens:cvTokensNomeCli,batem:cvNomesBatem,ficha:cvNomesDaFicha,bateFicha:cvArquivoBateComFicha,nomeArq:cvNomeClienteDoImport,conferir:cvConferirNomeImport,texto:cvTextoOverrideNome,posEFG:cvPosicoesEFG,somaEFG:cvPatrimonioEFGAtual,pat:cvPatComEFG,sugerir:cvSugerirClienteEFG};", ctx);
var R = ctx.R, falhas = 0;
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function eq(nome, a, b) { var ok = JSON.stringify(a) === JSON.stringify(b); truth(nome + (ok ? "" : " (" + JSON.stringify(a) + " != " + JSON.stringify(b) + ")"), ok); }

/* ---- nomes ---- */
truth("acento e maiúscula: acento no sobrenome", R.batem("Marcos Goiatá", "marcos goiata"));
truth("nome do meio: João da Silva Santos = João Santos", R.batem("João da Silva Santos", "João Santos"));
truth("família no arquivo bate com o sobrenome da ficha", R.batem("Família Ribeira", "Ribeira"));
truth("família no arquivo bate com integrante Ribeira", R.batem("Família Ribeira", "João Ribeira"));
truth("Família Ribeira não bate com outro cliente", !R.batem("Família Ribeira", "Marcos Goiata"));
truth("dois sobrenomes comuns não se confundem (Ana Silva ≠ Maria Silva)", !R.batem("Ana Silva", "Maria Silva"));
truth("CRO/gestor não é o cliente", !R.batem("PAULO FERREIRA", "Família Ribeira") && !R.batem("PAULO FERREIRA", "Marcos Goiata"));
var fichaFam = { nome: "Família Ribeira", grupoFamiliarNome: "Ribeira" };
truth("ficha: grupo familiar também conta", R.bateFicha("Ribeira", fichaFam));
var fichaConj = { nome: "Ana Souza", conjuge: { nome: "Bruno Souza" } };
truth("ficha: nome do cônjuge também conta", R.bateFicha("Bruno Souza", fichaConj));

eq("nome no conteúdo da planilha (Nome do Cliente)", R.nomeArq({ rows: [["Nome do Cliente", "Marcos Goiatá"], ["Patrimônio Bruto", 100]] }), "Marcos Goiatá");
eq("nome no arquivo relatorio_Nome_datas.xlsx", R.nomeArq({ arquivo: "relatorio_Marcos-Goiata_01-11-2026_30-11-2026.xlsx" }), "Marcos Goiata");
eq("nome no arquivo de proventos", R.nomeArq({ arquivo: "proventos_Marcos-Goiata_01-12-2026_01-12-2026.json", json: { cliente: "Marcos Goiatá", portfolio: "Marcos Goiata" } }), "Marcos Goiatá");
eq("nome no consolidado Família Ribeira", R.nomeArq({ arquivo: "Relatorio_Consolidado_Familia_Ribeira_Nov2026.pdf" }), "Familia Ribeira");
eq("extrato EFG sem nome no arquivo (só número)", R.nomeArq({ arquivo: "EFG_99001_2026-11-08.pdf" }), "");

var cliAlvo = { nome: "Marcos Goiata" };
eq("conferir: mesmo cliente, ok", R.conferir("Marcos Goiatá", cliAlvo).ok, true);
eq("conferir: arquivo de outro cliente, bloqueia", [R.conferir("Família Ribeira", cliAlvo).ok, /Ribeira/.test(R.conferir("Família Ribeira", cliAlvo).motivo)], [false, true]);
eq("conferir: arquivo sem nome, bloqueia com semNome", [R.conferir("", cliAlvo).ok, R.conferir("", cliAlvo).semNome], [false, true]);
truth("texto do override pede confirmação explícita com o nome da ficha", /Importar mesmo assim para «Marcos Goiata»/.test(R.texto(R.conferir("Família Ribeira", cliAlvo), cliAlvo)));
truth("texto sem nome avisa que o arquivo não traz o titular", /não traz o nome do cliente/.test(R.texto(R.conferir("", cliAlvo), cliAlvo)));

/* gcAchar (no html) usa a conferência de família quando há um único candidato */
truth("importação em massa/lote usa conferência de nome (gcAchar + cvArquivoBateComFicha)", /cvArquivoBateComFicha\(nome,c\)/.test(html) && /function gcAcharClienteExistente/.test(html));
truth("ficha da carteira confere o nome antes de gravar a planilha", /cvConferirNomeImport\(_nomeArqImp,c\)/.test(html) && /cvTextoOverrideNome\(_confNomeImp,c\)/.test(html));
truth("proventos da ficha conferem o nome", /cvConferirNomeImport\(_nomeProv,c\)/.test(html));
truth("relatório da ficha e o consolidado também conferem o nome", /cvConferirNomeImport\(_nomeRel,c\)/.test(html) && /cvConferirNomeImport\(_nomeCons/.test(html));

/* ---- EFG: sugestão e patrimônio ---- */
var titularEFG = { id: "c_fam", nome: "Família Ribeira", _efgCarteiraId: "99001" };
var outro = { id: "c_out", nome: "Outro Cliente" };
eq("sugestão: carteira memorizada em um cliente só", R.sugerir([titularEFG, outro], "99001"), { id: "c_fam", motivo: "carteira", colisao: [], nome: "Família Ribeira" });
eq("sugestão: carteira desconhecida não escolhe ninguém (nem pelo CRO)", R.sugerir([titularEFG, outro], "999"), { id: "", motivo: "", colisao: [] });
var errado = { id: "c_err", nome: "Outro", _efgCarteiraId: "99001" };
eq("sugestão: carteira em dois clientes não escolhe sozinha", [R.sugerir([titularEFG, errado], "99001").id, R.sugerir([titularEFG, errado], "99001").motivo, R.sugerir([titularEFG, errado], "99001").colisao.length], ["", "colisao", 2]);
truth("código não adivinha mais o cliente pelo CRO/gestor", !/croWords/.test(html) && /cvSugerirClienteEFG\(d\.cl,parsed\.carteiraId\)/.test(html));
truth("confirmação da EFG avisa que o extrato não traz o nome e pede o titular", /não traz o nome do cliente/.test(html) && /CRO\/gestor/.test(html) && /Confirmar para/.test(html));

var posG = { tk: "PETR4", nm: "PETR4", posR: 1000000, _fonteImportacao: "planilha" };
var posE = { tk: "EUR-CASH", nm: "Conta EUR", posR: 50000, _fonteImportacao: "efg", inst: "EFG Bank (Luxembourg)" };
var posGhost = { tk: "EFG-0", nm: "Posição velha", posR: 0, qtd: 0, pa: 0, _fonteImportacao: "efg" };

var campOk = { nome: "Família Ribeira", patGorila: 1000000 + 50000, pat: 1000000 + 50000, _patrimonioEFG: 50000, _ativosImport: [posG, posE] };
eq("Ribeira com posições EFG atuais: o total não muda", R.pat(campOk), 1000000 + 50000);
eq("soma EFG atual = posições de agora", R.somaEFG(campOk), 50000);

var staleCampo = { nome: "Cliente Exemplo", patGorila: 1000000 + 50000, pat: 1000000 + 50000, _patrimonioEFG: 50000, _ativosImport: [posG] };
eq("campo EFG velho, sem posições EFG: o total não soma os 50 mil", R.pat(staleCampo), 1000000);

var ghost = { nome: "Cliente Exemplo", patGorila: 1000000 + 50000, pat: 1000000 + 50000, _patrimonioEFG: 50000, _ativosImport: [posG, posGhost] };
eq("posição EFG fantasma (valor 0) não leva o campo velho de 50 mil", R.pat(ghost), 1000000);
eq("soma das posições EFG fantasmas é 0", R.somaEFG(ghost), 0);

var soGorila = { nome: "Cliente Exemplo", patGorila: 1000000, pat: 1000000, _patrimonioEFG: 50000, _ativosImport: [posG] };
/* importação em massa antiga: pat é só o da planilha, campo EFG ficou, posições EFG foram embora — não subtrai do total */
eq("pat só da planilha + campo velho sem posição: não desconta (não estava somado)", R.pat(soGorila), 1000000);

truth("importação da ficha e a em massa usam a soma atual e zeram o campo se não houver posição", /cvPatrimonioEFGAtual\(\{_ativosImport:_finais\}\)/.test(html) && /_patrimonioEFG:_patEfg/.test(html) && /_efgBulk/.test(html));
truth("cabeçalho (cvPatCli / patDisplay) passa pelo ajuste do EFG", /return cvPatComEFG\(c,p\)/.test(html) && /cvPatComEFG\(c,c\.patGorila/.test(html));

console.log(falhas ? falhas + " falha(s)" : "tudo ok");
process.exit(falhas ? 1 : 0);
