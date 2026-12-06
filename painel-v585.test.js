/* v585: evolução do patrimônio no painel, linha da renda fixa, menu do celular e botão de tema.
   Verificações estáticas no index.html + execução das funções do painel com dados sintéticos (sem rede). */
var fs = require("fs");
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var E = require("./evolucao-core.js");
var falhas = 0;
function eq(nome, a, b) { if (a !== b) { falhas++; console.error("FALHOU " + nome + ": " + a + " != " + b); } else console.log("ok " + nome + " = " + a); }
function truth(nome, cond) { if (!cond) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }
function trecho(ini, fim) { var i = html.indexOf(ini), j = html.indexOf(fim, i + 1); return i >= 0 && j > i ? html.slice(i, j) : ""; }
var INTERNO = /Gorila|importad|extrato|\bregra|\bD-1\b|robô|planilha/i;

/* versão */
eq("CV_VERSAO 585", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1], "585");
eq("SW_VERSION 585", (html.match(/var SW_VERSION = '(\d+)'/) || [])[1], "585");
truth("evolucao-core.js?v=585 carregado", /<script src="evolucao-core\.js\?v=585"><\/script>/.test(html));
eq("EvolCore 585", E.VERSAO, "585");
truth("Novidades menciona v585", /v585: /.test(html));

