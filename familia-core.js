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

  /* v568: cada CARTEIRA conta separado — o titular e, se houver, o cônjuge (cada um com o seu patrimônio,
     os seus ativos e o seu _gorilaRent). Antes o peso da rentabilidade usava o patrimônio com o cônjuge,
     mas só a rentabilidade do titular, e o cônjuge sumia do quadro por integrante. */
  function patTitular(m) {
    var p = (m && (+m.patGorila || +m.pat)) || 0;
    if (!p && m && m._ativosImport && m._ativosImport.length) p = somaAtivos(m._ativosImport);
    return p;
  }
  function patConjuge(m) {
    if (!m || !m.conjuge) return 0;
    var p = +m.conjuge.patGorila || 0;
    if (!p && m.conjuge._ativosImport && m.conjuge._ativosImport.length) p = somaAtivos(m.conjuge._ativosImport);
    return p;
  }
  function conjugeTemCarteira(m) { return !!(m && m.conjuge && (patConjuge(m) > 0 || (m.conjuge._ativosImport || []).length)); }
  /* Casal num cadastro só costuma ter o nome do casal ("Davi e Marta", "Caio e Luana Prado"): no quadro
     por integrante a linha do titular mostra só o titular ("Davi", "Caio Prado"). */
  function nomeTitular(m) {
    var nome = String((m && m.nome) || "").trim();
    if (!m || !m.conjuge) return nome;
    if (m.nomeTitular) return String(m.nomeTitular);
    var partes = nome.split(/\s+e\s+|\s*&\s*/i);
    if (partes.length !== 2) return nome;
    var cj = primeiroNome(m.conjuge.nome || m.conjuge.nomeConjuge || "");
    var seg = partes[1].trim().split(/\s+/), pri = partes[0].trim().split(/\s+/);
    if (!cj || primeiroNome(seg[0]) !== cj) return nome;
    return pri.length === 1 && seg.length > 1 ? pri[0] + " " + seg[seg.length - 1] : partes[0].trim();
  }
  function carteiras(m) {
    var out = [{ id: m.id, nome: nomeTitular(m), pat: patTitular(m), gr: m._gorilaRent || null, ativos: m._ativosImport || [], email: m.email || "", perf12m: m._gorila12mPerf || null, hist: m.patHistorico || null }];
    if (conjugeTemCarteira(m)) out.push({ id: m.id + "#conjuge", nome: m.conjuge.nome || m.conjuge.nomeConjuge || "Cônjuge", pat: patConjuge(m), gr: m.conjuge._gorilaRent || null, ativos: m.conjuge._ativosImport || [], email: m.conjuge.email || "", conjuge: true, perf12m: m.conjuge._gorila12mPerf || null, hist: m.conjuge.patHistorico || null });
    return out;
  }
  function rentMesDe(gr) {
    if (!gr || !gr.periods || !gr.periods.length) return null;
    var pm = gr.periods.find(function (x) { return /m[eê]s/i.test(String(x.p)) && !/\d/.test(String(x.p)); })
      || gr.periods.find(function (x) { return /^per[ií]odo$/i.test(String(x.p).trim()); }) || gr.periods[0];
    return pm && typeof pm.rent === "number" ? pm.rent : null;
  }

  /* v569: ganho do mês de UMA carteira — resultado em R$ do extrato; sem ele, patrimônio × rentabilidade do mês. */
  function ganhoDe(u) {
    if (!u || !u.gr) return null;
    if (typeof u.gr.resultado === "number" && u.gr.resultado !== 0) return { valor: u.gr.resultado, estimado: false };
    var r = rentMesDe(u.gr);
    return r === null ? null : { valor: (u.pat || 0) * r, estimado: true };
  }
  /* v569: a lista de ativos de cada carteira tem que somar o patrimônio da carteira (o do quadro "Patrimônio por
     Integrante"). Quando não soma — ex.: ativos que ficaram de uma importação anterior ao lado do patrimônio do
     extrato novo — as posições dessa carteira são ajustadas na proporção, para o total bater centavo a centavo.
     Só mexe quando todos os ativos têm posição em R$ (posR); senão deixa como está. Devolve a diferença encontrada. */
  function conciliarAtivos(ativos, pat) {
    var arr = ativos || [];
    var soma = arr.reduce(function (s, a) { return s + (+a.posR || 0); }, 0);
    if (!(pat > 0) || !arr.length || !(soma > 0) || arr.some(function (a) { return !(+a.posR > 0) && !a._liquidado && ((+a.qtd || 0) * (+a.pa || 0)) > 0; })) return { ativos: arr, diferenca: 0, ajustado: false };
    var dif = Math.round((pat - soma) * 100) / 100;
    if (Math.abs(dif) < 0.01) return { ativos: arr, diferenca: 0, ajustado: false };
    var f = pat / soma, iMax = -1;
    var out = arr.map(function (a) {
      var o = {}; for (var k in a) o[k] = a[k];
      if (+a.posR > 0) { o.posR = Math.round(a.posR * f * 100) / 100; if ((+o.qtd || 0) > 0) o.pa = o.posR / o.qtd; }
      return o;
    });
    out.forEach(function (o, i) { if (+o.posR > 0 && (iMax < 0 || o.posR > out[iMax].posR)) iMax = i; });
    var acum = out.reduce(function (s, o) { return s + (+o.posR || 0); }, 0);
    /* sobra de arredondamento (centavos) vai para a maior posição */
    if (iMax >= 0) { out[iMax].posR = Math.round((out[iMax].posR + (pat - acum)) * 100) / 100; if ((+out[iMax].qtd || 0) > 0) out[iMax].pa = out[iMax].posR / out[iMax].qtd; }
    return { ativos: out, diferenca: dif, ajustado: true };
  }

  /* Junta os históricos de rentabilidade: cada período (Último Mês, 12m…) é a média ponderada pelo patrimônio
     das carteiras que têm aquele período. Valores em R$ (aportes…) são somados. O resultado do mês é a soma
     dos resultados; carteira sem resultado em R$ entra com patrimônio × rentabilidade do mês (estimado). */
  function combinarGorilaRent(lista) {
    var unid = [];
    (lista || []).forEach(function (x) { if (!x) return; if (x.gr !== undefined && x.pat !== undefined) unid.push(x); else carteiras(x).forEach(function (u) { unid.push(u); }); });
    var com = unid.filter(function (u) { return u.gr; });
    if (!com.length) return null;
    var ordem = [], porP = {};
    com.forEach(function (u) {
      var w = u.pat || 0;
      (u.gr.periods || []).forEach(function (pp) {
        if (!pp || pp.p == null) return;
        if (!porP[pp.p]) { porP[pp.p] = { p: pp.p, sw: 0, sr: 0, n: 0, bench: pp }; ordem.push(pp.p); }
        if (typeof pp.rent === "number") { porP[pp.p].sr += pp.rent * (w > 0 ? w : 1); porP[pp.p].sw += (w > 0 ? w : 1); porP[pp.p].n++; }
      });
    });
    var periods = ordem.map(function (k) {
      var x = porP[k], b = x.bench;
      return { p: k, rent: x.sw > 0 ? x.sr / x.sw : null, cdi: b.cdi, ibov: b.ibov, ipca: b.ipca, sharpe: null, vol: null, integrantes: x.n };
    });
    var soma = function (k) { var t = 0, tem = false; com.forEach(function (u) { var v = u.gr[k]; if (typeof v === "number") { t += v; tem = true; } }); return tem ? t : undefined; };
    /* v569: o ganho do mês da família/casal é SEMPRE a soma do ganho de cada carteira (o mesmo número que
       aparece na linha do integrante): resultado em R$ do extrato quando houver; senão patrimônio × rentabilidade
       do mês (estimado). Antes, se nenhuma carteira tivesse resultado em R$, o relatório estimava pelo total da
       lista de ativos — que pode não bater com a soma dos patrimônios. */
    var resultado = undefined, estimado = false;
    com.forEach(function (u) {
      var g = ganhoDe(u);
      if (g === null) return;
      resultado = (resultado || 0) + g.valor;
      if (g.estimado) estimado = true;
    });
    var datas = function (k) { return com.map(function (u) { return u.gr[k]; }).filter(function (v) { return typeof v === "string" && /^\d{4}-\d{2}/.test(v); }).sort(); };
    var fins = datas("dataFim"), inis = datas("dataIni");
    return { periods: periods, resultado: resultado, resultadoEstimado: estimado || undefined, aportes: soma("aportes"), retiradas: soma("retiradas"), captacao: soma("captacao"),
      dataIni: inis[0] || undefined, dataFim: fins[0] || undefined, importedAt: Math.min.apply(null, com.map(function (u) { return u.gr.importedAt || Date.now(); })), _familia: true };
  }

  /* Monta o cliente "virtual" (nunca gravado) a partir de uma lista de cadastros: soma de TODAS as carteiras
     (titulares e cônjuges), ativos de todos marcados com o titular, rentabilidade ponderada, resultado somado.
     É o mesmo formato para a família (Grupo Familiar) e para o casal num cadastro só (titular + cônjuge). */
  function montarVirtual(ms, P, nome, extra) {
    var ativos = [], prov = [], movs = [], objs = [], sv = [], unid = [];
    var tagar = function (arr, quem, cid) { return (arr || []).map(function (a) { var o = {}; for (var k in a) o[k] = a[k]; o._titular = quem; if (cid) o._carteiraId = cid; return o; }); };
    ms.forEach(function (m) {
      carteiras(m).forEach(function (u) {
        var cc = conciliarAtivos(u.ativos, u.pat);
        u.ajusteAtivos = cc.ajustado ? cc.diferenca : 0;
        unid.push(u); ativos = ativos.concat(tagar(cc.ativos, u.nome, u.id));
      });
      prov = prov.concat(m.proventos || []); movs = movs.concat(m.movimentacoes || []);
      /* v581: objetivo com regra automática (instituição/classe) só pega os ativos do cadastro dono dele */
      objs = objs.concat((m.objetivos || []).map(function (o) { if (!o || !Array.isArray(o.regras) || !o.regras.length) return o; var c = {}; for (var k in o) c[k] = o[k]; c._escopoCarteira = m.id; return c; }));
      (m.sv || []).forEach(function (x) { if (sv.indexOf(x) < 0) sv.push(x); });
    });
    var tot = unid.reduce(function (s, u) { return s + (u.pat || 0); }, 0);
    var tsAt = ms.map(function (m) { return m._ativosTs || 0; }).filter(Boolean);
    var v = {};
    for (var k in P) v[k] = P[k];
    v.id = P.id; v.nome = nome; v._familiaVirtual = true; v.tipoCli = "familia"; v.conjuge = null;
    var ordemU = unid.filter(function (u) { return u.id === P.id; }).concat(unid.filter(function (u) { return u.id !== P.id; }));
    v.integrantes = ordemU.map(function (u) { return { nome: u.nome, papel: "integrante" }; });
    v.sv = sv; v.pat = tot; v.patGorila = tot; v._patrimonioEFG = ms.reduce(function (s, m) { return s + (+m._patrimonioEFG || 0); }, 0);
    v._ativosImport = ativos; v._ativosTs = tsAt.length ? Math.min.apply(null, tsAt) : 0;
    v._gorilaRent = combinarGorilaRent(unid) || undefined;
    v._relCourinvest = null; v._relMensal = null;
    /* Séries que só valem somadas: só entram se TODAS as carteiras tiverem; senão ficam de fora
       (o relatório reconstrói pelo _gorilaRent somado) — nunca mostra a série de um só como se fosse de todos. */
    v._gorila12mPerf = unid.every(function (u) { return u.perf12m && u.perf12m.periods && u.perf12m.periods.length; })
      ? (function () { var g = combinarGorilaRent(unid.map(function (u) { return { pat: u.pat, gr: u.perf12m }; })); return g ? { periods: g.periods, dataIni: g.dataIni, dataFim: g.dataFim, importedAt: g.importedAt, _familia: true } : undefined; })()
      : undefined;
    v.patHistorico = (function () {
      if (!unid.every(function (u) { return u.hist && u.hist.length >= 2; })) return [];
      var porYm = {};
      unid.forEach(function (u, i) { u.hist.forEach(function (h) { if (!h || !h.ym) return; var x = porYm[h.ym] || (porYm[h.ym] = { ym: h.ym, pat: 0, custo: 0, n: {} }); if (!x.n[i]) { x.n[i] = 1; x.pat += +h.pat || 0; x.custo += +h.custo || 0; } }); });
      return Object.keys(porYm).sort().map(function (k) { return porYm[k]; }).filter(function (x) { return Object.keys(x.n).length === unid.length; }).map(function (x) { return { ym: x.ym, pat: x.pat, custo: x.custo }; });
    })();
    if (ms.some(function (m) { return m !== P && m._vestRent; })) v._vestRent = undefined;
    v.proventos = prov; v.movimentacoes = movs; v.objetivos = objs;
    v._familia = {
      id: extra.id, nome: nome, principalId: P.id, casal: !!extra.casal,
      membros: unid.map(function (u) {
        var g = ganhoDe(u);
        return { id: u.id, nome: u.nome, pat: u.pat, pct: tot > 0 ? u.pat / tot : 0, dataFim: u.gr && u.gr.dataFim || null, rentMes: rentMesDe(u.gr), ganhoMes: g ? g.valor : null, ganhoEstimado: !!(g && g.estimado), ajusteAtivos: u.ajusteAtivos || 0, email: u.email, conjuge: !!u.conjuge };
      })
    };
    return v;
  }

  /* Cliente "virtual" da família para o relatório mensal e o Painel do Cliente: soma de todos os integrantes,
     com o id do integrante principal (é nele que ficam o status de aprovado/enviado do relatório). */
  function montarClienteFamilia(c, lista, info) {
    if (!ehFamilia(c, lista)) return null;
    var ms = membrosAtivos(c, lista), P = principal(ms);
    info = info || {};
    var v = montarVirtual(ms, P, nomeFamilia(ms), { id: c.grupoFamiliarId });
    if (info.emailsTodos) v.emailsFamilia = ms.map(function (m) { return m.email; }).filter(Boolean);
    return v;
  }

  /* v568: casal num cadastro só (titular + cônjuge com carteira) — mesmo relatório da família:
     patrimônio somado, quadro por titular, rentabilidade ponderada e resultado somado. */
  function montarClienteCasal(c) {
    if (!c || c._familiaVirtual || !conjugeTemCarteira(c)) return null;
    return montarVirtual([c], c, c.nome, { id: c.id, casal: true });
  }

  /* Lista do envio de relatórios: cada família vira um item só (o cliente virtual); integrantes não recebem relatório separado. */
  /* v568: junta linhas do MESMO ativo (mesmo ticker) vindas de carteiras diferentes — ex.: Tesouro Selic,
     saldo em conta ou o mesmo FII nos dois integrantes da família. Soma posição, quantidade, custo,
     ganho e resultado do mês; preço médio ponderado pela quantidade e rentabilidade do ativo ponderada
     pela posição. Nada se perde: a soma das posições é sempre a soma das carteiras. Ativo sem ticker
     fica como está (linha própria). */
  /* v570: junta a rentabilidade por período de duas linhas do mesmo ativo (ver somarAtivosIguais). */
  function ehObj(x) { return !!x && typeof x === "object"; }
  function mesclarRent(x, y, p0, p1) {
    var px = x._gRentPct, py = y._gRentPct, rx = x._gRentRs, ry = y._gRentRs;
    /* formato antigo (número solto) */
    if (!ehObj(px) && !ehObj(py) && !ehObj(rx) && !ehObj(ry)) {
      var pct = (px != null || py != null) && p0 + p1 > 0 ? ((+px || 0) * p0 + (+py || 0) * p1) / (p0 + p1) : undefined;
      var rs = (rx != null || ry != null) ? (+rx || 0) + (+ry || 0) : undefined;
      return { pct: pct, rs: rs };
    }
    var keys = {};
    [px, py, rx, ry].forEach(function (o) { if (ehObj(o)) for (var k in o) keys[k] = 1; });
    var outP = {}, outR = {}, temP = false, temR = false;
    Object.keys(keys).forEach(function (k) {
      var vx = ehObj(rx) && typeof rx[k] === "number" ? rx[k] : null, vy = ehObj(ry) && typeof ry[k] === "number" ? ry[k] : null;
      var qx = ehObj(px) && typeof px[k] === "number" ? px[k] : null, qy = ehObj(py) && typeof py[k] === "number" ? py[k] : null;
      /* só soma quando os DOIS lados têm o dado do período — senão a linha ficaria com o resultado de um só */
      if (vx !== null && vy !== null) { outR[k] = vx + vy; temR = true; }
      if (qx !== null && qy !== null) {
        var wx = vx !== null ? p0 - vx : p0, wy = vy !== null ? p1 - vy : p1;
        if (!(wx > 0)) wx = p0; if (!(wy > 0)) wy = p1;
        outP[k] = wx + wy > 0 ? (qx * wx + qy * wy) / (wx + wy) : (qx + qy) / 2; temP = true;
      }
    });
    return { pct: temP ? outP : undefined, rs: temR ? outR : undefined };
  }

  function somarAtivosIguais(arr) {
    var porTk = {}, out = [];
    (arr || []).forEach(function (a) {
      if (!a) return;
      var k = a.tk ? String(a.tk) : "";
      var cur = k ? porTk[k] : null;
      var p0 = cur ? +cur.posR || 0 : 0, p1 = +a.posR || 0;
      /* Só junta quando dá para somar sem converter moeda: os dois com posição em R$ (posR) ou os dois sem.
         Caso misto (raro) fica em linhas separadas — o total continua certo. */
      if (!cur || ((p0 > 0) !== (p1 > 0))) {
        var o = {}; for (var f in a) o[f] = a[f];
        if (k && !cur) porTk[k] = o;
        out.push(o); return;
      }
      var q0 = +cur.qtd || 0, q1 = +a.qtd || 0;
      if (q0 + q1 > 0 && (+cur.pm || +a.pm)) cur.pm = ((+cur.pm || 0) * q0 + (+a.pm || 0) * q1) / (q0 + q1);
      /* v570: _gRentPct / _gRentRs do Gorila são OBJETOS por período ({periodo, ano, 12m, 24m, início da carteira}).
         A v568 os tratava como número e a linha somada perdia a rentabilidade do mês (o relatório caía no ganho
         desde a compra). Agora: resultado em R$ somado por período; rentabilidade = média das duas ponderada pelo
         valor no início do período (posição − resultado) — para o mesmo fundo/título dá a mesma taxa do Gorila. */
      var rm = mesclarRent(cur, a, p0, p1);
      cur._gRentPct = rm.pct; cur._gRentRs = rm.rs;
      if (!cur._gRentPct) delete cur._gRentPct;
      if (!cur._gRentRs) delete cur._gRentRs;
      if (cur._gEventos || a._gEventos) { var ev = {}; [cur._gEventos || {}, a._gEventos || {}].forEach(function (e) { for (var f in e) ev[f] = (+ev[f] || 0) + (+e[f] || 0); }); cur._gEventos = ev; }
      if (p0 > 0) cur.posR = p0 + p1;
      cur.qtd = q0 + q1;
      ["cT", "ganho", "_gEventosTot"].forEach(function (f) { if (cur[f] != null || a[f] != null) cur[f] = (+cur[f] || 0) + (+a[f] || 0); });
      if (a._titular && cur._titular && String(cur._titular).split(" + ").indexOf(a._titular) < 0) cur._titular = cur._titular + " + " + a._titular;
      if (cur._liquidado && !a._liquidado) cur._liquidado = false;
    });
    return out;
  }


  /* ===== v570: utilitários do relatório mensal ===== */
  /* Come-cotas: só fundos de investimento abertos com tributação periódica (renda fixa, multimercado, cambial, DI/Selic,
     crédito privado, FI-Infra NÃO incentivado). Ficam de fora: FI-Infra/debêntures incentivados (Lei 12.431, isentos
     para pessoa física), fundos de ações (FIA), FIIs/Fiagro, ETFs, previdência, títulos públicos, CDB/LCI/LCA/CRI/CRA,
     debêntures, ações, BDRs, caixa e exterior. */
  var COME_COTAS_PCT_MIN = 0.15; /* mostra o aviso só se ≥ 15% do patrimônio estiver nesses fundos */
  function norm(x) { return String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function elegivelComeCotas(a) {
    if (!a) return false;
    var tp = String(a.tp || ""), nm = norm((a.nm || "") + " " + (a.tk || "")), sub = norm(a._gSubCl), cls = norm(a._gClasse);
    if (/incentivad|12\.431|debentures? incentivad/.test(nm)) return false;
    if (/\bfia\b|fundo de (investimento em )?acoes|\bacoes\b|\betf\b|imobiliari|\bfii\b|fiagro|previd|pgbl|vgbl/.test(nm)) return false;
    if (["fii", "fiagro", "fip", "etf_br", "etf_int", "etf_eu", "reit", "acao", "bdr", "stock_us", "fundo_acoes", "prev", "caixa", "cripto", "ouro", "fundo_mm_intl"].indexOf(tp) >= 0) return false;
    if (/exterior|internacional/.test(cls)) return false;
    if (["fundo_rf", "fundo_mm", "fundo_camb", "fundo_infra"].indexOf(tp) >= 0) return true;
    /* fundo que caiu noutro tipo pelo nome (ex.: "TESOURO SELIC FI") — o Gorila diz Sub-Classe "Fundos" */
    if (/^fundos?$/.test(sub) && !/renda variavel/.test(cls)) return true;
    if (/\b(fi|fic|fif|fic fi|fundo de investimento)\b/.test(nm) && /renda fixa|\brf\b|\bdi\b|selic|multimercado|credito privado|cambial/.test(nm)) return true;
    return false;
  }
  function valorAtivo(a) { return +a.vA || +a.posR || ((+a.qtd || 0) * (+a.pa || 0)) || 0; }
  /* mesIdx: 0=jan … 4=maio … 10=nov (mês do relatório). Para família, passar os ativos somados da família. */
  function avisoComeCotas(ativos, mesIdx, minPct) {
    var lim = typeof minPct === "number" ? minPct : COME_COTAS_PCT_MIN;
    var tot = 0, el = 0;
    (ativos || []).forEach(function (a) { var v = valorAtivo(a); if (!(v > 0)) return; tot += v; if (elegivelComeCotas(a)) el += v; });
    var pct = tot > 0 ? el / tot : 0;
    return { mostrar: (mesIdx === 4 || mesIdx === 10) && pct >= lim, pct: pct, valor: el, total: tot, limite: lim };
  }
  /* Números em pt-BR no texto do relatório: "+1.08%" → "+1,08%", "0.74pp" → "0,74pp", "R$ 396.6k" → "R$ 396,6k".
     Mexe só no TEXTO (fora de tags, <style> e <script>) e só em número com ponto decimal seguido de %, pp, p.p.,
     " pontos percentuais", k ou M — milhar "1.444,30" e atributos (width:76.8%) não são tocados. */
  /* v571: atribuição de performance por classe que SEMPRE fecha com a rentabilidade da carteira.
     classes: [{classe, v (valor atual), ganho (R$ do mês pelo extrato, ou null se a classe não tem dado)}]
     rent: rentabilidade da carteira no período (%) — a mesma mostrada no Resumo.
     ganhoCarteira: ganho do período em R$ da carteira (resultado do extrato / soma dos integrantes) ou null.
     Com dado: contribuição = rent × ganho da classe ÷ ganho da carteira; o ganho do extrato que não está
     em nenhuma classe (ativo sem o dado do mês, evento, ativo liquidado) vira a linha "Outros / eventos".
     Se o ganho da carteira não existe ou tem sinal oposto à rent. (ou é ~0): ganho da classe ÷ patrimônio
     inicial e o resto em "Outros / eventos". Sem dado: peso × rent.
     Arredondado em 2 casas e com a sobra de arredondamento na maior linha: Σ linhas == total (2 casas). */
  function atribuicaoContribuicoes(classes, rent, ganhoCarteira, temReal) {
    var r2 = function (x) { return Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; };
    var R = +rent || 0, total = r2(R), lst = (classes || []).filter(function (c) { return c && c.classe; });
    var tv = lst.reduce(function (t, c) { return t + (+c.v || 0); }, 0);
    var linhas = [], resto = 0;
    var somaG = lst.reduce(function (t, c) { return t + (typeof c.ganho === "number" && isFinite(c.ganho) ? c.ganho : 0); }, 0);
    var temG = temReal !== false && lst.some(function (c) { return typeof c.ganho === "number" && isFinite(c.ganho); });
    if (temG) {
      var G = typeof ganhoCarteira === "number" && isFinite(ganhoCarteira) ? ganhoCarteira : somaG;
      if (Math.abs(G) > 0.005 && Math.abs(R) > 1e-9 && G * R > 0) {
        var f = R / G;
        linhas = lst.map(function (c) { return { classe: c.classe, contrib: (typeof c.ganho === "number" ? c.ganho : 0) * f }; });
      } else {
        var pi = tv - G;
        if (!(pi > 0)) pi = tv;
        linhas = lst.map(function (c) { return { classe: c.classe, contrib: pi > 0 ? (typeof c.ganho === "number" ? c.ganho : 0) / pi * 100 : 0 }; });
      }
      resto = R - linhas.reduce(function (t, l) { return t + l.contrib; }, 0);
    } else {
      linhas = lst.map(function (c) { return { classe: c.classe, contrib: tv > 0 ? R * (+c.v || 0) / tv : 0 }; });
    }
    linhas.forEach(function (l) { l.contrib = r2(l.contrib); });
    var soma = linhas.reduce(function (t, l) { return t + l.contrib; }, 0);
    var dif = r2(total - soma);
    if (Math.abs(resto) >= 0.005 && Math.abs(dif) >= 0.005) {
      linhas.push({ classe: "Outros / eventos", contrib: dif, outros: true });
    } else if (Math.abs(dif) >= 0.005 && linhas.length) {
      var mx = linhas.reduce(function (m, l) { return Math.abs(l.contrib) > Math.abs(m.contrib) ? l : m; }, linhas[0]);
      mx.contrib = r2(mx.contrib + dif);
    }
    return { total: total, linhas: linhas };
  }

  /* v571: destinatários do e-mail do relatório. Aceita vários endereços separados por vírgula, ponto e
     vírgula, espaço ou quebra de linha; valida cada um, tira repetidos (sem diferenciar maiúsculas) e
     devolve o texto normalizado "a@x.com, b@y.com" (formato que o EmailJS aceita no {{to_email}}). */
  var EMAIL_RE = /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]+$/;
  function normalizarEmails(txt) {
    var vistos = {}, ok = [], inv = [];
    String(txt == null ? "" : txt).split(/[,;\s]+/).forEach(function (e) {
      e = e.trim().replace(/^<|>$/g, "");
      if (!e) return;
      var k = e.toLowerCase();
      if (vistos[k]) return;
      vistos[k] = 1;
      (EMAIL_RE.test(e) ? ok : inv).push(e);
    });
    return { emails: ok, invalidos: inv, texto: ok.join(", ") };
  }
  /* Família (cliente virtual) ou casal num cadastro só: e-mail de TODOS os integrantes (titular + cônjuge
     de cada cadastro). Cliente individual: só o e-mail dele (não muda nada). override = texto digitado/salvo
     pelo consultor (c.emailsRelatorio), que tem prioridade quando tiver pelo menos um e-mail válido. */
  function emailsRelatorio(c, override) {
    if (!c) return normalizarEmails("");
    var ov = override != null ? override : c.emailsRelatorio;
    if (ov != null && String(ov).trim()) { var n0 = normalizarEmails(ov); if (n0.emails.length || n0.invalidos.length) return n0; }
    var lista = [];
    if (c._familia && c._familia.membros && c._familia.membros.length) {
      lista = c._familia.membros.map(function (m) { return m.email; });
      if (c.emailsFamilia) lista = lista.concat(c.emailsFamilia);
    } else {
      lista = [c.email];
      /* casal num cadastro só (sem carteira do cônjuge): titular + e-mail do cônjuge, se cadastrado */
      if ((c.tipoCli === "casal" || c.tipoCli === "familia") && c.conjuge && c.conjuge.email) lista.push(c.conjuge.email);
    }
    return normalizarEmails(lista.filter(Boolean).join(", "));
  }

  function ptBrNumerosHtml(html) {
    var partes = String(html || "").split(/(<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>)/i);
    for (var i = 0; i < partes.length; i++) {
      if (!partes[i] || partes[i].charAt(0) === "<") continue;
      partes[i] = partes[i].replace(/(\d)\.(\d+)(?=\s?(?:%|pp\b|p\.p\.|pontos percentuais|k\b|M\b))/g, "$1,$2");
    }
    return partes.join("");
  }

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

  return { VERSAO: "592", ativoCli: ativoCli, membrosAtivos: membrosAtivos, ehFamilia: ehFamilia, temGP: temGP, patMembro: patMembro, principal: principal, ratear: ratear, combinarGorilaRent: combinarGorilaRent, conciliarAtivos: conciliarAtivos, ganhoDe: ganhoDe, rentMesDe: rentMesDe, montarClienteFamilia: montarClienteFamilia, montarClienteCasal: montarClienteCasal, carteiras: carteiras, colapsarParaRelatorio: colapsarParaRelatorio, somarAtivosIguais: somarAtivosIguais, elegivelComeCotas: elegivelComeCotas, avisoComeCotas: avisoComeCotas, COME_COTAS_PCT_MIN: COME_COTAS_PCT_MIN, ptBrNumerosHtml: ptBrNumerosHtml, atribuicaoContribuicoes: atribuicaoContribuicoes, normalizarEmails: normalizarEmails, emailsRelatorio: emailsRelatorio, mesclarRent: mesclarRent, chave: chave, contarClientes: contarClientes, membros: membros, nomeFamilia: nomeFamilia, agruparLinhas: agruparLinhas, dadosFamilia: dadosFamilia, rendFamilia: rendFamilia, primeiroNome: primeiroNome, casarTitulares: casarTitulares };
});
