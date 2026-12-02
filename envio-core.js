/* Courinvest Hub — estado do envio dos relatórios mensais (v574).
   Funções puras, sem dependências: rodam no navegador (window.EnvioCore) e no teste (require).
   Regra central: um relatório só conta como "enviado" depois que o e-mail saiu de fato
   (o EmailJS confirmou). Enquanto isso, o item passa por etapas visíveis e fica guardado numa
   fila no aparelho (localStorage) — se o app fechar no meio, ao abrir de novo dá para retomar.
   Nada daqui aparece para o cliente. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.EnvioCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var PREFIXO = "cvFilaEnvio:";
  /* Etapas em andamento (o aparelho está trabalhando nelas agora). */
  var PARADO_MS = 120000; /* item "em andamento" sem sinal de vida há 2 min = sessão morta */
  var ATIVAS = ["preparando", "gerando-pdf", "subindo-pdf", "enviando-email"];
  /* Etapas finais/paradas. */
  var ETAPAS = ATIVAS.concat(["na-fila", "enviado", "erro", "interrompido", "incerto"]);

  function chaveFila(mes) { return PREFIXO + String(mes || ""); }

  function filaVazia(mes) { return { mes: String(mes || ""), itens: {} }; }

  function lerFila(storage, mes) {
    try {
      var raw = storage && storage.getItem(chaveFila(mes));
      if (!raw) return filaVazia(mes);
      var f = JSON.parse(raw);
      if (!f || typeof f !== "object" || !f.itens || typeof f.itens !== "object") return filaVazia(mes);
      f.mes = String(mes || "");
      return f;
    } catch (e) { return filaVazia(mes); }
  }

  function gravarFila(storage, fila) {
    try { if (storage && fila) storage.setItem(chaveFila(fila.mes), JSON.stringify(fila)); return true; } catch (e) { return false; }
  }

  function copia(fila) { return { mes: fila.mes, itens: JSON.parse(JSON.stringify(fila.itens || {})) }; }

  function item(fila, id) { return (fila && fila.itens && fila.itens[id]) || null; }

  function estaAtivo(it) { return !!(it && ATIVAS.indexOf(it.etapa) >= 0); }

  /* Pode começar um envio agora? Nunca dois ao mesmo tempo para o mesmo cliente, e nunca de novo
     um que já saiu, a não ser que seja um "reenviar" explícito. "incerto" (o app fechou enquanto
     o e-mail estava sendo enviado) também pede confirmação explícita. */
  function podeIniciar(fila, id, opts) {
    opts = opts || {};
    var it = item(fila, id);
    if (!it) return { ok: true };
    /* em andamento nesta sessão, ou em outra aba aberta que deu sinal de vida há pouco */
    if (estaAtivo(it) && (it.sessao === opts.sessao || (opts.agora && opts.agora - (it.atualizado || 0) < PARADO_MS))) return { ok: false, motivo: "ja-enviando" };
    if (it.etapa === "enviado" && !opts.reenvio) return { ok: false, motivo: "ja-enviado" };
    if (it.etapa === "incerto" && !opts.confirmouIncerto) return { ok: false, motivo: "incerto" };
    return { ok: true };
  }

  function por(fila, id, campos, agora) {
    var f = copia(fila);
    var ant = f.itens[id] || { id: id, tentativas: 0 };
    var novo = Object.assign({}, ant, campos, { id: id, atualizado: agora || Date.now() });
    f.itens[id] = novo;
    return f;
  }

  /* Coloca vários clientes na fila (envio em lote): quem já saiu ou está em andamento fica como está. */
  function enfileirar(fila, lista, agora) {
    var f = copia(fila);
    (lista || []).forEach(function (x) {
      var it = f.itens[x.id];
      if (it && (it.etapa === "enviado" || estaAtivo(it))) return;
      f.itens[x.id] = Object.assign({}, it || { tentativas: 0 }, { id: x.id, nome: x.nome || "", etapa: "na-fila", erro: "", atualizado: agora || Date.now() });
    });
    return f;
  }

  function iniciar(fila, id, nome, sessao, agora, canal) {
    var ant = item(fila, id) || {};
    return por(fila, id, { nome: nome || ant.nome || "", etapa: "preparando", sessao: sessao || "", inicio: agora || Date.now(), erro: "", pagina: 0, total: 0, canal: canal || "email", tentativas: (ant.tentativas || 0) + 1, enviadoEm: ant.enviadoEm || null }, agora);
  }

  function etapa(fila, id, nomeEtapa, extra, agora) {
    if (ETAPAS.indexOf(nomeEtapa) < 0) throw new Error("etapa desconhecida: " + nomeEtapa);
    return por(fila, id, Object.assign({ etapa: nomeEtapa }, extra || {}), agora);
  }

  function concluir(fila, id, modoPdf, agora) {
    return por(fila, id, { etapa: "enviado", modoPdf: modoPdf || "", erro: "", enviadoEm: agora || Date.now() }, agora);
  }

  function falhar(fila, id, msg, agora) {
    return por(fila, id, { etapa: "erro", erro: String(msg || "falha desconhecida").slice(0, 300) }, agora);
  }

  /* "incerto": o EmailJS não respondeu (ou o app fechou enquanto esperava a resposta) — o e-mail pode
     ter saído. Não marca enviado e não reenvia sozinho. */
  function incerto(fila, id, msg, agora) {
    return por(fila, id, { etapa: "incerto", erro: String(msg || "").slice(0, 300) }, agora);
  }

  function remover(fila, id) { var f = copia(fila); delete f.itens[id]; return f; }

  /* Ao abrir o app: o que estava em andamento numa sessão que não existe mais (app fechado,
     recarregado, aparelho reiniciado) vira "interrompido" — seguro retomar — ou, se já estava
     enviando o e-mail, "incerto" (pode ter saído). */
  function recuperar(fila, sessaoAtual, agora) {
    var f = copia(fila), mudou = false, t = agora || Date.now();
    Object.keys(f.itens).forEach(function (id) {
      var it = f.itens[id];
      if (!estaAtivo(it) || it.sessao === sessaoAtual) return;
      if (t - (it.atualizado || 0) < PARADO_MS) return; /* outra aba ainda trabalhando nele */
      mudou = true;
      f.itens[id] = Object.assign({}, it, it.etapa === "enviando-email"
        ? { etapa: "incerto", erro: "o app fechou enquanto o e-mail estava sendo enviado" }
        : { etapa: "interrompido", erro: "o app fechou antes de terminar" }, { atualizado: agora || Date.now() });
    });
    return { fila: f, mudou: mudou };
  }

  /* Quem dá para retomar com um toque (sem risco de e-mail em dobro). */
  function paraRetomar(fila) {
    return Object.keys((fila && fila.itens) || {}).map(function (k) { return fila.itens[k]; })
      .filter(function (it) { return it.etapa === "na-fila" || it.etapa === "interrompido"; })
      .sort(function (a, b) { return (a.atualizado || 0) - (b.atualizado || 0); });
  }

  function comEtapa(fila, etapas) {
    return Object.keys((fila && fila.itens) || {}).map(function (k) { return fila.itens[k]; })
      .filter(function (it) { return etapas.indexOf(it.etapa) >= 0; });
  }

  function enviadoNaFila(fila, id) { var it = item(fila, id); return !!(it && it.etapa === "enviado"); }

  /* Texto curto para a linha do cliente no painel de envio. */
  function rotulo(it) {
    if (!it) return "";
    switch (it.etapa) {
      case "na-fila": return "⏳ na fila";
      case "preparando": return "⏳ montando o relatório…";
      case "gerando-pdf": return "⏳ gerando PDF" + (it.total ? " · pág " + Math.min(it.pagina || 0, it.total) + "/" + it.total : "…");
      case "subindo-pdf": return "⏳ salvando o PDF…";
      case "enviando-email": return "📧 enviando e-mail…";
      case "enviado": return "✅ enviado";
      case "erro": return "❌ não enviado" + (it.erro ? ": " + it.erro : "");
      case "interrompido": return "⚠ interrompido — toque em retomar";
      case "incerto": return "⚠ pode ter saído — confira no Gmail (Enviados) antes de reenviar";
      default: return "";
    }
  }

  /* Percentual aproximado para a barra de progresso. */
  function progresso(it) {
    if (!it) return 0;
    if (it.etapa === "enviado") return 100;
    if (it.etapa === "preparando") return 5;
    if (it.etapa === "gerando-pdf") return 10 + Math.round(75 * (it.total ? Math.min(it.pagina || 0, it.total) / it.total : 0));
    if (it.etapa === "subindo-pdf") return 88;
    if (it.etapa === "enviando-email") return 95;
    return 0;
  }

  /* Vigia que só conta tempo com o app aberto e acordado. Antes, ao voltar de segundo plano (tela
     apagada, troca de app), o vigia via "parado há 5 minutos" e desistia do PDF na hora — agora o
     tempo em que a página estava escondida ou congelada não conta. Cada tique: dt desde o anterior;
     se a página está escondida ou o intervalo foi grande demais (o Android congelou a aba), ignora. */
  function vigiaNovo(agora) { return { ultimo: agora, parado: 0, total: 0, pausas: 0 }; }
  function vigiaTique(v, agora, visivel, maxTique) {
    var dt = agora - v.ultimo, lim = maxTique || 10000;
    var n = { ultimo: agora, parado: v.parado, total: v.total, pausas: v.pausas };
    if (!visivel || dt > lim || dt < 0) { n.pausas = v.pausas + 1; return n; }
    n.parado = v.parado + dt; n.total = v.total + dt;
    return n;
  }
  function vigiaAvancou(v) { return { ultimo: v.ultimo, parado: 0, total: v.total, pausas: v.pausas }; }
  /* Desistir? limites em ms de tempo "acordado". */
  function vigiaEstourou(v, limParado, limTotal) {
    if (v.parado > limParado) return "parado";
    if (v.total > limTotal) return "total";
    return "";
  }

  /* Escala do html2canvas: celular usa menos pixels (mais rápido), sem perder a leitura. */
  function escalaPdf(larguraTela, paginas) {
    if (larguraTela < 768) return 1.2;
    if (paginas > 14) return 1.2;
    return 1.5;
  }

  /* Hash do relatório (FNV-1a 32 bits, duas passadas com sementes diferentes = 64 bits em hex).
     Usado para reaproveitar o PDF já salvo quando o relatório não mudou. */
  function hashTexto(s) {
    s = String(s || "");
    var h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x9e3779b9;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= c; h2 = Math.imul(h2, 0x5bd1e995) >>> 0; h2 ^= h2 >>> 15;
    }
    var hx = function (n) { return ("0000000" + (n >>> 0).toString(16)).slice(-8); };
    return hx(h1) + hx(h2) + "-" + s.length.toString(36);
  }

  /* O que entra no hash: o HTML do relatório + a versão do gerador de PDF (mudou o gerador,
     gera de novo). */
  function hashRelatorio(html, versaoGerador) { return hashTexto(String(versaoGerador || "") + "|" + String(html || "")); }

  /* Tira do HTML o que muda a cada geração sem mudar o conteúdo: a data "Gerado em" da capa e os ids
     dos gráficos (feitos com a hora, ex. id="g1796167939124"). */
  function normalizarParaHash(html) {
    return String(html || "").replace(/Gerado em [^<]*/g, "Gerado em").replace(/\bg1\d{12}\b/g, "g");
  }

  /* O PDF salvo serve? Só se o hash gravado nos metadados do arquivo for idêntico. */
  function pdfReaproveitavel(meta, hash) {
    var cm = meta && meta.customMetadata;
    return !!(hash && cm && cm.cvHash && cm.cvHash === hash);
  }

  /* Resultado do envio por WhatsApp: só conta como enviado se o WhatsApp abriu de fato. */
  function resultadoWhatsapp(temDestino, abriu) {
    if (!temDestino) return { ok: false, erro: "sem e-mail e sem WhatsApp cadastrados" };
    if (!abriu) return { ok: false, erro: "o navegador não abriu o WhatsApp — toque em reenviar" };
    return { ok: true };
  }

  return {
    PREFIXO: PREFIXO, PARADO_MS: PARADO_MS, ATIVAS: ATIVAS, ETAPAS: ETAPAS,
    chaveFila: chaveFila, filaVazia: filaVazia, lerFila: lerFila, gravarFila: gravarFila,
    item: item, estaAtivo: estaAtivo, podeIniciar: podeIniciar, enfileirar: enfileirar,
    iniciar: iniciar, etapa: etapa, concluir: concluir, falhar: falhar, incerto: incerto, remover: remover,
    recuperar: recuperar, paraRetomar: paraRetomar, comEtapa: comEtapa, enviadoNaFila: enviadoNaFila,
    rotulo: rotulo, progresso: progresso,
    vigiaNovo: vigiaNovo, vigiaTique: vigiaTique, vigiaAvancou: vigiaAvancou, vigiaEstourou: vigiaEstourou,
    escalaPdf: escalaPdf, hashTexto: hashTexto, hashRelatorio: hashRelatorio, normalizarParaHash: normalizarParaHash, pdfReaproveitavel: pdfReaproveitavel,
    resultadoWhatsapp: resultadoWhatsapp
  };
});
