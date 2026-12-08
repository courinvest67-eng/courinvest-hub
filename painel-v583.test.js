/* v583: rentabilidade, proventos+DY, vencimentos, relatórios, evolução e higiene do Painel do Cliente.
   Só dados inventados. */
var fs = require("fs");
var PC = require("./portal-core.js");
var VC = require("./vencimentos-core.js");
var FC = require("./familia-core.js");
var falhas = 0;
function eq(nome, a, b) {
  var ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { falhas++; console.error("FALHOU " + nome + ":", JSON.stringify(a), "!=", JSON.stringify(b)); }
  else console.log("ok " + nome);
}
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function aprox(nome, a, b) { truth(nome, Math.abs((+a) - (+b)) < 0.011); }

var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var cliHtml = fs.readFileSync(__dirname + "/client-portal.html", "utf8");

/* ---------- rentabilidade vs benchmarks ---------- */
var periods = [
  { p: "Último Mês", rent: 0.0115, cdi: 0.0089, ipca: 0.0033, ibov: 0.012 },
  { p: "Ano", rent: 0.102, cdi: 0.098, ipca: 0.041 }, /* sem Ibovespa */
  { p: "12m", rent: 0.118, cdi: 0.107, ipca: 0.046, ibov: 0.17 },
  { p: "24m", rent: 0.22, cdi: 0.22, ipca: 0.09, ibov: 0.3 }
];
var rent = PC.rentabilidadeParaPortal({ periods: periods });
eq("períodos nesta ordem: mês, ano, 12m", rent.periodos.map(function (p) { return p.chave; }), ["mes", "ano", "12m"]);
eq("rótulos para o cliente", rent.periodos.map(function (p) { return p.rotulo; }), ["Neste mês", "No ano", "Em 12 meses"]);
aprox("mês da carteira em %", rent.periodos[0].carteira, 1.15);
aprox("mês CDI", rent.periodos[0].cdi, 0.89);
aprox("mês IPCA", rent.periodos[0].ipca, 0.33);
aprox("mês Ibovespa", rent.periodos[0].ibov, 1.2);
truth("ano sem Ibovespa: a célula não existe", rent.periodos[1].ibov == null);
truth("24m não entra (só mês, ano e 12 meses)", rent.periodos.length === 3);
truth("'12 meses' não é classificado como mês", PC.chavePeriodoRent({ p: "12 meses" }) === "12m");
truth("sem períodos válidos devolve null", PC.rentabilidadeParaPortal({ periods: [{ p: "Início da Carteira", rent: 0.3 }] }) == null);
var docRent = PC.projetarPortal({ nome: "Helena Duarte", _gorilaRent: { periods: periods } }, {});
eq("projetarPortal traz a mesma rentabilidade", docRent.rentabilidade, rent);
truth("documento não leva o objeto interno de rentabilidade", docRent._gorilaRent == null);

