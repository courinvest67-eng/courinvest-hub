/* Teste do envio dos relatórios (v574): "enviado" só depois do e-mail sair, fila no aparelho,
   retomar, trava contra envio em dobro, vigia que não conta o app em segundo plano e reaproveitamento
   do PDF. Só dados inventados, sem rede. */
var E = require("./envio-core.js");
var fs = require("fs");
var falhas = 0;
function eq(nome, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }
function truth(nome, c) { if (!c) { falhas++; console.error("FALHOU " + nome); } else console.log("ok " + nome); }

/* armazenamento falso (localStorage) */
function Mem() { var d = {}; return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; }, setItem: function (k, v) { d[k] = String(v); }, removeItem: function (k) { delete d[k]; }, _d: d }; }

var T = 1000000, S1 = "sessaoA", S2 = "sessaoB";
var mem = Mem();

/* 1. Fila vazia / leitura defensiva */
var f = E.lerFila(mem, "2026-11");
eq("fila nova vazia", f, { mes: "2026-11", itens: {} });
mem.setItem(E.chaveFila("2026-11"), "{lixo");
eq("JSON quebrado vira fila vazia", E.lerFila(mem, "2026-11").itens, {});

/* 2. Etapas: nada é "enviado" até concluir */
f = E.iniciar(E.filaVazia("2026-11"), "c1", "Cliente Um", S1, T, "email");
eq("iniciar → preparando", E.item(f, "c1").etapa, "preparando");
truth("iniciar não marca enviado", !E.enviadoNaFila(f, "c1"));
f = E.etapa(f, "c1", "gerando-pdf", { pagina: 3, total: 16 }, T + 1);
eq("rótulo com página", E.rotulo(E.item(f, "c1")), "⏳ gerando PDF · pág 3/16");
truth("progresso entre 10 e 85", E.progresso(E.item(f, "c1")) > 10 && E.progresso(E.item(f, "c1")) < 85);
f = E.etapa(f, "c1", "subindo-pdf", {}, T + 2);
f = E.etapa(f, "c1", "enviando-email", {}, T + 3);
eq("rótulo enviando e-mail", E.rotulo(E.item(f, "c1")), "📧 enviando e-mail…");
truth("enviando e-mail ainda não é enviado", !E.enviadoNaFila(f, "c1"));
f = E.concluir(f, "c1", "completo", T + 4);
truth("concluir → enviado", E.enviadoNaFila(f, "c1"));
eq("modo do PDF guardado", E.item(f, "c1").modoPdf, "completo");
var lancou = false; try { E.etapa(f, "c1", "inventada"); } catch (e) { lancou = true; }
truth("etapa desconhecida é recusada", lancou);

/* 3. Falha do EmailJS: fica não enviado, com motivo, e pode tentar de novo */
var g = E.iniciar(E.filaVazia("2026-11"), "c2", "Cliente Dois", S1, T, "email");
g = E.falhar(g, "c2", "EmailJS: Serviço indisponível", T + 5);
truth("falha não marca enviado", !E.enviadoNaFila(g, "c2"));
truth("rótulo de erro mostra o motivo", /não enviado: EmailJS: Serviço indisponível/.test(E.rotulo(E.item(g, "c2"))));
eq("depois da falha pode tentar de novo", E.podeIniciar(g, "c2", { sessao: S1, agora: T + 6 }).ok, true);
g = E.iniciar(g, "c2", "Cliente Dois", S1, T + 7, "email");
eq("nova tentativa conta tentativas", E.item(g, "c2").tentativas, 2);
eq("nova tentativa limpa o erro", E.item(g, "c2").erro, "");

/* 4. Trava contra envio em dobro */
eq("mesma sessão, em andamento → bloqueia", E.podeIniciar(g, "c2", { sessao: S1, agora: T + 8 }).motivo, "ja-enviando");
eq("outra aba com sinal de vida recente → bloqueia", E.podeIniciar(g, "c2", { sessao: S2, agora: T + 8 + 60000 }).motivo, "ja-enviando");
eq("já enviado sem pedir reenvio → bloqueia", E.podeIniciar(f, "c1", { sessao: S1, agora: T + 9 }).motivo, "ja-enviado");
eq("reenviar explícito → pode", E.podeIniciar(f, "c1", { sessao: S1, agora: T + 9, reenvio: true }).ok, true);

