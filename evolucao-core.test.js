/* v585: evolução do patrimônio (histórico do Gorila). Só dados sintéticos, sem rede. */
var E = require("./evolucao-core.js");
var falhas = 0;
function eq(nome, a, b) {
  if (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) > 0.011 : a !== b) { falhas++; console.error("FALHOU " + nome + ": " + a + " != " + b); }
  else console.log("ok " + nome + " = " + a);
}
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

/* série sintética: dias úteis de 02/01/2020 a 04/12/2026, +0,03% ao dia */
function gerar(ini, fim, v0) {
  var out = [], d = ini, v = v0 || 100000, r = 0;
  while (d <= fim) {
    var w = new Date(d + "T12:00:00Z").getUTCDay();
    if (w !== 0 && w !== 6) { out.push({ d: d, v: Math.round(v * 100) / 100, r: Math.round(r * 1e6) / 1e6 }); v *= 1.0003; r = (1 + r) * 1.0003 - 1; }
    d = E.somaDias(d, 1);
  }
  return out;
}
var tudo = gerar("2020-01-02", "2026-12-04");
var arq = JSON.stringify({ formato: E.FORMATO, cliente: "Cliente Teste", portfolio: "Cliente Teste", inicio: "2020-01-02", pontos: tudo.concat([{ d: "2026-12-05", v: 1 }, { d: "x", v: 3 }, { d: "2026-12-03", v: -5 }]) });

/* arquivo */
truth("detecta arquivo de evolução", E.ehArquivoEvolucao("evolucao_Cliente-Teste_ate_04-12-2026.json") && !E.ehArquivoEvolucao("proventos_Cliente_01-11-2026_a_04-12-2026.json"));
eq("nome do portfólio pelo arquivo", E.nomeDoArquivo("pasta/evolucao_Cliente-Teste_ate_04-12-2026.json"), "Cliente Teste");
var lido = E.lerArquivo(arq);
truth("lê o arquivo", !lido.erro && lido.pontos.length === tudo.length);
truth("sábado fora", !lido.pontos.some(function (p) { return p.d === "2026-12-05"; }));
truth("data inválida e valor negativo fora", lido.pontos.every(function (p) { return /^\d{4}-\d{2}-\d{2}$/.test(p.d) && p.v >= 0; }));
truth("formato desconhecido recusado", !!E.lerArquivo(JSON.stringify({ formato: "outro", pontos: [] })).erro);
truth("JSON quebrado recusado", !!E.lerArquivo("{").erro);

/* compactação */
var c = E.compactar(tudo);
var corte = E.somaDias("2026-12-04", -E.DIAS_DIARIOS);
var diarios = c.filter(function (p) { return p.d > corte; }), mensais = c.filter(function (p) { return p.d <= corte; });
eq("diário nos últimos ~13 meses = todos os dias úteis", diarios.length, tudo.filter(function (p) { return p.d > corte; }).length);
truth("antes disso, no máximo um ponto por mês (+ o 1º dia)", mensais.length <= E.MAX_MENSAL + 1 && mensais.length >= 60);
eq("primeiro ponto = início da carteira", c[0].d, "2020-01-02");
eq("último ponto", c[c.length - 1].d, "2026-12-04");
var longa = gerar("2008-01-02", "2026-12-04");
truth("no máximo 120 meses antes da janela diária", E.compactar(longa).filter(function (p) { return p.d <= corte; }).length <= E.MAX_MENSAL + 1);

/* mescla idempotente */
var m1 = E.mesclar(null, lido, "2026-12-06T12:00:00Z");
var m2 = E.mesclar(m1, lido, "2026-12-06T12:00:00Z");
eq("reimportar o mesmo arquivo não muda nada", JSON.stringify(m2), JSON.stringify(m1));
var novo = { portfolio: "Cliente Teste", inicio: "2020-01-02", pontos: [{ d: "2026-12-04", v: 999999, r: 0.9 }, { d: "2026-12-07", v: 1000000, r: 0.91 }] };
var m3 = E.mesclar(m1, novo, "2026-12-08T12:00:00Z");
var s3 = E.serie(m3);
eq("dia novo entra", s3[s3.length - 1].d, "2026-12-07");
eq("mesma data: o arquivo novo vence", s3.filter(function (p) { return p.d === "2026-12-04"; })[0].v, 999999);
truth("histórico antigo preservado", s3[0].d === "2020-01-02");
truth("sem listas aninhadas (Firestore)", Object.keys(m3.p).every(function (k) { var o = m3.p[k]; return Array.isArray(o.d) && o.d.every(function (x) { return typeof x === "string"; }) && o.v.every(function (x) { return typeof x === "number"; }); }));
eq("arquivo com erro não apaga o que existe", E.mesclar(m1, { erro: "x" }), m1);