/* gráfico */
var graf = trecho("function CvEvolucaoPatrimonio", "function CvPortalNav");
truth("componente do gráfico existe", graf.length > 1000);
truth("seletor de período vem do núcleo (30 dias, Mês atual, No ano, 12 meses, Desde o início)", /E\.PERIODOS|EvolCore\.PERIODOS/.test(graf) && E.PERIODOS.map(function (p) { return p.l; }).join("|") === "30 dias|Mês atual|No ano|12 meses|Desde o início");
truth("mostra rentabilidade e variação do período", /Rentabilidade no período/.test(graf) && /Variação do patrimônio/.test(graf));
truth("R$ respeita Ocultar valores", /oculto/.test(graf) && /•••/.test(graf + trecho("function cvValorCurto", "\n}")));
truth("eixo Y pela escala do núcleo (não começa no zero)", /\.escala\(/.test(graf));
truth("eixo X pelo tempo, rótulos de mês e dica ao tocar", /rotulosTempo\(/.test(graf) && /posX\(/.test(graf) && /onTouch(Start|Move)/.test(graf) && /onMouseMove/.test(graf));
truth("mensagem amigável com poucos pontos", /MIN_PONTOS|< ?3/.test(graf) && /histórico|ainda/i.test(graf));
truth("gráfico sem palavras internas", !INTERNO.test(graf.replace(/\/\*[\s\S]*?\*\//g, "")));
truth("painel usa o componente", /<CvEvolucaoPatrimonio /.test(html));
truth("menu mostra Evolução com a série", /doc\.evolucaoSerie\|\|\(doc\.evolucao&&doc\.evolucao\.length>0\)\)itens\.push\(\{id:"cv-painel-evolucao"/.test(html));

/* projeção do documento do painel: só datas/valores/rentabilidade */
var anexar = trecho("function cvAnexarEvolucao", "function cvEvolucaoFamiliaPortal");
truth("anexo usa paraPortal(serie(...))", /paraPortal\(window\.EvolCore\.serie\(c\._evolGorila\)\)/.test(anexar));
var window = { EvolCore: E };
var cvAnexarEvolucao = new Function("window", anexar + "\nreturn cvAnexarEvolucao;")(window);
function gerar(ini, fim) { var o = [], d = ini, v = 100000; while (d <= fim) { var w = new Date(d + "T12:00:00Z").getUTCDay(); if (w && w !== 6) { o.push({ d: d, v: Math.round(v), r: Math.round((v / 100000 - 1) * 1e6) / 1e6 }); v *= 1.0004; } d = E.somaDias(d, 1); } return o; }
var evol = E.mesclar(null, { portfolio: "Portfólio Interno X", cliente: "Cliente Interno", inicio: "2019-03-01", pontos: gerar("2019-03-01", "2026-12-04") });
var doc = cvAnexarEvolucao({}, { _evolGorila: evol });
truth("doc.evolucaoSerie só tem d, v, r", doc.evolucaoSerie && Object.keys(doc.evolucaoSerie).sort().join(",") === "d,r,v");
truth("nome do portfólio não vai para o painel", JSON.stringify(doc).indexOf("Interno") < 0);
truth("compacto: ≤ 120 meses + ~13 meses diários", doc.evolucaoSerie.d.length <= E.MAX_MENSAL + 1 + 300);
truth("tamanho do campo < 25 KB", JSON.stringify(doc.evolucaoSerie).length < 25000);
eq("sem histórico: sem campo", cvAnexarEvolucao({}, {}).evolucaoSerie, undefined);

/* família: soma, e nada se algum integrante não tem histórico */
truth("família soma os integrantes (deduplicados por id)", /cvEvolucaoFamiliaPortal/.test(html) && /vistos\[/.test(trecho("function cvEvolucaoFamiliaPortal", "\n}")));

/* importação e nuvem */
truth("arquivo evolucao_*.json reconhecido e fora dos proventos", /cvEhArquivoEvolucao=function/.test(html) && /if\(cvEhArquivoEvolucao\(n\)\)return false/.test(html));
truth("reducer EVOL_GORILA mescla com EvolCore.mesclar", /ac\.t==="EVOL_GORILA"/.test(html) && /EvolCore\.mesclar\(/.test(html));
truth("histórico fica em documento separado no Firestore (evol_<id>)", /"evol_"\+/.test(html));
truth("histórico não vai para o localStorage", /k==="_evolGorila"\?undefined:v/.test(html));

/* linha da renda fixa */
var vivo = trecho("function CvLinhaVivo", "var CV_STATUS=");
var rf = (vivo.match(/Renda fixa, fundos e caixa:[^\n]*/) || [""])[0];
truth("linha curta da renda fixa", /Renda fixa, fundos e caixa: \{dm\?"posição de "\+dm\+"\.":"valores da última posição da carteira\."\}/.test(rf));
truth("estimativa pelo CDI clara (não entra no total)", /por dia útil \(estimativa pelo CDI\)/.test(rf));
truth("linha da renda fixa sem palavras internas", rf && !INTERNO.test(rf.replace(/\{\/\*[\s\S]*?\*\/\}/g, "")));
truth("data da posição cai num dia útil (nunca domingo)", (html.match(/dataDoPregao\("B3",_da,Date\.now\(\)\)/g) || []).length === 2);
truth("status da posição sem jargão", /diario:\{l:"Última posição"/.test(html));

/* menu do celular e botão de tema */
truth("menu rola na horizontal", /\.cv-portal-nav-rolo\{[^}]*overflow-x:auto/.test(html) && /className="cv-portal-nav-rolo"/.test(html));
truth("itens do menu não encolhem nem quebram", /\.cv-portal-nav button\{flex:0 0 auto;[^}]*white-space:nowrap/.test(html));
truth("esmaecido nas bordas (branco por cima, só onde ainda há itens)", /\.cv-portal-nav::after\{right:0;background:linear-gradient/.test(html) && /\.cv-portal-nav\.cv-nav-esq::before,\.cv-portal-nav\.cv-nav-dir::after\{opacity:1\}/.test(html));
truth("menu marca a seção visível", /function CvPortalNav/.test(html) && /IntersectionObserver/.test(trecho("function CvPortalNav", "function PainelCliente")) && /<CvPortalNav itens=\{itens\}\/>/.test(html));
truth("botão de tema some com o painel ou a pré-visualização na tela", /body:has\(#cv-portal\) \.cv-theme-toggle,body:has\(#cv-previa-painel\) \.cv-theme-toggle\{display:none!important\}/.test(html));
truth("cvEhPainelCliente reconhece painel/pré-visualização", /getElementById\("cv-previa-painel"\)\|\|document\.getElementById\("cv-portal"\)/.test(html));
truth("pré-visualização acima do botão de tema", /id="cv-previa-painel" style=\{\{position:"fixed",inset:0,zIndex:100001/.test(html));

/* demonstração inventada */
truth("demo do painel tem série inventada", /evolucaoSerie:cvEvolucaoDemo\(\)/.test(html) && /function cvEvolucaoDemo/.test(html));

if (falhas) { console.error("\n" + falhas + " teste(s) falharam"); process.exit(1); }
console.log("\nTodos os testes da v585 do painel passaram");