/* 5. Gravação no aparelho e recuperação depois de fechar o app */
var h = E.filaVazia("2026-11");
h = E.enfileirar(h, [{ id: "a", nome: "A" }, { id: "b", nome: "B" }, { id: "c", nome: "C" }, { id: "d", nome: "D" }], T);
h = E.concluir(E.iniciar(h, "a", "A", S1, T), "a", "completo", T + 10);
h = E.etapa(E.iniciar(h, "b", "B", S1, T + 11), "b", "gerando-pdf", { pagina: 2, total: 10 }, T + 12);
h = E.etapa(E.iniciar(h, "c", "C", S1, T + 13), "c", "enviando-email", {}, T + 14);
truth("gravar no localStorage", E.gravarFila(mem, h));
var lida = E.lerFila(mem, "2026-11");
eq("fila lida igual à gravada", lida.itens, h.itens);
var cedo = E.recuperar(lida, S2, T + 30000);
eq("outra aba ainda viva: não mexe", cedo.mudou, false);
var rec = E.recuperar(lida, S2, T + 14 + E.PARADO_MS + 1);
truth("recuperar mudou", rec.mudou);
eq("PDF pela metade → interrompido", E.item(rec.fila, "b").etapa, "interrompido");
eq("app fechou enviando e-mail → incerto (pode ter saído)", E.item(rec.fila, "c").etapa, "incerto");
eq("enviado continua enviado", E.item(rec.fila, "a").etapa, "enviado");
eq("na fila continua na fila", E.item(rec.fila, "d").etapa, "na-fila");
eq("retomar: na fila + interrompido (nunca o incerto)", E.paraRetomar(rec.fila).map(function (x) { return x.id; }).sort(), ["b", "d"]);
eq("incerto exige confirmação", E.podeIniciar(rec.fila, "c", { sessao: S2, agora: T + E.PARADO_MS * 2 }).motivo, "incerto");
eq("incerto confirmado → pode", E.podeIniciar(rec.fila, "c", { sessao: S2, agora: T + E.PARADO_MS * 2, confirmouIncerto: true }).ok, true);
eq("mesma sessão não é recuperada", E.recuperar(h, S1, T + E.PARADO_MS * 3).mudou, false);
var enf2 = E.enfileirar(rec.fila, [{ id: "a", nome: "A" }, { id: "b", nome: "B" }], T + 99);
eq("enfileirar de novo não desfaz o enviado", E.item(enf2, "a").etapa, "enviado");
eq("remover (desmarcar) tira da fila", E.item(E.remover(rec.fila, "a"), "a"), null);

/* 6. Vigia: tempo com o app em segundo plano ou congelado não conta */
var v = E.vigiaNovo(0);
v = E.vigiaTique(v, 3000, true); v = E.vigiaTique(v, 6000, true);
eq("vigia conta tempo visível", [v.parado, v.total], [6000, 6000]);
v = E.vigiaTique(v, 9000, false);
eq("escondido não conta", [v.parado, v.total, v.pausas], [6000, 6000, 1]);
v = E.vigiaTique(v, 309000, true);
eq("aba congelada (salto de 5 min) não conta", [v.parado, v.total, v.pausas], [6000, 6000, 2]);
eq("sem estouro depois de voltar", E.vigiaEstourou(v, 90000, 480000), "");
v = E.vigiaAvancou(v);
eq("página avançou zera o parado", [v.parado, v.total], [0, 6000]);
var w = E.vigiaNovo(0); for (var i = 1; i <= 31; i++) w = E.vigiaTique(w, i * 3000, true);
eq("travado de verdade (93s acordado) estoura", E.vigiaEstourou(w, 90000, 480000), "parado");

/* 7. Escala e hash/reaproveitamento do PDF */
eq("celular 1.2", E.escalaPdf(412, 16), 1.2);
eq("computador relatório curto 1.5", E.escalaPdf(1366, 10), 1.5);
eq("computador relatório longo 1.2", E.escalaPdf(1366, 20), 1.2);
var h1 = E.hashRelatorio("<html>relatório X</html>", "pdf-574"), h2 = E.hashRelatorio("<html>relatório X</html>", "pdf-574");
eq("hash estável", h1, h2);
truth("hash muda com o conteúdo", h1 !== E.hashRelatorio("<html>relatório Y</html>", "pdf-574"));
truth("hash muda com a versão do gerador", h1 !== E.hashRelatorio("<html>relatório X</html>", "pdf-575"));
eq("normalizar: data da capa e ids de gráfico não contam", E.normalizarParaHash('<div>Gerado em 01/12/2026</div><svg id="g1796167939124"><use href="#g1796167939124"/></svg>'), E.normalizarParaHash('<div>Gerado em 02/12/2026 08:00</div><svg id="g1796167939268"><use href="#g1796167939268"/></svg>'));
truth("normalizar: valores continuam contando", E.normalizarParaHash("<td>R$ 1.000,00</td>") !== E.normalizarParaHash("<td>R$ 1.000,01</td>"));
truth("reaproveita só com hash igual", E.pdfReaproveitavel({ customMetadata: { cvHash: h1 } }, h1) && !E.pdfReaproveitavel({ customMetadata: { cvHash: "outro" } }, h1) && !E.pdfReaproveitavel({}, h1) && !E.pdfReaproveitavel({ customMetadata: { cvHash: h1 } }, ""));