/* vários portfólios e família */
var outro = E.mesclar(null, { portfolio: "Outro", pontos: gerar("2025-01-02", "2026-12-04", 50000) });
var dois = { v: 1, p: Object.assign({}, m1.p, outro.p) };
var sd = E.serie(dois);
var ult = sd[sd.length - 1], a = tudo[tudo.length - 1].v, b = E.serie(outro).slice(-1)[0].v;
eq("dois portfólios somam", ult.v, Math.round((a + b) * 100) / 100);
truth("soma de portfólios não inventa rentabilidade", sd.every(function (p) { return p.r == null; }));
eq("família sem histórico de um integrante: sem gráfico", E.somarFamilia([m1, null]).length, 0);
truth("família com todos: soma", E.somarFamilia([m1, outro]).length > 0);

/* documento do painel */
var doc = E.paraPortal(E.serie(m1));
truth("portal: só d, v, r", Object.keys(doc).sort().join(",") === "d,r,v");
truth("portal compacto (< 520 pontos)", doc.d.length < 520 && doc.d.length === doc.v.length);
truth("portal: tamanho < 25 KB", JSON.stringify(doc).length < 25000);
eq("menos de 3 pontos: sem série", E.paraPortal(tudo.slice(0, 2)), null);
var vol = E.desempacotar(doc);
eq("desempacotar devolve os pontos", vol.length, doc.d.length);

/* períodos */
var pts = vol;
var r30 = E.recorte(pts, "30d"), rMes = E.recorte(pts, "mes"), rAno = E.recorte(pts, "ano"), r12 = E.recorte(pts, "12m"), rIni = E.recorte(pts, "inicio");
eq("30 dias: base = último ponto até 04/11", r30[0].d, "2026-11-04");
eq("mês atual: base = fechamento de novembro", rMes[0].d, "2026-11-30");
eq("no ano: base = último dia útil de 2025", rAno[0].d, "2025-12-31");
eq("12 meses: base = 04/12/2025", r12[0].d, "2025-12-04");
eq("desde o início começa no 1º dia", rIni[0].d, "2020-01-02");
var v30 = E.variacao(r30);
eq("rentabilidade 30 dias (TWR) ≈ 1,0003^n − 1", v30.rent, Math.round((Math.pow(1.0003, r30.length - 1) - 1) * 10000) / 100);
eq("variação em R$", v30.delta, Math.round((r30[r30.length - 1].v - r30[0].v) * 100) / 100);
truth("todos os períodos disponíveis", E.disponiveis(pts).join(",") === "30d,mes,ano,12m,inicio");
eq("padrão = 12 meses", E.periodoPadrao(pts), "12m");
eq("carteira nova: padrão = desde o início", E.periodoPadrao(gerar("2026-10-01", "2026-12-04")), "inicio");
var curto = gerar("2026-12-01", "2026-12-04");
truth("mês atual com 4 dias disponível", E.disponiveis(curto).indexOf("mes") >= 0 || E.disponiveis(curto).indexOf("inicio") >= 0);

/* eixo */
var es = E.escala([380000, 395000, 400000]);
truth("eixo não começa no zero", es.min > 300000 && es.max >= 400000 && es.marcas.length >= 3);
truth("marcas em ordem e dentro", es.marcas[0] === es.min && es.marcas[es.marcas.length - 1] === es.max);
var esPlano = E.escala([1000, 1000]);
truth("série plana não quebra", esPlano.max > esPlano.min);
eq("rótulo mês", E.rotuloData("2026-03-15", "mes"), "mar/26");
eq("rótulo dia", E.rotuloData("2026-03-15", "dia"), "15/03");
truth("eixo X longo usa meses", /^[a-z]{3}\/\d{2}$/.test(E.rotulosX(r12, 4)[0].t));
truth("eixo X curto usa dias", /^\d{2}\/\d{2}$/.test(E.rotulosX(r30, 4)[0].t));
var mix = E.recorte(pts, "inicio"), fxm = E.posX(mix);
truth("eixo X pelo tempo: 2020 a 2026 ocupa a largura na proporção dos anos", fxm[0] === 0 && fxm[fxm.length - 1] === 1 && Math.abs(fxm[mix.findIndex(function (p) { return p.d >= "2023-06-01"; })] - 0.5) < 0.03);
var rt = E.rotulosTempo(mix, 4);
truth("rótulos igualmente espaçados no tempo", rt.length === 4 && Math.abs(rt[1].f - 1 / 3) < 0.03 && Math.abs(rt[2].f - 2 / 3) < 0.03);
eq("toque no meio → ponto do meio do período", mix[E.indicePorFracao(fxm, 0.5)].d.slice(0, 7), "2023-06");
eq("amostrar mantém o último ponto", E.amostrar(rIni, 50).slice(-1)[0].d, rIni[rIni.length - 1].d);

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes da evolução do patrimônio passaram");
