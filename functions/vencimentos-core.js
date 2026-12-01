/* Courinvest Hub — vencimentos de renda fixa e avisos (v566).
   Funções puras, sem dependências: rodam no navegador (window.VencCore) e na Cloud Function
   (require). A cópia em functions/vencimentos-core.js tem que ser idêntica (o teste confere).
   Nada daqui vai para o cliente: os avisos são só para os aparelhos do consultor. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VencCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var TZ = "America/Sao_Paulo";
  var RF_TYPES = ["cdb", "lci", "lca", "lc", "cri", "cra", "tesouro", "deb", "debi", "coe"];
  var TIPO_LABEL = { cdb: "CDB", lci: "LCI", lca: "LCA", lc: "LC", cri: "CRI", cra: "CRA", tesouro: "Tesouro", deb: "Debênture", debi: "Deb. Incentivada", coe: "COE" };
  var MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  var STATUS_LABEL = { contatar: "Contatar", destino: "Destino definido", liquidacao: "Aguardando liquidação", reinvestido: "Reinvestido" };

  function pad(n) { return String(n).padStart(2, "0"); }
  function okAno(y) { return y >= 2000 && y <= 2100; }

  /* Mesma regra do Hub (normVencData): serial do Excel, AAAA-MM-DD, DD/MM/AAAA, MM/AAAA (último dia). */
  function normVencData(v) {
    if (v == null || v === "") return "";
    var fromDate = function (dt) { return (!dt || isNaN(dt.getTime()) || !okAno(dt.getFullYear())) ? "" : dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()); };
    if (v instanceof Date) return fromDate(v);
    var s = String(v).trim(); if (!s) return "";
    if (/^\d+(\.\d+)?$/.test(s)) {
      var n = parseFloat(s);
      if (n > 20000 && n < 80000) { var d0 = new Date(Math.round((n - 25569) * 864e5)); return okAno(d0.getUTCFullYear()) ? d0.getUTCFullYear() + "-" + pad(d0.getUTCMonth() + 1) + "-" + pad(d0.getUTCDate()) : ""; }
      return "";
    }
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return okAno(+m[1]) ? m[1] + "-" + m[2] + "-" + m[3] : "";
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/);
    if (m) { var y = m[3].length === 2 ? 2000 + (+m[3]) : +m[3], mo = +m[2], dd = +m[1]; if (mo < 1 || mo > 12 || dd < 1 || dd > 31 || !okAno(y)) return ""; return y + "-" + pad(mo) + "-" + pad(dd); }
    m = s.match(/^(\d{1,2})[\/-](\d{4})$/);
    if (m) { var mo2 = +m[1]; if (mo2 < 1 || mo2 > 12 || !okAno(+m[2])) return ""; return m[2] + "-" + pad(mo2) + "-" + pad(new Date(+m[2], mo2, 0).getDate()); }
    return fromDate(new Date(s));
  }

  /* Data no nome do ativo, quando a planilha não traz a coluna (mesma regra do Hub). */
  function inferVencNome(a) {
    var txt = String((a && a.nm) || "") + " " + String((a && a.tk) || "");
    var m = txt.match(/\b(\d{1,2}[\/.-]\d{1,2}[\/.-](?:\d{4}|\d{2}))\b/);
    if (m) { var i1 = normVencData(m[1]); if (i1) return i1; }
    m = txt.match(/\b(0?[1-9]|1[0-2])\/(20\d{2})\b/);
    if (m) { var i2 = normVencData(m[1] + "/" + m[2]); if (i2) return i2; }
    m = txt.match(/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\/(20\d{2})\b/i);
    if (m) { var mmo = MESES[m[1].toLowerCase()], yy = +m[2]; if (mmo && okAno(yy)) return yy + "-" + pad(mmo) + "-" + pad(new Date(yy, mmo, 0).getDate()); }
    var low = txt.toLowerCase();
    if (/tesouro|ntn|lft|ltn/.test(low) && !/renda\+|educa\+|reserva\+/.test(low)) {
      var ym = low.match(/\b(20[2-6]\d)\b/);
      if (ym) {
        var y = +ym[1];
        if (/selic|lft/.test(low)) return y + "-03-01";
        if (/ipca|ntn-?b/.test(low)) { var mp = { 2026: "08-15", 2027: "05-15", 2028: "08-15", 2029: "05-15", 2030: "08-15", 2032: "08-15", 2033: "05-15", 2035: "05-15", 2040: "08-15", 2045: "05-15", 2050: "08-15", 2055: "05-15", 2060: "08-15" }; return mp[y] ? y + "-" + mp[y] : ""; }
        if (/prefix|ltn|ntn-?f/.test(low)) return y + "-01-01";
      }
    }
    return "";
  }

  function chaveVencAtivo(a) { return String((a && (a.tk || a.nm)) || "") + "|" + String((a && a.inst) || ""); }

  /* Ordem: data digitada no Hub (c.vencManual) → coluna Vencimento da planilha → nome do ativo. */
  function resolveVencAtivo(c, a) {
    var man = c && c.vencManual && c.vencManual[chaveVencAtivo(a)];
    if (man) { var im = normVencData(man); if (im) return { iso: im, origem: "manual" }; }
    var col = normVencData(a && a.venc); if (col) return { iso: col, origem: (a && a._vencAprox) ? "nome" : "planilha" };
    var inf = inferVencNome(a); if (inf) return { iso: inf, origem: "nome" };
    return null;
  }

  /* "Hoje" no fuso de São Paulo, como AAAA-MM-DD (a Cloud Function roda em UTC). */
  function hojeISO(agora, tz) {
    var dt = agora instanceof Date ? agora : new Date(agora == null ? Date.now() : agora);
    try {
      var p = new Intl.DateTimeFormat("en-CA", { timeZone: tz || TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(dt);
      var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
      if (o.year && o.month && o.day) return o.year + "-" + o.month + "-" + o.day;
    } catch (e) { /* sem Intl com fuso: cai na data local */ }
    return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate());
  }
  /* Dias de calendário entre duas datas AAAA-MM-DD (vence hoje = 0, amanhã = 1, ontem = -1). */
  function diasEntre(deIso, ateIso) {
    var a = String(deIso || "").match(/^(\d{4})-(\d{2})-(\d{2})/), b = String(ateIso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!a || !b) return null;
    return Math.round((Date.UTC(+b[1], +b[2] - 1, +b[3]) - Date.UTC(+a[1], +a[2] - 1, +a[3])) / 864e5);
  }
  /* Atalho para a tela: dias até o vencimento contando a partir de hoje no fuso de São Paulo. */
  function diasAte(iso, agora) { return diasEntre(hojeISO(agora), normVencData(iso) || iso); }

  function clienteAtivo(c) { return !!c && c.status !== "inativo" && c.status !== "encerrado" && !c._excluido; }

  /* Junta os vencimentos de todos os clientes ativos, como a aba Vencimentos:
     1) ativos importados do Gorila com posição; 2) renda fixa lançada à mão na ficha;
     3) títulos já vencidos que saíram da carteira mas ainda não foram marcados "Reinvestido".
     ativosMap (opcional) = doc workspaces/main_ativos ({[clienteId]:{ativos:[...]}}), usado pela Cloud Function. */
  function coletarItens(clientes, ativosMap, hoje) {
    var hojeI = hoje || hojeISO();
    var out = [], vistos = {};
    (clientes || []).forEach(function (c) {
      if (!clienteAtivo(c)) return;
      var ai = (c._ativosImport && c._ativosImport.length) ? c._ativosImport : ((ativosMap && ativosMap[c.id] && ativosMap[c.id].ativos) || []);
      var ops = c.vencOperacional || {};
      ai.forEach(function (a) {
        if (!a || RF_TYPES.indexOf(a.tp) < 0) return;
        if (a._liquidado || !(+a.posR > 0)) return;
        var rv = resolveVencAtivo(c, a); if (!rv) return;
        var chave = chaveVencAtivo(a);
        var op = ops[chave] || null;
        vistos[c.id + "|" + chave] = true;
        out.push({ key: c.id + "|" + chave + "|" + rv.iso, clienteId: c.id, cliente: c.nome || "Cliente", ativo: a.nm || a.tk || "Ativo de renda fixa", tipo: a.tp, tipoLabel: TIPO_LABEL[a.tp] || a.tp, inst: a.inst || "", valor: +a.posR || 0, vencIso: rv.iso, origemData: rv.origem, dias: diasEntre(hojeI, rv.iso), status: op ? (op.status || "contatar") : "", fonte: "gorila", chave: chave });
      });
      (c.rendaFixa || []).forEach(function (a) {
        var iso = normVencData(a && a.dataVenc); if (!iso) return;
        var chaveN = "rf:" + (a.id || a.nm || "");
        var opN = ops[chaveN] || null;
        out.push({ key: c.id + "|" + chaveN + "|" + iso, clienteId: c.id, cliente: c.nome || "Cliente", ativo: a.nm || a.tk || "Ativo de renda fixa", tipo: a.tp, tipoLabel: TIPO_LABEL[a.tp] || a.tp || "Renda fixa", inst: a.inst || "", valor: +(a.valorAtual || a.saldo || a.valorAporte) || 0, vencIso: iso, origemData: "manual", dias: diasEntre(hojeI, iso), status: opN ? (opN.status || "contatar") : "", fonte: "nativo", chave: chaveN });
      });
      Object.keys(ops).forEach(function (chave) {
        var op = ops[chave];
        if (!op || vistos[c.id + "|" + chave] || chave.indexOf("rf:") === 0) return;
        var iso = normVencData(op.vencIso); if (!iso) return;
        out.push({ key: c.id + "|" + chave + "|" + iso, clienteId: c.id, cliente: c.nome || "Cliente", ativo: op.ativo || chave.split("|")[0], tipo: op.tipo || "", tipoLabel: op.tipoLabel || TIPO_LABEL[op.tipo] || "Renda fixa", inst: op.inst || "", valor: +op.valor || 0, vencIso: iso, origemData: "acompanhamento", dias: diasEntre(hojeI, iso), status: op.status || "contatar", fonte: "acompanhamento", saiuDaCarteira: true, chave: chave });
      });
    });
    out.sort(function (x, y) { return (x.dias - y.dias) || (y.valor - x.valor); });
    return out;
  }

  /* Resumo para a tela: próximos 30/60/90 dias e vencidos sem reinvestimento. */
  function resumir(itens) {
    var r = { vencidos: { n: 0, valor: 0 }, hoje: { n: 0, valor: 0 }, d30: { n: 0, valor: 0 }, d60: { n: 0, valor: 0 }, d90: { n: 0, valor: 0 } };
    (itens || []).forEach(function (v) {
      if (v.dias == null) return;
      if (v.dias < 0) { if (v.status !== "reinvestido") { r.vencidos.n++; r.vencidos.valor += v.valor; } return; }
      if (v.dias === 0) { r.hoje.n++; r.hoje.valor += v.valor; }
      if (v.dias <= 30) { r.d30.n++; r.d30.valor += v.valor; }
      if (v.dias <= 60) { r.d60.n++; r.d60.valor += v.valor; }
      if (v.dias <= 90) { r.d90.n++; r.d90.valor += v.valor; }
    });
    return r;
  }

  /* Etapas do aviso. Cada etapa chega uma vez só por título (a Cloud Function grava o que já mandou).
     Se o sistema começa com o título já perto do vencimento, vale só a etapa atual (não manda as antigas). */
  var LIMITE_VENCIDO = 60;
  function etapaAtual(v) {
    if (!v || v.dias == null) return null;
    var d = v.dias;
    if (d > 30) return null;
    if (d > 7) return "d30";
    if (d > 0) return "d7";
    if (d === 0) return "d0";
    if (v.status === "reinvestido") return null;
    if (d < -LIMITE_VENCIDO) return null;
    if (d >= -2) return "v1";
    if (d >= -6) return "v3";
    if (d >= -13) return "v7";
    return "vs" + Math.floor(-d / 7); /* depois, um lembrete por semana até 60 dias */
  }

  /* Id curto e estável para o registro "já avisado" (vira id de documento no Firestore). */
  function hashId(s) {
    var h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charCodeAt(i);
      h1 ^= ch; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= ch; h2 = Math.imul(h2, 0x5bd1e995) >>> 0; h2 ^= h2 >>> 15;
    }
    return ("00000000" + h1.toString(16)).slice(-8) + ("00000000" + (h2 >>> 0).toString(16)).slice(-8);
  }
  function idAviso(v, etapa) { return "v_" + hashId(v.key + "#" + etapa); }

  /* jaEnviados: objeto/Set com os ids já mandados. Devolve os avisos de hoje, mais urgentes primeiro. */
  function planejarAvisos(itens, jaEnviados) {
    var tem = function (id) { if (!jaEnviados) return false; if (typeof jaEnviados.has === "function") return jaEnviados.has(id); return !!jaEnviados[id]; };
    var ordem = { d0: 0, v1: 1, v3: 2, v7: 3, d7: 5, d30: 6 };
    var out = [];
    (itens || []).forEach(function (v) {
      var e = etapaAtual(v); if (!e) return;
      var id = idAviso(v, e);
      if (tem(id)) return;
      out.push({ id: id, etapa: e, item: v });
    });
    out.sort(function (a, b) { var oa = ordem[a.etapa] != null ? ordem[a.etapa] : 4, ob = ordem[b.etapa] != null ? ordem[b.etapa] : 4; return (oa - ob) || (b.item.valor - a.item.valor); });
    return out;
  }

  function brl(v) {
    var n = Math.round((+v || 0) * 100) / 100;
    var s = n.toFixed(2).split("."), i = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return "R$ " + i + "," + s[1];
  }
  function dataBR(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function primeiroNome(n) { return String(n || "").trim().split(/\s+/)[0] || "Cliente"; }

  function textoAviso(av) {
    var v = av.item, e = av.etapa, quem = String(v.cliente || "Cliente");
    var linha = v.ativo + (v.inst ? " · " + v.inst : "") + " · " + brl(v.valor);
    if (e === "d30" || e === "d7") return { titulo: (e === "d7" ? "⏰ " : "📅 ") + quem + ": vence em " + v.dias + (v.dias === 1 ? " dia" : " dias"), corpo: linha + " · vence " + dataBR(v.vencIso) + ". Combine o reinvestimento com " + primeiroNome(quem) + "." };
    if (e === "d0") return { titulo: "🔔 " + quem + ": vence HOJE", corpo: linha + ". Avise " + primeiroNome(quem) + " para reinvestir." };
    var st = STATUS_LABEL[v.status || "contatar"] || "Contatar";
    return { titulo: "⛔ " + quem + ": venceu há " + Math.abs(v.dias) + (Math.abs(v.dias) === 1 ? " dia" : " dias") + ", sem reinvestimento", corpo: linha + " · venceu " + dataBR(v.vencIso) + " · situação: " + st + ". Marque \"Reinvestido\" no Hub quando concluir." };
  }

  /* Até "max" avisos saem um por um; acima disso, os mais urgentes saem sozinhos e o resto vira um resumo. */
  function montarNotificacoes(avisos, opts) {
    var max = (opts && opts.max) || 4;
    var lista = avisos || [];
    if (lista.length <= max) return lista.map(function (av) { var t = textoAviso(av); return { titulo: t.titulo, corpo: t.corpo, tag: av.id, ids: [av.id] }; });
    var sozinhos = lista.slice(0, max - 1), resto = lista.slice(max - 1);
    var out = sozinhos.map(function (av) { var t = textoAviso(av); return { titulo: t.titulo, corpo: t.corpo, tag: av.id, ids: [av.id] }; });
    var cont = { d0: 0, venc: 0, d7: 0, d30: 0 }, total = 0;
    resto.forEach(function (av) { total += av.item.valor; if (av.etapa === "d0") cont.d0++; else if (av.etapa === "d7") cont.d7++; else if (av.etapa === "d30") cont.d30++; else cont.venc++; });
    var partes = [];
    if (cont.d0) partes.push(cont.d0 + " vence" + (cont.d0 > 1 ? "m" : "") + " hoje");
    if (cont.venc) partes.push(cont.venc + " vencido" + (cont.venc > 1 ? "s" : "") + " sem reinvestir");
    if (cont.d7) partes.push(cont.d7 + " em até 7 dias");
    if (cont.d30) partes.push(cont.d30 + " em até 30 dias");
    out.push({ titulo: "⏰ Mais " + resto.length + " vencimentos para acompanhar", corpo: partes.join(" · ") + " · " + brl(total) + ". Abra Vencimentos no Hub.", tag: "resumo-vencimentos", ids: resto.map(function (av) { return av.id; }) });
    return out;
  }

  /* Resumo do dia sem controle de repetição (botão "Mandar resumo agora"). */
  function resumoDoDia(itens) {
    var r = resumir(itens);
    var partes = [];
    if (r.hoje.n) partes.push(r.hoje.n + " vence" + (r.hoje.n > 1 ? "m" : "") + " hoje");
    if (r.vencidos.n) partes.push(r.vencidos.n + " vencido" + (r.vencidos.n > 1 ? "s" : "") + " sem reinvestir (" + brl(r.vencidos.valor) + ")");
    partes.push(r.d30.n + " em 30 dias (" + brl(r.d30.valor) + ")");
    partes.push(r.d90.n + " em 90 dias");
    return { titulo: "⏰ Vencimentos dos clientes", corpo: partes.join(" · "), tag: "resumo-vencimentos" };
  }

  return {
    TZ: TZ, RF_TYPES: RF_TYPES, STATUS_LABEL: STATUS_LABEL,
    normVencData: normVencData, inferVencNome: inferVencNome, chaveVencAtivo: chaveVencAtivo, resolveVencAtivo: resolveVencAtivo,
    hojeISO: hojeISO, diasEntre: diasEntre, diasAte: diasAte, clienteAtivo: clienteAtivo,
    coletarItens: coletarItens, resumir: resumir, etapaAtual: etapaAtual, hashId: hashId, idAviso: idAviso,
    planejarAvisos: planejarAvisos, textoAviso: textoAviso, montarNotificacoes: montarNotificacoes, resumoDoDia: resumoDoDia,
    brl: brl, dataBR: dataBR
  };
});
