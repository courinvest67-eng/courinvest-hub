/* v576: fontes do relatório embutidas e texto em itálico sem letras coladas no PDF.
   Só lê os arquivos do repo; nenhum cliente real, nenhuma rede. */
var fs = require("fs");
var path = require("path");
var html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
var fontes = fs.readFileSync(path.join(__dirname, "relatorio-fontes-core.js"), "utf8");
var n = 0;
function eq(nome, a, b) {
  if (a !== b) { console.error("FALHOU " + nome + " — veio", JSON.stringify(a), "esperado", JSON.stringify(b)); process.exit(1); }
  n++; console.log("OK " + nome);
}
function truth(nome, cond) {
  if (!cond) { console.error("FALHOU " + nome); process.exit(1); }
  n++; console.log("OK " + nome);
}
truth("relatorio-fontes-core embute woff2", /data:font\/woff2;base64,/.test(fontes));
truth("Cormorant itálico embutido", /font-family:'Cormorant Garamond';font-style:italic/.test(fontes));
truth("Cormorant romano embutido", /font-family:'Cormorant Garamond';font-style:normal/.test(fontes));
truth("Outfit embutido", /font-family:'Outfit'/.test(fontes));
truth("JetBrains Mono embutido", /font-family:'JetBrains Mono'/.test(fontes));
truth("sem URL do Google nos woff2 embutidos", fontes.indexOf("fonts.gstatic.com") < 0);
truth("index carrega relatorio-fontes-core da mesma versão", /relatorio-fontes-core\.js\?v=576/.test(html));
truth("cssDark usa fontes embutidas", /cssDark='<style>'\+_cvCssFontesRelatorio\(\)/.test(html));
truth("cv-lead com letter-spacing e word-spacing normal", /\.cv-lead\{[^}]*letter-spacing:normal;word-spacing:normal/.test(html));
truth("citação em itálico também com espaçamento normal", /\.cv-pullquote-text\{[^}]*letter-spacing:normal/.test(html));
truth("espera as faces (Cormorant itálico incluso) antes de capturar", /_cvEsperarFontesRelatorio/.test(html) && /italic 500 17px "Cormorant Garamond"/.test(html));
truth("baixar PDF também gera no iframe isolado", /_gerarPdfLinkCourinvestInner\(null,htmlContent,nomeArquivo\|\|"relatorio\.pdf",\{ping:Date\.now\(\),abort:false,motivo:"",isolado:true\}\)/.test(html));
eq("CV_VERSAO 576", (html.match(/var CV_VERSAO="(\d+)"/) || [])[1], "576");
console.log(n + " checks ok");