/* ---------- proventos + DY (bases oficiais, sem custo/DoC) ---------- */
var kpi = {
  recebido: 5000, recebidoBR: 4000, recebidoEXT: 800, recebidoEXTTotal: 1000,
  pat: 80000, patBR: 50000, patEXT: 20000, patEXTTotal: 40000,
  dy: 6.25, dyBR: 8, dyEXT: 2.5,
  custo: 70000, custoBR: 40000, doc: 7.1, docBR: 10, docEXT: 4
};
var itens = [
  { nome: "HGLG11", data: "2026-11-15", valor: 120, mercado: "BR" },
  { nome: "IVV", data: "2026-11-20", valor: 80, mercado: "EUA" },
  { nome: "Sem data", data: "", valor: 10 },
  { nome: "PETR4", data: "2026-10-02", valor: 200, mercado: "BR", custo: 999, precoMedio: 30, dividendOnCost: 12 }
];
var prov = PC.proventosParaPortal(kpi, itens);
aprox("DY Brasil = proventos BR ÷ RV Brasil", prov.dy.brasil.pct, 8);
aprox("base Brasil", prov.dy.brasil.base, 50000);
aprox("DY EUA = proventos do exterior ÷ patrimônio em dólar no exterior", prov.dy.eua.pct, 2.5);
aprox("base EUA = patEXTTotal", prov.dy.eua.base, 40000);
aprox("DY consolidado = RV (BR+exterior)", prov.dy.consolidado.pct, 6.25);
eq("rótulo da base Brasil", prov.dy.brasil.rotuloBase, "patrimônio em renda variável no Brasil");
eq("rótulo da base EUA", prov.dy.eua.rotuloBase, "patrimônio em dólar no exterior");
truth("lista só com data e valor válido, no máximo os informados com data", prov.itens.length === 3);
truth("item do portal não tem custo, DoC nem preço médio", !/custo|doc|preco|preço|dividend on cost/i.test(JSON.stringify(prov.itens)));
var docProv = PC.projetarPortal({ nome: "Helena Duarte" }, { proventos: prov });
var jsProv = JSON.stringify(docProv);
truth("documento do painel sem DoC, custo de aquisição ou preço médio", !/dividend on cost|\bdoc\b|custo de aquisi|preco medio|preço médio|custoBR|docBR/i.test(jsProv));
truth("sem palavras internas no bloco de proventos", !PC.contemPalavraInterna(docProv.proventos));

/* ---------- vencimentos: janela dos próximos 12 meses ---------- */
var hoje = "2026-12-06";
var cliVenc = {
  id: "h1", nome: "Helena Duarte", status: "ativo",
  _ativosImport: [
    { tk: "CDB INTER 105%", nm: "CDB Inter 105% CDI", tp: "cdb", inst: "Inter", posR: 48000, venc: "2027-03-15" },
    { tk: "LCI BTG", nm: "LCI BTG 92% CDI", tp: "lci", inst: "BTG Pactual", posR: 30000, venc: "2027-11-01" },
    { tk: "TESOURO 2029", nm: "Tesouro Selic 2029", tp: "tesouro", inst: "XP Investimentos", posR: 15000, venc: "2028-01-10" }, /* fora da janela */
    { tk: "CDB VENCIDO", nm: "CDB já vencido", tp: "cdb", inst: "Rico", posR: 8000, venc: "2026-11-01" },
    { tk: "PETR4", nm: "Petrobras PN", tp: "acao", inst: "Rico", posR: 22000, venc: "2027-01-01" }, /* não é RF */
    { tk: "CDB ZERO", nm: "CDB zerado", tp: "cdb", inst: "Inter", posR: 0, venc: "2027-02-01" }
  ]
};
var venc = PC.vencimentosParaPortal(cliVenc, { hoje: hoje, VencCore: VC });
eq("só RF dentro da janela, do mais próximo ao mais distante", venc.map(function (v) { return v.nome; }), ["CDB Inter 105% CDI", "LCI BTG 92% CDI"]);
eq("campos do vencimento (sem status interno)", Object.keys(venc[0]).sort(), ["data", "inst", "nome", "valor"].sort());
eq("valores e datas", [venc[0].inst, venc[0].data, venc[0].valor, venc[1].data], ["Inter", "2027-03-15", 48000, "2027-11-01"]);
truth("vence hoje entra; vencido e além de 12 meses ficam de fora", venc.every(function (v) { return v.data >= hoje && v.data <= "2027-12-07"; }));
var jsonVenc = JSON.stringify(venc);
truth("vencimentos do painel sem palavras internas nem status da equipe", !/gorila|contatar|liquidacao|reinvestido|fonte|status|saiuDaCarteira/i.test(jsonVenc));

var docVenc = PC.projetarPortal(cliVenc, { hoje: hoje, VencCore: VC });
eq("projetarPortal inclui os vencimentos", docVenc.vencimentos, venc);

