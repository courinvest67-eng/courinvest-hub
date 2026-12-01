/* Courinvest Hub — famílias como um cliente só (v567).
   Funções puras, sem dependências (window.FamiliaCore no navegador, require nos testes).
   Cada integrante continua sendo um cadastro próprio (ativos, Gorila, interações, histórico);
   a família só junta os cadastros na lista e na contagem. Desfazer = tirar o "Grupo Familiar". */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FamiliaCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function chave(c) { return (c && (c.grupoFamiliarId || c.id)) || ""; }

  /* Quantos clientes de verdade: cada família conta 1. */
  function contarClientes(lista) {
    var vistos = {}, n = 0;
    (lista || []).forEach(function (c) { var k = chave(c); if (!k || vistos[k]) return; vistos[k] = 1; n++; });
    return n;
  }

  function membros(c, lista) {
    if (!c || !c.grupoFamiliarId) return c ? [c] : [];
    return (lista || []).filter(function (x) { return x && x.grupoFamiliarId === c.grupoFamiliarId; });
  }

  function nomeFamilia(ms) {
    for (var i = 0; i < ms.length; i++) { var n = ms[i] && ms[i].grupoFamiliarNome; if (n && String(n).trim()) return String(n).trim(); }
    return "Família";
  }

  var RANK = { ok: 0, na: -1, amber: 1, red: 2, none: 3 };

  /* "Dados até" da família = o integrante mais atrasado (se um está desatualizado, a família está). */
  function dadosFamilia(ls) {
    var gp = ls.filter(function (l) { return l.gp; });
    if (!gp.length) return { iso: null, fonte: null, status: "na" };
    var pior = null;
    gp.forEach(function (l) {
      var d = l.dados || { status: "none" };
      if (!pior) { pior = d; return; }
      var rd = RANK[d.status] == null ? 3 : RANK[d.status], rp = RANK[pior.status] == null ? 3 : RANK[pior.status];
      if (rd > rp || (rd === rp && d.iso && pior.iso && d.iso < pior.iso)) pior = d;
    });
    var r = {}; for (var k in pior) r[k] = pior[k];
    r.familia = true; r.nMembros = gp.length;
    return r;
  }

  function rendFamilia(ls) {
    var soma = 0, peso = 0, est = false, gor = false, algum = false;
    ls.forEach(function (l) {
      if (!l.gp || !l.rend || typeof l.rend.v !== "number") return;
      algum = true;
      var p = l.pat > 0 ? l.pat : 0;
      soma += l.rend.v * p; peso += p;
      if (l.rend.estimado) est = true; if (l.rend.gorila) gor = true;
    });
    if (!algum) return null;
    if (peso <= 0) {
      var vs = ls.filter(function (l) { return l.gp && l.rend && typeof l.rend.v === "number"; });
      return { v: vs.reduce(function (s, l) { return s + l.rend.v; }, 0) / vs.length, estimado: est, gorila: gor, familia: true };
    }
    return { v: soma / peso, estimado: est, gorila: gor, familia: true };
  }

  /* Junta as linhas da lista de clientes: integrantes da mesma família (2+ na lista) viram uma linha.
     Cada linha: {c, gp, tipos, pat, fee, rend, dados, semInter, nVenc, acao, nAcoes}. */
  function agruparLinhas(linhas) {
    var porFam = {}, ordem = [];
    (linhas || []).forEach(function (l) {
      var gid = l && l.c && l.c.grupoFamiliarId;
      if (!gid) { ordem.push({ l: l }); return; }
      if (!porFam[gid]) { porFam[gid] = []; ordem.push({ gid: gid }); }
      porFam[gid].push(l);
    });
    return ordem.map(function (o) {
      if (o.l) return o.l;
      var ls = porFam[o.gid];
      if (ls.length < 2) return ls[0];
      ls = ls.slice().sort(function (a, b) { return (b.pat || 0) - (a.pat || 0); });
      var tipos = [];
      ls.forEach(function (l) { (l.tipos || []).forEach(function (t) { if (tipos.indexOf(t) < 0) tipos.push(t); }); });
      var acao = null, nAcoes = 0;
      ls.forEach(function (l) { nAcoes += l.nAcoes || 0; if (!acao && l.acao) acao = l.acao; });
      var gp = ls.some(function (l) { return l.gp; });
      var nome = nomeFamilia(ls.map(function (l) { return l.c; }));
      return {
        fam: { id: o.gid, nome: nome, membros: ls },
        c: { id: "fam_" + o.gid, nome: nome, grupoFamiliarId: o.gid, grupoFamiliarNome: nome, risco: ls[0].c.risco },
        gp: gp,
        tipos: tipos,
        pat: ls.reduce(function (s, l) { return s + (l.gp ? (l.pat || 0) : 0); }, 0),
        fee: ls.reduce(function (s, l) { return s + (l.fee || 0); }, 0),
        rend: gp ? rendFamilia(ls) : null,
        dados: dadosFamilia(ls),
        semInter: ls.every(function (l) { return l.semInter; }),
        nVenc: ls.reduce(function (s, l) { return s + (l.nVenc || 0); }, 0),
        acao: acao,
        nAcoes: nAcoes
      };
    });
  }

  /* Primeiro nome "solto": sem acento, minúsculo, letras dobradas viram uma (Marianna = Mariana, Pereirra = Pereira). */
  function primeiroNome(n) {
    var s = String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().split(/\s+/)[0] || "";
    return s.replace(/(.)\1+/g, "$1");
  }

  /* Relatório com várias carteiras: qual integrante da família recebe cada titular (pelo primeiro nome). */
  function casarTitulares(titulares, ms) {
    var mapa = {}, usados = {};
    (titulares || []).forEach(function (t) {
      var p = primeiroNome(t.nome); if (!p) return;
      var m = (ms || []).find(function (x) { return !usados[x.id] && primeiroNome(x.nome) === p; });
      if (m) { mapa[t.nome] = m.id; usados[m.id] = 1; }
    });
    return mapa;
  }

  return { chave: chave, contarClientes: contarClientes, membros: membros, nomeFamilia: nomeFamilia, agruparLinhas: agruparLinhas, dadosFamilia: dadosFamilia, rendFamilia: rendFamilia, primeiroNome: primeiroNome, casarTitulares: casarTitulares };
});
