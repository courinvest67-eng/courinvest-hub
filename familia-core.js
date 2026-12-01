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

  /* ===== v567b — família como UM cliente também na taxa, no relatório mensal e no Painel do Cliente ===== */

  function ativoCli(c) { return !!c && c.status !== "encerrado" && c.status !== "inativo"; }
  function membrosAtivos(c, lista) { return membros(c, lista).filter(ativoCli); }
  function ehFamilia(c, lista) { return !!(c && c.grupoFamiliarId && !c._familiaVirtual && membrosAtivos(c, lista).length >= 2); }
  function temGP(c) { return !!(c && Array.isArray(c.sv) && c.sv.indexOf("patrimonio") >= 0); }

  function somaAtivos(arr) { return (arr || []).reduce(function (s, a) { return s + (+a.posR || (+a.qtd || 0) * (+a.pa || 0) || 0); }, 0); }
  /* Patrimônio do cadastro (com o cônjuge, se houver), igual à base do Hub */
  function patMembro(m) {
    var p = (m && (m.patGorila || m.pat)) || 0;
    if (!p && m && m._ativosImport && m._ativosImport.length) p = somaAtivos(m._ativosImport);
    if (m && m.conjuge) { var pc = m.conjuge.patGorila || 0; if (!pc && m.conjuge._ativosImport) pc = somaAtivos(m.conjuge._ativosImport); p += pc; }
    return p;
  }

  /* Quem "dá o nome" à família na cobrança e no relatório: o marcado como principal; senão o de maior patrimônio. */
  function principal(ms) {
    var marcado = (ms || []).find(function (m) { return m && m.grupoFamiliarPrincipal; });
    if (marcado) return marcado;
    return (ms || []).slice().sort(function (a, b) { return patMembro(b) - patMembro(a) || String(a.id).localeCompare(String(b.id)); })[0] || null;
  }

  /* Rateio interno da taxa da família: proporcional à base de cada integrante, em centavos (a sobra vai para o maior). */
  function ratear(total, bases) {
    var soma = bases.reduce(function (s, b) { return s + (b > 0 ? b : 0); }, 0), n = bases.length;
    var cents = Math.round((total || 0) * 100);
    var partes = bases.map(function (b) { return soma > 0 ? Math.floor(cents * (b > 0 ? b : 0) / soma) : Math.floor(cents / n); });
    var sobra = cents - partes.reduce(function (s, x) { return s + x; }, 0);
    var iMax = 0; bases.forEach(function (b, i) { if (b > bases[iMax]) iMax = i; });
    partes[iMax] += sobra;
    return partes.map(function (x, i) { return { valor: x / 100, pct: soma > 0 ? (bases[i] > 0 ? bases[i] : 0) / soma : 1 / n }; });
  }

  /* Junta os históricos de rentabilidade: cada período (No mês, 12 meses…) é a média ponderada pelo patrimônio
     dos integrantes que têm aquele período. Valores em R$ (resultado, aportes…) são somados. */
  function combinarGorilaRent(ms) {
    var com = ms.filter(function (m) { return m && m._gorilaRent; });
    if (!com.length) return null;
    var ordem = [], porP = {};
    com.forEach(function (m) {
      var w = patMembro(m) || 0;
      (m._gorilaRent.periods || []).forEach(function (pp) {
        if (!pp || pp.p == null) return;
        if (!porP[pp.p]) { porP[pp.p] = { p: pp.p, sw: 0, sr: 0, n: 0, bench: pp }; ordem.push(pp.p); }
        if (typeof pp.rent === "number") { porP[pp.p].sr += pp.rent * (w > 0 ? w : 1); porP[pp.p].sw += (w > 0 ? w : 1); porP[pp.p].n++; }
      });
    });
    var periods = ordem.map(function (k) {
      var x = porP[k], b = x.bench;
      return { p: k, rent: x.sw > 0 ? x.sr / x.sw : null, cdi: b.cdi, ibov: b.ibov, ipca: b.ipca, sharpe: null, vol: null, integrantes: x.n };
    });
    var soma = function (k) { var t = 0, tem = false; com.forEach(function (m) { var v = m._gorilaRent[k]; if (typeof v === "number") { t += v; tem = true; } }); return tem ? t : undefined; };
    var datas = function (k) { return com.map(function (m) { return m._gorilaRent[k]; }).filter(function (v) { return typeof v === "string" && /^\d{4}-\d{2}/.test(v); }).sort(); };
    var fins = datas("dataFim"), inis = datas("dataIni");
    return { periods: periods, resultado: soma("resultado"), aportes: soma("aportes"), retiradas: soma("retiradas"), captacao: soma("captacao"),
      dataIni: inis[0] || undefined, dataFim: fins[0] || undefined, importedAt: Math.min.apply(null, com.map(function (m) { return m._gorilaRent.importedAt || Date.now(); })), _familia: true };
  }

  /* Cliente "virtual" da família para o relatório mensal e o Painel do Cliente: soma de todos os integrantes,
     com o id do integrante principal (é nele que ficam o status de aprovado/enviado do relatório).
     Nunca é gravado: só existe na hora de montar o relatório / o painel. */
  function montarClienteFamilia(c, lista, info) {
    if (!ehFamilia(c, lista)) return null;
    var ms = membrosAtivos(c, lista), P = principal(ms), nome = nomeFamilia(ms);
    info = info || {};
    var ativos = [], prov = [], movs = [], objs = [], sv = [];
    var tagar = function (arr, quem) { return (arr || []).map(function (a) { var o = {}; for (var k in a) o[k] = a[k]; o._titular = quem; return o; }); };
    ms.forEach(function (m) {
      ativos = ativos.concat(tagar(m._ativosImport, m.nome));
      if (m.conjuge && m.conjuge._ativosImport) ativos = ativos.concat(tagar(m.conjuge._ativosImport, m.conjuge.nome || m.nome));
      prov = prov.concat(m.proventos || []); movs = movs.concat(m.movimentacoes || []); objs = objs.concat(m.objetivos || []);
      (m.sv || []).forEach(function (x) { if (sv.indexOf(x) < 0) sv.push(x); });
    });
    var pats = ms.map(patMembro), tot = pats.reduce(function (s, x) { return s + x; }, 0);
    var tsAt = ms.map(function (m) { return m._ativosTs || 0; }).filter(Boolean);
    var v = {};
    for (var k in P) v[k] = P[k];
    var outros = ms.filter(function (m) { return m !== P; });
    v.id = P.id; v.nome = nome; v._familiaVirtual = true; v.tipoCli = "familia"; v.conjuge = null;
    v.integrantes = [P].concat(outros).map(function (m) { return { nome: m.nome, papel: "integrante" }; });
    v.sv = sv; v.pat = tot; v.patGorila = tot; v._patrimonioEFG = ms.reduce(function (s, m) { return s + (+m._patrimonioEFG || 0); }, 0);
    v._ativosImport = ativos; v._ativosTs = tsAt.length ? Math.min.apply(null, tsAt) : 0;
    v._gorilaRent = combinarGorilaRent(ms) || undefined;
    v._relCourinvest = null; v._relMensal = null;
    v.proventos = prov; v.movimentacoes = movs; v.objetivos = objs;
    v._familia = {
      id: c.grupoFamiliarId, nome: nome, principalId: P.id,
      membros: ms.map(function (m, i) {
        var rm = null, gr = m._gorilaRent;
        if (gr && gr.periods) { var pm = gr.periods.find(function (x) { return /m[eê]s/i.test(String(x.p)) && !/\d/.test(String(x.p)); }) || gr.periods[0]; if (pm && typeof pm.rent === "number") rm = pm.rent; }
        return { id: m.id, nome: m.nome, pat: pats[i], pct: tot > 0 ? pats[i] / tot : 0, dataFim: gr && gr.dataFim || null, rentMes: rm, email: m.email || "" };
      })
    };
    if (info.emailsTodos) v.emailsFamilia = ms.map(function (m) { return m.email; }).filter(Boolean);
    return v;
  }

  /* Lista do envio de relatórios: cada família vira um item só (o cliente virtual); integrantes não recebem relatório separado. */
  function colapsarParaRelatorio(clientes, lista) {
    var vistos = {}, out = [];
    (clientes || []).forEach(function (c) {
      if (!ehFamilia(c, lista)) { out.push(c); return; }
      if (vistos[c.grupoFamiliarId]) return;
      vistos[c.grupoFamiliarId] = 1;
      out.push(montarClienteFamilia(c, lista));
    });
    return out;
  }

  return { ativoCli: ativoCli, membrosAtivos: membrosAtivos, ehFamilia: ehFamilia, temGP: temGP, patMembro: patMembro, principal: principal, ratear: ratear, combinarGorilaRent: combinarGorilaRent, montarClienteFamilia: montarClienteFamilia, colapsarParaRelatorio: colapsarParaRelatorio, chave: chave, contarClientes: contarClientes, membros: membros, nomeFamilia: nomeFamilia, agruparLinhas: agruparLinhas, dadosFamilia: dadosFamilia, rendFamilia: rendFamilia, primeiroNome: primeiroNome, casarTitulares: casarTitulares };
});