/* ---------- relatórios: só os já publicados COM link ---------- */
var rels = PC.relatoriosParaPortal({
  "2026-11": { publicado: true, mes: "2026-11", mesNome: "Novembro/2026", pdfUrl: "https://example.com/r-nov.pdf", dtPublicacao: "2026-12-02T12:00:00.000Z" },
  "2026-10": { publicado: true, mes: "2026-10", mesNome: "Outubro/2026" }, /* sem URL: não entra */
  "2026-09": { publicado: false, mes: "2026-09", mesNome: "Setembro/2026", pdfUrl: "https://example.com/r-set.pdf" },
  "2026-08": { publicado: true, mes: "2026-08", mesNome: "Agosto/2026", url: "http://inseguro.example/x.pdf" }
});
eq("só novembro (publicado + https)", rels.map(function (r) { return r.mes; }), ["2026-11"]);
eq("campos do relatório", Object.keys(rels[0]).sort(), ["em", "mes", "nome", "url"].sort());
truth("rascunho, sem link ou http não entram", rels.length === 1);

/* ---------- evolução: só pontos reais, sem custo ---------- */
var evo = PC.evolucaoParaPortal(
  [{ ym: "2026-09", pat: 190000, custo: 150000 }, { ym: "2026-10", pat: 198000, custo: 152000 }],
  { ym: "2026-11", pat: 208300, custo: 160000 }
);
eq("três pontos reais, só ym e valor", evo, [
  { ym: "2026-09", valor: 190000 },
  { ym: "2026-10", valor: 198000 },
  { ym: "2026-11", valor: 208300 }
]);
truth("um ponto só não vira série", PC.evolucaoParaPortal([{ ym: "2026-11", pat: 100 }]).length === 0);

/* ---------- higiene do documento completo ---------- */
var cliFull = {
  id: "h1", nome: "Helena Duarte", emailAcesso: "helena.duarte@exemplo.com", acessoClienteAtivo: true,
  status: "ativo", txGestao: 0.5, feeFixo: 400,
  pat: 208300, patGorila: 208300,
  _gorilaRent: { periods: periods },
  patHistorico: [{ ym: "2026-09", pat: 190000 }, { ym: "2026-10", pat: 198000 }],
  _ativosImport: cliVenc._ativosImport.concat([
    { tk: "PETR4", nm: "Petrobras PN", tp: "acao", inst: "Rico", posR: 22000 }
  ]),
  particularidades: { relatorios: { "2026-11": { publicado: true, mes: "2026-11", mesNome: "Novembro/2026", pdfUrl: "https://example.com/r-nov.pdf", dtPublicacao: "2026-12-02T12:00:00.000Z" } } },
  controleFinanceiro: { reservaMinima: 0, taxaMensalEstimada: 0.8, meses: {} }
};
var doc = PC.projetarPortal(cliFull, {
  patrimonioTotal: 208300,
  rent: { v: 1.15, gorila: true, estimado: false },
  dadosAte: { iso: "2026-12-04", fonte: "Gorila" },
  atualizadoEm: "2026-12-05T18:00:00.000Z",
  proventos: prov,
  hoje: hoje,
  VencCore: VC,
  pontoEvolucao: { ym: "2026-11", pat: 208300 }
});
var js = JSON.stringify(doc);
truth("documento não tem fonte interna no patrimônio", doc.patrimonio.fonte == null);
truth("sem Gorila, importado, extrato, difere, fee, saldo parado, DoC no documento", !/gorila|importad|\bextrato\b|\bdifere\b|\bfee\b|saldo parado|dividend on cost|taxa de adm/i.test(js));
truth("sem CPF", !PC.contemDocumento(doc));
truth("não leva txGestao nem feeFixo", doc.txGestao == null && doc.feeFixo == null);
truth("cabe com folga", js.length < 80000);

/* ---------- versão e interface ---------- */
eq("CV_VERSAO 590", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1], "590");
eq("SW_VERSION 590", (html.match(/var SW_VERSION = '(\d+)'/) || [])[1], "590");
eq("familia-core 590", FC.VERSAO, "590");
truth("?v=590 nos scripts do núcleo", (html.match(/<script src="[a-z-]+\.js\?v=590"><\/script>/g) || []).length >= 8 && !/<script src="[a-z-]+\.js\?v=585"/.test(html));
truth("Novidades menciona v585", /v585: /.test(html));
truth("Novidades ainda menciona v583", /v583: /.test(html));

