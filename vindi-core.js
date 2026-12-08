/* Courinvest Hub — Vindi ao vivo (v588).
   Funções puras, sem dependências: rodam no navegador (window.VindiCore) e no receptor do webhook
   (Cloud Function, via require). A cópia usada pelo receptor tem que ser idêntica (o teste confere).
   USO INTERNO: nada daqui aparece no Painel do Cliente nem em PDF.
   Não guarda CPF, token nem número completo do cartão: só bandeira e os 4 últimos dígitos. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VindiCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var TZ = "America/Sao_Paulo";
  var TIPOS = {
    bill_paid: "pago",
    charge_rejected: "rejeitado",
    subscription_created: "assinatura_nova",
    subscription_canceled: "assinatura_cancelada",
    charge_refunded: "estorno"
  };

  function num(v) { var n = parseFloat(v); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }
  function str(v) { return v == null ? "" : String(v).trim(); }

  /* "2026-12-08T15:32:10.000-03:00" -> "2026-12-08" no fuso de São Paulo */
  function dataSP(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    } catch (e) {
      var x = new Date(d.getTime() - 3 * 3600000);
      return x.toISOString().slice(0, 10);
    }
  }

  function cartaoDe(pp) {
    if (!pp) return null;
    var fim = str(pp.card_number_last_four);
    var band = pp.payment_company ? str(pp.payment_company.name) : "";
    if (!fim && !band) return null;
    return { bandeira: band, final: fim };
  }

  function clienteDe(c) {
    c = c || {};
    return { id: c.id != null ? String(c.id) : "", nome: str(c.name), email: str(c.email).toLowerCase() };
  }

  function planoDaAssinatura(s) {
    if (!s) return "";
    if (s.plan && s.plan.name) return str(s.plan.name);
    return "";
  }

  function valorDaAssinatura(s) {
    var t = 0;
    (s && s.product_items || []).forEach(function (it) {
      if (it && it.status && it.status !== "active") return;
      var p = it && it.pricing_schema ? num(it.pricing_schema.price) : 0;
      t += p * (it && it.quantity ? Number(it.quantity) || 1 : 1);
    });
    return Math.round(t * 100) / 100;
  }

  /* Webhook da Vindi ({event:{type,created_at,data}}) -> registro compacto para o Hub, ou null se o
     evento não interessa (ex.: "test", fatura emitida). Não lança exceção com payload estranho. */
  function normalizarEvento(payload, agoraISO) {
    var ev = payload && payload.event;
    if (!ev || typeof ev !== "object") return null;
    var tipoV = str(ev.type);
    var tipo = TIPOS[tipoV];
    if (!tipo) return null;
    var data = ev.data || {};
    var em = str(ev.created_at) || agoraISO || new Date().toISOString();
    var r = { tipo: tipo, evento: tipoV, em: em, data: "", mes: "", cliente: { id: "", nome: "", email: "" }, valor: 0,
      cartao: null, motivo: "", plano: "", assinaturaId: "", faturaId: "", cobrancaId: "", tentativa: 0, proximaTentativa: "", k: "" };

    if (tipoV === "bill_paid") {
      var b = data.bill || {};
      if (b.id == null) return null;
      r.cliente = clienteDe(b.customer);
      r.valor = num(b.amount);
      r.faturaId = String(b.id);
      if (b.subscription) { r.assinaturaId = str(b.subscription.id); r.plano = str(b.subscription.plan && b.subscription.plan.name); }
      var pagas = (b.charges || []).filter(function (c) { return c && (c.status === "paid" || c.paid_at); });
      var ch = pagas[pagas.length - 1] || (b.charges || [])[0] || null;
      if (ch) {
        r.cobrancaId = str(ch.id);
        if (ch.paid_at) em = str(ch.paid_at);
        r.cartao = cartaoDe(ch.last_transaction && ch.last_transaction.payment_profile);
        r.meio = str(ch.payment_method && ch.payment_method.code);
      }
      if (!r.plano && b.bill_items && b.bill_items[0] && b.bill_items[0].product) r.plano = str(b.bill_items[0].product.name);
      r.k = "pago_" + r.faturaId;
    } else if (tipoV === "charge_rejected" || tipoV === "charge_refunded") {
      var c = data.charge || {};
      if (c.id == null) return null;
      var lt = c.last_transaction || {};
      r.cliente = clienteDe(c.customer);
      r.valor = num(c.amount);
      r.cobrancaId = String(c.id);
      r.faturaId = c.bill && c.bill.id != null ? String(c.bill.id) : "";
      r.cartao = cartaoDe(lt.payment_profile);
      r.motivo = str(lt.gateway_message);
      r.tentativa = Number(c.attempt_count) || 0;
      r.proximaTentativa = str(c.next_attempt);
      r.meio = str(c.payment_method && c.payment_method.code);
      r.k = (tipo === "rejeitado" ? "rej_" : "est_") + r.cobrancaId + "_" + str(lt.id || r.tentativa || em);
    } else {
      var s = data.subscription || {};
      if (s.id == null) return null;
      r.cliente = clienteDe(s.customer);
      r.assinaturaId = String(s.id);
      r.plano = planoDaAssinatura(s);
      r.valor = valorDaAssinatura(s);
      r.cartao = cartaoDe(s.payment_profile);
      r.meio = str(s.payment_method && s.payment_method.code);
      if (tipoV === "subscription_canceled" && s.cancel_at) em = str(s.cancel_at);
      r.k = (tipo === "assinatura_nova" ? "ass_" : "can_") + r.assinaturaId;
    }
    r.em = em;
    r.data = dataSP(em);
    r.mes = r.data.slice(0, 7);
    if (!r.mes) return null;
    r.k = r.k.replace(/[^A-Za-z0-9_-]/g, "");
    return r;
  }

  function docDoMes(mes) { return "vindi_" + mes; }

  function fold(s) { return str(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }

  /* Casa o cliente da Vindi com a ficha do Hub: vínculo explícito gravado na ficha primeiro (id do cliente na
     Vindi em c.vindiClienteIds, ou o nome como está na Vindi em c.vindiNomes), depois e-mail exato, depois nome
     (função do Hub, a mesma trava de nome das importações). Mais de uma ficha possível -> não casa (ambíguo). */
  function listaVinculo(v) { return (Array.isArray(v) ? v : (v == null || v === "" ? [] : [v])); }
  function ambiguo(hits) { return { ambiguo: true, candidatos: hits.map(function (c) { return c.nome; }) }; }
  function casarCliente(cli, clientes, bateNome) {
    cli = cli || {};
    var lista = (clientes || []).filter(function (c) { return c && c.id && !c._excluido; });
    /* v591: vínculo explícito pelo id do cliente na Vindi */
    var vid = str(cli.id);
    if (vid) {
      var porId = lista.filter(function (c) { return listaVinculo(c.vindiClienteIds).some(function (x) { return str(x) === vid; }); });
      if (porId.length === 1) return { id: porId[0].id, nome: porId[0].nome, por: "vinculo" };
      if (porId.length > 1) return ambiguo(porId);
    }
    var em = str(cli.email).toLowerCase();
    if (em) {
      var porEmail = lista.filter(function (c) {
        return [c.email, c.emailAcesso, c.emailFinanceiro].some(function (x) { return str(x).toLowerCase() === em; });
      });
      if (porEmail.length === 1) return { id: porEmail[0].id, nome: porEmail[0].nome, por: "email" };
    }
    var nome = str(cli.nome);
    if (!nome) return null;
    /* v591: vínculo explícito pelo nome como está na Vindi (c.vindiNomes) — comparação exata após normalizar */
    var nv = fold(nome);
    var porAlias = lista.filter(function (c) { return listaVinculo(c.vindiNomes).some(function (x) { return !!nv && fold(x) === nv; }); });
    if (porAlias.length === 1) return { id: porAlias[0].id, nome: porAlias[0].nome, por: "vinculo" };
    if (porAlias.length > 1) return ambiguo(porAlias);
    var bate = typeof bateNome === "function" ? bateNome : function (n, c) { return fold(n) === fold(c.nome); };
    var hits = lista.filter(function (c) { try { return !!bate(nome, c); } catch (e) { return false; } });
    if (hits.length === 1) return { id: hits[0].id, nome: hits[0].nome, por: "nome" };
    if (hits.length > 1) return ambiguo(hits);
    return null;
  }

  function usaVindi(c) {
    if (!c) return false;
    var m = fold(c.feeMetodo || c.meioPagamento || c.formaPagamento || "");
    return m.indexOf("vindi") >= 0;
  }
  function ativo(c) { return c && !c._excluido && (!c.status || c.status === "ativo"); }

  /* Resumo de um mês a partir do mapa {k: registro} gravado pelo receptor. */
  function resumoMes(eventosMap, clientes, bateNome) {
    var evs = Object.keys(eventosMap || {}).map(function (k) { return Object.assign({ k: k }, eventosMap[k]); })
      .filter(function (e) { return e && e.tipo; });
    evs.sort(function (a, b) { return String(b.em).localeCompare(String(a.em)); });
    var casar = function (e) { e.ficha = casarCliente(e.cliente, clientes, bateNome); return e; };
    evs.forEach(casar);
    var pagos = evs.filter(function (e) { return e.tipo === "pago"; });
    var estornos = evs.filter(function (e) { return e.tipo === "estorno"; });
    var pagoFat = {}, pagoCli = {};
    pagos.forEach(function (p) { if (p.faturaId) pagoFat[p.faturaId] = p; if (p.cliente && p.cliente.id) (pagoCli[p.cliente.id] = pagoCli[p.cliente.id] || []).push(p); });
    /* recusas: uma linha por cobrança (a última tentativa); resolvida se a fatura foi paga depois */
    var porCob = {};
    evs.filter(function (e) { return e.tipo === "rejeitado"; }).forEach(function (r) {
      var key = r.cobrancaId || r.k;
      var cur = porCob[key];
      if (!cur || String(r.em) > String(cur.em)) porCob[key] = Object.assign({}, r, { tentativas: Math.max(r.tentativa || 0, cur ? cur.tentativas : 0, cur ? (cur.tentativa || 0) : 0) });
    });
    var rejeitados = Object.keys(porCob).map(function (k) {
      var r = porCob[k];
      var pago = (r.faturaId && pagoFat[r.faturaId]) || ((pagoCli[r.cliente.id] || []).filter(function (p) { return String(p.em) > String(r.em); })[0]) || null;
      r.resolvida = !!pago; r.pagoEm = pago ? pago.em : "";
      return r;
    }).sort(function (a, b) { return (a.resolvida === b.resolvida) ? String(b.em).localeCompare(String(a.em)) : (a.resolvida ? 1 : -1); });
    var novas = evs.filter(function (e) { return e.tipo === "assinatura_nova"; });
    var canceladas = evs.filter(function (e) { return e.tipo === "assinatura_cancelada"; });
    var totalPago = Math.round(pagos.reduce(function (s, p) { return s + (p.valor || 0); }, 0) * 100) / 100;
    var totalEstorno = Math.round(estornos.reduce(function (s, p) { return s + (p.valor || 0); }, 0) * 100) / 100;
    /* clientes do Hub que pagam pela Vindi e ainda não têm pagamento no mês */
    var pagosIds = {};
    pagos.forEach(function (p) { if (p.ficha && p.ficha.id) pagosIds[p.ficha.id] = true; });
    var aguardando = (clientes || []).filter(function (c) { return ativo(c) && usaVindi(c) && !pagosIds[c.id]; })
      .map(function (c) { return { id: c.id, nome: c.nome }; })
      .sort(function (a, b) { return String(a.nome).localeCompare(String(b.nome), "pt-BR"); });
    return {
      eventos: evs, pagos: pagos, rejeitados: rejeitados, novas: novas, canceladas: canceladas, estornos: estornos,
      totalPago: totalPago, totalEstorno: totalEstorno, aguardando: aguardando,
      recusasAbertas: rejeitados.filter(function (r) { return !r.resolvida; }).length,
      semFicha: evs.filter(function (e) { return !e.ficha || !e.ficha.id; }).length
    };
  }

  function mesAnterior(mes) { var p = mes.split("-"); var y = +p[0], m = +p[1] - 1; if (m < 1) { m = 12; y--; } return y + "-" + String(m).padStart(2, "0"); }
  function mesSeguinte(mes) { var p = mes.split("-"); var y = +p[0], m = +p[1] + 1; if (m > 12) { m = 1; y++; } return y + "-" + String(m).padStart(2, "0"); }
  function mesAtual(d) { return dataSP((d || new Date()).toISOString()).slice(0, 7); }

  return { VERSAO: "591", TIPOS: TIPOS, normalizarEvento: normalizarEvento, dataSP: dataSP, docDoMes: docDoMes,
    casarCliente: casarCliente, resumoMes: resumoMes, usaVindi: usaVindi, mesAnterior: mesAnterior, mesSeguinte: mesSeguinte, mesAtual: mesAtual };
});
