/* v590: valor de mercado das milhas — núcleo, rotina diária (sem Firebase e sem rede) e o que sai para o cliente. Só dados inventados.
   Rodar: node milhas-mercado.test.js */
var fs = require("fs");
var MM = require("./milhas-mercado-core.js");
var PC = require("./portal-core.js");
var Job = require("./functions/milhas-mercado-job.js");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var falhas = 0;
function eq(nome, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

/* as duas cópias do núcleo são idênticas */
truth("functions/ usa a mesma cópia do núcleo", fs.readFileSync(__dirname + "/milhas-mercado-core.js", "utf8") === fs.readFileSync(__dirname + "/functions/milhas-mercado-core.js", "utf8"));

/* resposta da fonte (formato lido em 08/12/2026, valores inventados aqui) */
function resposta(o) {
  o = o || {};
  var base = [
    { name: "Smiles", airline: "Gol", international: "0", price24HoursAgo: 16, price3DaysAgo: 16.2 },
    { name: "Latam Pass / Multiplus", airline: "Latam", international: "0", price24HoursAgo: 27, price3DaysAgo: 27 },
    { name: "TudoAzul", airline: "Azul", international: "0", price24HoursAgo: 16.5, price3DaysAgo: 16.5 },
    { name: "Latam Pass", airline: "Latam", international: "1", price24HoursAgo: 0, price3DaysAgo: 0 },
    { name: "TAP Miles&Go", airline: "Tap", international: "1", price24HoursAgo: 0, price3DaysAgo: 0 }
  ];
  return base.map(function (x) { return Object.assign({}, x, o[x.name] || {}); });
}
var l1 = MM.interpretarResposta(resposta());
eq("interpreta os três programas", l1.precos, { smiles: 16, latam: 27, azul: 16.5 });
eq("sem problemas", l1.problemas, []);
eq("o LATAM internacional zerado não atrapalha", MM.interpretarResposta(resposta()).precos.latam, 27);
var l2 = MM.interpretarResposta(resposta({ Smiles: { price24HoursAgo: 0 } }));
eq("preço zero não entra", l2.precos.smiles, undefined);
truth("preço zero vira problema", l2.problemas.some(function (p) { return /smiles/.test(p); }));
eq("preço fora da faixa não entra", MM.interpretarResposta(resposta({ TudoAzul: { price24HoursAgo: 900 } })).precos.azul, undefined);
eq("preço nulo/texto não entra", MM.interpretarResposta(resposta({ TudoAzul: { price24HoursAgo: null } })).precos.azul, undefined);
eq("resposta fora do formato", MM.interpretarResposta({ erro: 1 }).precos, {});

/* estado: último valor válido fica */
var t1 = "2026-12-08T10:30:00.000Z", t2 = "2026-12-09T10:30:00.000Z", t3 = "2026-12-10T10:30:00.000Z";
var e1 = MM.atualizarEstado(null, l1, t1);
eq("estado novo", [e1.precos.smiles.preco, e1.precos.smiles.em, e1.ultimaTentativaOk], [16, t1, true]);
var e2 = MM.atualizarEstado(e1, { precos: {}, problemas: [], erro: "HTTP 503" }, t2);
eq("falha de leitura mantém o último valor e a data dele", [e2.precos.smiles.preco, e2.precos.smiles.em, e2.ultimaTentativaOk, e2.ultimoErro], [16, t1, false, "HTTP 503"]);
var e3 = MM.atualizarEstado(e2, MM.interpretarResposta(resposta({ Smiles: { price24HoursAgo: 0 } })), t3);
eq("zero numa leitura nova mantém o antigo (só os outros mudam)", [e3.precos.smiles.preco, e3.precos.smiles.em, e3.precos.latam.em], [16, t1, t3]);
var e4 = MM.atualizarEstado(e3, MM.interpretarResposta(resposta({ Smiles: { price24HoursAgo: 40 } })), t3);
eq("salto de mais de 50% é recusado", e4.precos.smiles.preco, 16);
truth("e registrado como problema", e4.problemas.some(function (p) { return /variação/.test(p); }));
eq("variação normal é aceita", MM.atualizarEstado(e1, { precos: { smiles: 17.3 }, problemas: [] }, t2).precos.smiles.preco, 17.3);

/* valorar */
var base = { programas: [
  { id: "smiles", nome: "Smiles", saldo: 200000 },
  { id: "livelo", nome: "Livelo", saldo: 18000 },
  { id: "esfera", nome: "Esfera", saldo: 9000, refMilheiro: 14, refFonte: "fonte de exemplo", refEm: "2026-12-01" },
  { id: "azul", nome: "TudoAzul", saldo: 22500, refMilheiro: 20, refEm: "2026-12-01" }
] };
var v = MM.valorar(base, e1);
var porId = {}; v.programas.forEach(function (p) { porId[p.id] = p; });
eq("Smiles: milhas ÷ 1000 × mercado", [porId.smiles.cotacao, porId.smiles.precoMilheiro, porId.smiles.valor], ["mercado", 16, 3200]);
eq("TudoAzul: mercado prevalece sobre a referência manual", [porId.azul.cotacao, porId.azul.precoMilheiro], ["mercado", 16.5]);
eq("Esfera: referência manual", [porId.esfera.cotacao, porId.esfera.valor, porId.esfera.cotacaoEm], ["referencia", 126, "2026-12-01"]);
eq("Livelo: sem cotação, sem valor", [porId.livelo.cotacao, porId.livelo.valor, porId.livelo.precoMilheiro], [undefined, undefined, undefined]);
eq("total soma só quem tem cotação", v.total, 3200 + 126 + 371.25);
eq("conta os sem cotação", v.semCotacao, 1);
eq("data do preço de mercado (fuso de São Paulo)", v.mercadoEm, "2026-12-08");
eq("quem tem valor vem primeiro", v.programas[0].id, "smiles");
eq("sem cotação por último", v.programas[v.programas.length - 1].id, "livelo");
eq("valorar é idempotente", JSON.stringify(MM.valorar(v, e1)), JSON.stringify(v));
var semEstado = MM.valorar(base, null);
eq("sem cotação automática: referência manual onde houver", [semEstado.programas.filter(function (p) { return p.cotacao === "referencia"; }).length, semEstado.semCotacao], [2, 2]);
var nada = MM.valorar({ programas: [{ id: "livelo", nome: "Livelo", saldo: 5000 }] }, e1);
eq("nenhuma cotação: total zero mas nada de R$ 0 por programa", [nada.total, nada.programas[0].valor], [0, undefined]);
var estadoRuim = { precos: { smiles: { preco: 0, em: t1 } } };
eq("preço zero no estado nunca vira valor", MM.valorar({ programas: [{ id: "smiles", nome: "Smiles", saldo: 1000 }] }, estadoRuim).programas[0].valor, undefined);
eq("data em UTC virando o dia em São Paulo", MM.dataSP("2026-12-09T01:30:00.000Z"), "2026-12-08");
eq("dias entre datas", MM.diasEntre("2026-12-01", "2026-12-08"), 7);

/* o que sai para o cliente: sem custo médio, sem lançamentos, sem taxa */
var linhas = [
  { id: "smiles", prog: "Smiles", saldo: 200000, custoMilheiro: 15, valor: 3000, venc: "2027-01-10", description: "taxa Courinvest", lancamentos: [1] },
  { id: "livelo", prog: "Livelo", saldo: 18000, custoMilheiro: 20, valor: 360 }
];
var out = PC.milhasParaPortal({ linhas: linhas, mercado: e1, exemplo: true, atualizadoEm: "2026-12-05T18:00:00.000Z" });
var json = JSON.stringify(out);
truth("nada de custo no que vai ao cliente", !/custo|valorCusto|totalCusto|cost/i.test(json));
truth("nada de lançamento, descrição ou taxa", !/lancamento|description|taxa|fee/i.test(json));
truth("sem palavra interna", !PC.contemPalavraInterna(out));
eq("campos do programa com cotação", Object.keys(out.programas[0]).sort(), ["cotacao", "cotacaoEm", "id", "nome", "precoMilheiro", "saldo", "valor", "venc"]);
eq("campos do programa sem cotação", Object.keys(out.programas[1]).sort(), ["id", "nome", "saldo"]);
eq("exemplo é marcado", out.exemplo, true);
eq("sem saldo, sem bloco", PC.milhasParaPortal({ linhas: [{ id: "smiles", prog: "Smiles", saldo: 0 }], mercado: e1 }), null);
var comRef = PC.milhasParaPortal({ linhas: [{ id: "livelo", prog: "Livelo", saldo: 10000, ref: 14, refFonte: "CPF 123.456.789-00 fonte", refEm: "2026-12-05" }], mercado: e1 });
eq("referência manual passa, sem CPF na fonte", [comRef.programas[0].cotacao, comRef.programas[0].valor, /\d{3}\.\d{3}/.test(JSON.stringify(comRef))], ["referencia", 140, false]);
var doc = PC.projetarPortal({ id: "x", nome: "Cliente Teste", emailAcesso: "a@b.c", acessoClienteAtivo: true }, { milhas: { linhas: linhas, mercado: e1 } });
truth("doc.milhas entra no painel", doc.milhas && doc.milhas.programas.length === 2 && doc.milhas.total === 3200);

/* rotina diária com Firestore em memória */
var DB = {};
function col(n) { DB[n] = DB[n] || {}; return DB[n]; }
var db = { collection: function (c) { return {
  doc: function (id) { return { get: async function () { var v = col(c)[id]; return { exists: v !== undefined, data: function () { return v; } }; }, set: async function (v) { col(c)[id] = JSON.parse(JSON.stringify(v)); } }; },
  get: async function () { return { docs: Object.keys(col(c)).map(function (id) { return { id: id, data: function () { return col(c)[id]; }, ref: { update: async function (u) { Object.keys(u).forEach(function (k) { col(c)[id][k] = JSON.parse(JSON.stringify(u[k])); }); } } }; }) }; }
}; } };
function fetchOk(corpo) { return async function () { return { ok: true, status: 200, json: async function () { return corpo; } }; }; }
function fetchFalha() { return async function () { return { ok: false, status: 503, json: async function () { return {}; } }; }; }
col("portalClientes")["ana@exemplo.com"] = { nome: "Ana", acessoAtivo: false, milhas: PC.milhasParaPortal({ linhas: linhas, mercado: null }) };
col("portalClientes")["sem@exemplo.com"] = { nome: "Sem milhas", acessoAtivo: true };
(async function () {
  var r1 = await Job.executar({ db: db, fetchFn: fetchOk(resposta()), agora: new Date(t1), log: function () {} });
  eq("rotina: leitura ok", [r1.ok, r1.precos.smiles, r1.paineisComMilhas, r1.paineisAtualizados], [true, 16, 1, 1]);
  eq("rotina: estado gravado em workspaces/milhas_mercado", col("workspaces").milhas_mercado.precos.latam.preco, 27);
  eq("rotina: painel com milhas recalculado (só o campo milhas)", [col("portalClientes")["ana@exemplo.com"].milhas.total, col("portalClientes")["ana@exemplo.com"].nome, col("portalClientes")["ana@exemplo.com"].acessoAtivo], [3200, "Ana", false]);
  eq("rotina: painel sem milhas intocado", Object.keys(col("portalClientes")["sem@exemplo.com"]).sort(), ["acessoAtivo", "nome"]);
  var r2 = await Job.executar({ db: db, fetchFn: fetchFalha(), agora: new Date(t2), log: function () {} });
  eq("rotina: falha mantém tudo", [r2.ok, r2.erro, col("workspaces").milhas_mercado.precos.smiles.em, col("portalClientes")["ana@exemplo.com"].milhas.total], [false, "HTTP 503", t1, 3200]);
  var r3 = await Job.executar({ db: db, fetchFn: async function () { throw new Error("rede caiu"); }, agora: new Date(t2), log: function () {} });
  eq("rotina: exceção de rede não derruba", [r3.ok, r3.erro], [false, "rede caiu"]);
  var r4 = await Job.executar({ db: db, fetchFn: fetchOk(resposta({ Smiles: { price24HoursAgo: 17 } })), agora: new Date(t3), log: function () {} });
  eq("rotina: novo dia atualiza o painel", [col("portalClientes")["ana@exemplo.com"].milhas.total, r4.paineisAtualizados], [3400, 1]);
  var r5 = await Job.executar({ db: db, fetchFn: fetchOk(resposta({ Smiles: { price24HoursAgo: 17 } })), agora: new Date(t3), log: function () {} });
  eq("rotina: sem mudança não regrava", r5.paineisAtualizados, 0);
  var idx = fs.readFileSync(__dirname + "/functions/index.js", "utf8");
  truth("função agendada registrada, uma vez por dia, fuso de São Paulo", /exports\.milhasMercadoDiario = onSchedule\(\s*\{ schedule: "30 7 \* \* \*", timeZone: "America\/Sao_Paulo"/.test(idx));
  truth("regras do Firestore não mencionam milhas", !/milhas/i.test(fs.readFileSync(__dirname + "/firestore.rules", "utf8")));

  /* index.html */
  truth("versão 592", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1] === "592" && (html.match(/var SW_VERSION = '(\d+)'/) || [])[1] === "592");
  truth("núcleo carregado antes do portal-core", html.indexOf("milhas-mercado-core.js?v=592") > 0 && html.indexOf("milhas-mercado-core.js?v=592") < html.indexOf("portal-core.js?v=592"));
  truth("Hub só lê workspaces/milhas_mercado", /collection\("workspaces"\)\.doc\("milhas_mercado"\)\.get\(\)/.test(html) && !/doc\("milhas_mercado"\)\.set/.test(html));
  var ini = html.indexOf("/* v590: mini gestão de milhas — VALOR DE MERCADO."), fim = html.indexOf('id="cv-painel-relatorios"', ini);
  var bloco = html.slice(ini, fim);
  truth("card existe", ini > 0 && fim > ini && /id="cv-painel-milhas"/.test(bloco));
  truth("card não mostra custo médio nem taxa", !/custo|Gorila|importad|taxa|\bfee\b|honor/i.test(bloco.replace(/\/\*[\s\S]*?\*\//g, "")));
  truth("card diz 'sem cotação de mercado'", /sem cotação de mercado/.test(bloco));
  truth("card respeita ocultar valores", /oculto\?"R\$ ••••"/.test(bloco) && /oculto\?"••••"/.test(bloco));
  truth("card etiqueta exemplo", /cv-milhas-exemplo/.test(bloco));
  truth("card avisa cotação desatualizada", /cv-milhas-defasada/.test(bloco));
  truth("card não cita a empresa da fonte", !/maxmilhas/i.test(bloco));
  truth("nenhum preço de milheiro fixo no código do card", !/\b(1[0-9]|2[0-9]),\d\d por milheiro/.test(bloco) && !/precoMilheiro\s*[:=]\s*\d/.test(bloco));
  truth("publicação espera a cotação do dia", /__mmOk/.test(html));
  truth("Novidades menciona v590", /v590: Painel do Cliente › Milhas mostra o valor de mercado/.test(html));
  if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
  console.log("\nTodos os testes do valor de mercado das milhas (v590) passaram");
})();