/* Ocultar valores: esconde R$ e % que são fatia de um total; a rentabilidade da carteira (vs CDI/IPCA/Ibovespa e % no mês) permanece. */
var iniP = html.indexOf("function PainelCliente(");
var trecho = html.slice(iniP, iniP + 120000);
truth("money() oculta reais", /function money\(v\)\{return oculto\?/.test(trecho));
truth("pctFatia() oculta percentual de alocação/progresso", /function pctFatia\(/.test(trecho) && /oculto\?"/.test(trecho));
truth("rentPct() da carteira permanece visível com valores ocultos", /function rentPct\(/.test(trecho) && /function rentPct\(v\)\{[^}]*return/.test(trecho) && !/function rentPct\(v\)\{return oculto/.test(trecho));
truth("alocação e progresso usam pctFatia", /pctFatia\(/.test(trecho));

/* tema do Hub some no painel do cliente */
truth("ThemeRoot não desenha o botão de tema no painel do cliente", /ocultarTema|cvEhPainelCliente|sOcultarTema/.test(html) && /!ocultarTema/.test(html));
truth("CSS esconde o botão de tema no painel", /body\.cv-painel-cliente[\s\S]{0,80}\.cv-theme-toggle\{display:none!important\}/.test(html) || /html\.cv-painel-cliente[\s\S]{0,120}display:none!important/.test(html));

/* D-1 vira linguagem do cliente no painel */
var vivoIni = html.indexOf("function CvLinhaVivo");
var vivoFim = html.indexOf("function CvPatrimonioVivoHub");
var vivo = html.slice(vivoIni, vivoFim);
truth("rótulos da carteira ao vivo sem 'D-1'", !/\bD-1\b/.test(vivo) && !/\bD–1\b/.test(vivo));
/* v585: "dia útil anterior" virou "Última posição" / "posição de DD/MM" (mais curto e sempre verdadeiro) */
truth("linguagem do cliente no lugar de D-1 (Última posição / posição de)", /Última posição/.test(html) && /posição de /.test(vivo));

/* um relógio só */
truth("cabeçalho tem um 'Atualizado em'", /Atualizado em/.test(trecho));
truth("não há mais 'Carteira até' no painel do cliente", !/Carteira até/.test(trecho));

/* client-portal.html redireciona para o painel novo, preservando a query */
truth("client-portal.html redireciona para index.html", /index\.html/.test(cliHtml) && /location\.(replace|href)/.test(cliHtml));
truth("redirect preserva search e hash (login por link)", /location\.search/.test(cliHtml) && /location\.hash/.test(cliHtml));
truth("página antiga não inicializa mais o Firebase", !/firebase\.initializeApp|portalSenha|workspaces/.test(cliHtml));

/* seções novas no painel */
truth("bloco de rentabilidade vs CDI/IPCA/Ibovespa", /id="cv-painel-rentabilidade"/.test(html) && /CDI/.test(trecho + html.slice(html.indexOf("cv-painel-rentabilidade"), html.indexOf("cv-painel-rentabilidade") + 4000)));
truth("bloco de proventos e DY", /id="cv-painel-proventos"/.test(html) && /Dividend Yield/.test(html));
truth("bloco de vencimentos", /id="cv-painel-vencimentos"/.test(html));
truth("bloco de relatórios para baixar", /id="cv-painel-relatorios"/.test(html));
truth("aviso de relatório novo", /cv-aviso-relatorio|avisoRel/.test(html));
truth("grava o link do PDF no envio", /registrarPublicado\(cl,\s*(url|pdfUrl|_url)/.test(html) || /registrarPublicado\(cl,/.test(html) && /pdfUrl/.test(html.slice(html.indexOf("var registrarPublicado"), html.indexOf("var registrarPublicado") + 2500)));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes da v583 do painel passaram");