/* 8. WhatsApp: só conta como enviado se abriu */
eq("WhatsApp abriu", E.resultadoWhatsapp(true, true).ok, true);
eq("WhatsApp bloqueado", E.resultadoWhatsapp(true, false).ok, false);
eq("sem e-mail e sem WhatsApp", E.resultadoWhatsapp(false, false).erro, "sem e-mail e sem WhatsApp cadastrados");

/* 9. index.html: o "enviado" só depois do e-mail sair; tela acesa; atualização do app segura; versão */
var html = fs.readFileSync(__dirname + "/index.html", "utf8");
var swv = (html.match(/var SW_VERSION = '(\d+)'/) || [])[1];
truth("envio-core.js carregado com a versão", html.indexOf('<script src="envio-core.js?v=' + swv + '"></script>') >= 0);
var ini = html.indexOf("var enviarRelatorioParaCliente=function(cl,onDone,opts){");
var fim = html.indexOf("var enviarLista=function(lista,opts){");
var corpo = html.slice(ini, fim);
truth("função de envio encontrada", ini > 0 && fim > ini);
var iSend = corpo.indexOf("return sendReportEmail(");
var iMarca = corpo.indexOf("registrarPublicado(cl)");
truth("registrarPublicado só depois do sendReportEmail resolver (não no clique)", iSend > 0 && iMarca > iSend && corpo.slice(0, iSend).indexOf("registrarPublicado(") < 0 && corpo.slice(0, iSend).indexOf("sRelEnviados(") < 0);
truth("publicado/push só dentro de registrarPublicado", (html.match(/publicado: true,/g) || []).length === 1 && html.indexOf("var registrarPublicado=function(cl){") >= 0);
truth("e-mail: concluir na fila só no sucesso", /\.then\(function\(modoPdf\)\{\s*\/\*[^*]*\*\/\s*registrarPublicado\(cl\);\s*filaAtualizar\(function\(f\)\{return EC\.concluir/.test(corpo));
truth("falha do e-mail: falhar/incerto, sem registrar", /function\(e\)\{\s*var msg=[\s\S]{0,200}EC\.incerto[\s\S]{0,200}EC\.falhar/.test(corpo));
truth("tela acesa (Wake Lock) e reaquisição ao voltar", html.indexOf('navigator.wakeLock.request("screen")') >= 0 && /visibilitychange[\s\S]{0,400}pedir\(\)/.test(html));
truth("aviso “Mantenha o Hub aberto até concluir”", html.indexOf("Mantenha o Hub aberto até concluir.") >= 0);
truth("service worker não recarrega no meio do envio", html.indexOf("if(window._cvEnvioEmAndamento){ window._cvRecarregarDepoisDoEnvio = true;") >= 0);
truth("vigia do PDF usa tempo acordado", html.indexOf("EC.vigiaTique(v,agora,") >= 0 && html.indexOf("_ECh.vigiaTique(_vh,") >= 0);
truth("PDF do envio em iframe isolado", html.indexOf("isolado:true,onProgresso:_progPdf") >= 0 && html.indexOf("const _montarIframePdf=function(html){") >= 0);
truth("pré-visualização continua sem gravar e sem e-mail real", /if\(window\._cvPreview\)return \(typeof window\._cvPreviewEmailStub/.test(html) && /window\._fbDB&&!window\._cvPreview/.test(html));
truth("lote não para no primeiro erro (segue para o próximo)", /enviarRelatorioParaCliente\(cl,null,opts\)\.then\(function\(r\)\{if\(r&&r\.ok\)res\.ok\+\+;else if[^;]*;else res\.falha\+\+;setTimeout\(proximo,300\);\}\)/.test(html));
truth("botão de lote travado durante envio", html.indexOf("<button disabled={!!relEnviando||preparando} onClick={function(){\n                if(relEnviando||preparando)return;") >= 0);
/* textos novos do painel: nenhum termo interno vai para o cliente (só o consultor vê o painel), mas o e-mail não mudou */
var tpl = html.slice(html.indexOf("var templateParams={"), html.indexOf("var templateParams={") + 900);
truth("e-mail: mesmos campos de antes (sem taxa/termos internos)", /to_email:_dest\.texto/.test(tpl) && !/Gorila|importad|extrato|difere|taxa|fee/i.test(tpl.replace(/\/\*[\s\S]*?\*\//g, "")));

if (falhas) { console.error("\n" + falhas + " falha(s)"); process.exit(1); }
console.log("\nTodos os testes do envio passaram.");
