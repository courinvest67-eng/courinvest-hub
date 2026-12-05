/* Courinvest Hub — saldos em conta corrente (v580). Só uso interno: nada daqui vai para o Painel do Cliente nem para PDF.
   Funções puras, sem dependências (window.SaldosCore no navegador, require nos testes).
   Fonte: CSV diário do Meuvista (saldos_AAAA-MM-DD.csv). Colunas:
   data_coleta,familia,familia_id,instituicao,open_finance,integracao,ultima_atualizacao,titular,descricao,numero,tipo,saldo,ativo */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SaldosCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var COLUNAS = ["data_coleta", "familia", "familia_id", "instituicao", "open_finance", "integracao", "ultima_atualizacao", "titular", "descricao", "numero", "tipo", "saldo", "ativo"];
  var CFG_PADRAO = { limite: 5000, dias: 3 };
  var HIST_MAX = 45;          /* dias guardados por cliente (o documento tem teto de 1 MiB) */
  var DOC_MAX_BYTES = 900000; /* abaixo do teto do Firestore */
  var LACUNA_MAX = 2;         /* dias sem coleta que ainda contam como "continuou parado" */
  var VELHO_DIAS = 3;         /* coleta mais velha que isso: não alerta, mostra "dados antigos" */

  function norm(s) { return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function r2(n) { return Math.round((+n || 0) * 100) / 100; }

  /* CSV (aspas, vírgula, quebra de linha dentro de aspas, BOM) */
  function parseCSV(texto) {
    var t = String(texto == null ? "" : texto).replace(/^\uFEFF/, "");
    var rows = [], row = [], cur = "", q = false;
    for (var i = 0; i < t.length; i++) {
      var ch = t[i];
      if (q) {
        if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && t[i + 1] === "\n") i++;
        row.push(cur); cur = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else cur += ch;
    }
    if (cur !== "" || row.length) { row.push(cur); if (row.length > 1 || row[0] !== "") rows.push(row); }
    return rows;
  }

  function tipoConta(t) {
    var n = norm(t);
    if (/conta corrente/.test(n)) return "cc";
    if (/poupanca/.test(n)) return "poup";
    return "";
  }

  function dataISO(s) {
    var m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
  }

  /* Lê o CSV: {linhas:[…], erros:[…], data:"AAAA-MM-DD"}. Cartões/outros tipos e contas inativas ficam de fora. */
  function lerCSV(texto) {
    var rows = parseCSV(texto), out = { linhas: [], erros: [], data: "", ignoradas: 0 };
    if (!rows.length) { out.erros.push("Arquivo vazio."); return out; }
    var cab = rows[0].map(norm), idx = {}, faltam = [];
    COLUNAS.forEach(function (c) { idx[c] = cab.indexOf(c); });
    ["data_coleta", "familia", "instituicao", "integracao", "tipo", "saldo"].forEach(function (c) { if (idx[c] < 0) faltam.push(c); });
    if (faltam.length) { out.erros.push("Colunas que faltam: " + faltam.join(", ") + ". Este não parece o CSV de saldos do Meuvista."); return out; }
    var g = function (r, c) { return idx[c] >= 0 ? String(r[idx[c]] == null ? "" : r[idx[c]]).trim() : ""; };
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], tp = tipoConta(g(r, "tipo"));
      if (!tp) { out.ignoradas++; continue; }
      if (norm(g(r, "ativo")) === "nao") { out.ignoradas++; continue; }
      var sv = g(r, "saldo").replace(/\s/g, "");
      if (/,/.test(sv) && !/\./.test(sv)) sv = sv.replace(",", "."); /* tolera vírgula decimal */
      var saldo = parseFloat(sv);
      if (!isFinite(saldo)) { out.erros.push("Linha " + (i + 1) + ": saldo inválido (" + g(r, "saldo") + ")."); continue; }
      var d = dataISO(g(r, "data_coleta"));
      if (!d) { out.erros.push("Linha " + (i + 1) + ": data_coleta inválida."); continue; }
      var fam = g(r, "familia");
      if (!fam) { out.erros.push("Linha " + (i + 1) + ": sem família."); continue; }
      var num = g(r, "numero").replace(/\D/g, "");
      out.linhas.push({
        data: d, familia: fam, familiaId: g(r, "familia_id"),
        inst: g(r, "instituicao"), integ: norm(g(r, "integracao")) === "atualizado" ? "ok" : "velho",
        ult: dataISO(g(r, "ultima_atualizacao")), desc: g(r, "descricao"),
        fim: num ? num.slice(-4) : "", tp: tp, saldo: r2(saldo)
      });
      if (!out.data || d > out.data) out.data = d;
    }
    if (!out.linhas.length && !out.erros.length) out.erros.push("Nenhuma conta corrente ou poupança no arquivo.");
    return out;
  }

  /* Agrupa por família: total dos Atualizado (conta para o alerta) e dos Desatualizado (só aviso). */
  function agruparFamilias(linhas) {
    var mapa = {}, ordem = [];
    (linhas || []).forEach(function (l) {
      var k = l.familiaId ? "id:" + l.familiaId : "nm:" + norm(l.familia);
      if (!mapa[k]) { mapa[k] = { chave: k, familia: l.familia, familiaId: l.familiaId, data: l.data, contas: [] }; ordem.push(k); }
      if (l.data > mapa[k].data) mapa[k].data = l.data;
      mapa[k].contas.push({ inst: l.inst, tp: l.tp, desc: l.desc, fim: l.fim, saldo: l.saldo, integ: l.integ, ult: l.ult });
    });
    return ordem.map(function (k) {
      var g = mapa[k];
      g.total = r2(g.contas.reduce(function (s, c) { return s + (c.integ === "ok" ? c.saldo : 0); }, 0));
      g.totalVelho = r2(g.contas.reduce(function (s, c) { return s + (c.integ === "ok" ? 0 : c.saldo); }, 0));
      return g;
    });
  }

  /* Casa cada família com UM cliente do Hub.
     - alias (familiaId → id do cliente, escolhido por uma pessoa) vence;
     - senão, nome normalizado via batem(nomeFamilia, cliente) (mesma regra da trava de nome da v578);
     - mais de um cliente servindo → "ambíguo" (não importa); nenhum → "sem cliente". Nunca chuta. */
  function casarFamilias(grupos, clientes, batem, aliases) {
    var res = { casados: [], semCliente: [], ambiguos: [] };
    var porId = {}; (clientes || []).forEach(function (c) { if (c && c.id) porId[c.id] = c; });
    (grupos || []).forEach(function (g) {
      var al = aliases && g.familiaId && aliases[g.familiaId];
      if (al && porId[al]) { res.casados.push({ grupo: g, cliente: porId[al], via: "vinculo" }); return; }
      var hits = (clientes || []).filter(function (c) { return c && batem(g.familia, c); });
      if (hits.length > 1) {
        var exatos = hits.filter(function (c) { return norm(c.nome) === norm(g.familia); });
        if (exatos.length === 1) hits = exatos;
      }
      if (hits.length === 1) res.casados.push({ grupo: g, cliente: hits[0], via: "nome" });
      else if (hits.length > 1) res.ambiguos.push({ grupo: g, candidatos: hits });
      else res.semCliente.push(g);
    });
    return res;
  }

  function estadoVazio() { return { clientes: {}, aliases: {}, cfg: { limite: CFG_PADRAO.limite, dias: CFG_PADRAO.dias }, atualizado: "" }; }

  /* Aplica a importação (data = data da coleta). Reimportar o mesmo dia substitui o ponto do dia. Não muda o estado recebido. */
  function mesclar(estado, casados, data) {
    var e = JSON.parse(JSON.stringify(estado || estadoVazio()));
    e.clientes = e.clientes || {}; e.aliases = e.aliases || {}; e.cfg = e.cfg || { limite: CFG_PADRAO.limite, dias: CFG_PADRAO.dias };
    (casados || []).forEach(function (m) {
      var g = m.grupo, cid = m.cliente.id, d = g.data || data;
      var ant = e.clientes[cid] || { hist: [] };
      var hist = (ant.hist || []).filter(function (h) { return h.d !== d; });
      hist.push({ d: d, t: g.total, v: g.totalVelho });
      hist.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
      /* se o arquivo é mais antigo que o último ponto, os dados atuais continuam sendo os do último ponto */
      var maisNovo = !ant.coleta || d >= ant.coleta;
      e.clientes[cid] = {
        familia: maisNovo ? g.familia : ant.familia,
        familiaId: maisNovo ? g.familiaId : ant.familiaId,
        coleta: maisNovo ? d : ant.coleta,
        contas: maisNovo ? g.contas : ant.contas,
        hist: hist.slice(-HIST_MAX)
      };
      if (m.via === "vinculo" && g.familiaId) e.aliases[g.familiaId] = cid;
    });
    e.atualizado = data || e.atualizado;
    /* proteção do teto do documento */
    var n = HIST_MAX;
    while (JSON.stringify(e).length > DOC_MAX_BYTES && n > 7) {
      n = Math.floor(n / 2);
      Object.keys(e.clientes).forEach(function (k) { e.clientes[k].hist = e.clientes[k].hist.slice(-n); });
    }
    return e;
  }

  function diasEntre(a, b) { /* b - a, em dias, datas AAAA-MM-DD */
    var pa = a.split("-"), pb = b.split("-");
    return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 864e5);
  }
  function hojeISO(agora) {
    var d = agora ? new Date(agora) : new Date();
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    return p;
  }

  /* Avalia um cliente. Alerta "Saldo parado" quando o total dos Atualizado >= limite em todos os pontos de uma sequência que
     termina na última coleta e dura >= dias dias (dias = último dia − primeiro dia da sequência + 1; faltas de coleta de até
     LACUNA_MAX dias não quebram a sequência). Desatualizado não entra no valor e gera aviso. Coleta velha demais: sem alerta. */
  function avaliarCliente(reg, cfg, hoje) {
    var c = { limite: (cfg && +cfg.limite > 0) ? +cfg.limite : CFG_PADRAO.limite, dias: (cfg && +cfg.dias >= 1) ? Math.floor(+cfg.dias) : CFG_PADRAO.dias };
    var out = { alerta: false, valor: 0, dias: 0, instituicoes: [], desatualizadas: [], dadosAntigos: false, coleta: "", total: 0, totalVelho: 0, limite: c.limite, diasMin: c.dias };
    if (!reg || !reg.contas || !reg.contas.length) return out;
    out.coleta = reg.coleta || "";
    var porInst = {};
    reg.contas.forEach(function (a) {
      if (a.integ === "ok") { out.total += a.saldo; porInst[a.inst] = (porInst[a.inst] || 0) + a.saldo; }
      else { out.totalVelho += a.saldo; if (out.desatualizadas.indexOf(a.inst) < 0) out.desatualizadas.push(a.inst); }
    });
    out.total = r2(out.total); out.totalVelho = r2(out.totalVelho);
    out.instituicoes = Object.keys(porInst).filter(function (i) { return porInst[i] > 0; }).sort(function (a, b) { return porInst[b] - porInst[a]; }).map(function (i) { return { inst: i, saldo: r2(porInst[i]) }; });
    out.valor = out.total;
    var h = (reg.hist || []).slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    if (!h.length) return out;
    var ultimo = h[h.length - 1];
    if (hoje && diasEntre(ultimo.d, hoje) > VELHO_DIAS) { out.dadosAntigos = true; return out; }
    if (!(ultimo.t >= c.limite)) return out;
    var ini = ultimo.d;
    for (var i = h.length - 2; i >= 0; i--) {
      if (!(h[i].t >= c.limite)) break;
      if (diasEntre(h[i].d, h[i + 1].d) > LACUNA_MAX + 1) break;
      ini = h[i].d;
    }
    out.dias = diasEntre(ini, ultimo.d) + 1;
    out.alerta = out.dias >= c.dias;
    return out;
  }

  function avaliarTodos(estado, hoje) {
    var e = estado || estadoVazio(), lista = [];
    Object.keys(e.clientes || {}).forEach(function (cid) { var a = avaliarCliente(e.clientes[cid], e.cfg, hoje); a.cid = cid; a.familia = e.clientes[cid].familia; lista.push(a); });
    lista.sort(function (a, b) { return (b.alerta - a.alerta) || (b.valor - a.valor); });
    return lista;
  }

  function fmtBRL(n) { return "R$ " + (+n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function textoAlerta(a) {
    return "Saldo parado: " + fmtBRL(a.valor) + " há " + a.dias + " dia" + (a.dias === 1 ? "" : "s") + " (" + a.instituicoes.map(function (i) { return i.inst; }).join(", ") + ")";
  }

  return { COLUNAS: COLUNAS, CFG_PADRAO: CFG_PADRAO, HIST_MAX: HIST_MAX, parseCSV: parseCSV, lerCSV: lerCSV, agruparFamilias: agruparFamilias,
    casarFamilias: casarFamilias, estadoVazio: estadoVazio, mesclar: mesclar, avaliarCliente: avaliarCliente, avaliarTodos: avaliarTodos,
    hojeISO: hojeISO, diasEntre: diasEntre, fmtBRL: fmtBRL, textoAlerta: textoAlerta, norm: norm };
});
