/* Teste do VindiCore (v592). Só dados inventados. Rodar: node vindi-core.test.js */
var V = require("./vindi-core.js");
var falhas = 0;
function eq(nome, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }
var pp = function (fim, band) { return { card_number_last_four: fim, card_number_first_six: "999999", token: "nao-guardar", payment_company: { name: band } }; };
var cli = function (id, nome, email) { return { id: id, name: nome, email: email, registry_code: "00000000000" }; };

var pago = V.normalizarEvento({ event: { type: "bill_paid", created_at: "2026-12-03T10:00:01-03:00", data: { bill: {
  id: 111, amount: "510.0", customer: cli(9, "Fulana Exemplo", "FULANA@EXEMPLO.COM"),
  subscription: { id: 77, plan: { name: "Gestão Financeira" } },
  charges: [{ id: 222, status: "paid", paid_at: "2026-12-03T09:59:58-03:00", payment_method: { code: "credit_card" }, last_transaction: { payment_profile: pp("4242", "Visa") } }] } } } });
eq("pago: tipo/valor/mes", [pago.tipo, pago.valor, pago.mes, pago.data, pago.k], ["pago", 510, "2026-12", "2026-12-03", "pago_111"]);
eq("pago: cartão só bandeira+final", pago.cartao, { bandeira: "Visa", final: "4242" });
eq("pago: sem CPF/token", JSON.stringify(pago).indexOf("00000000000") < 0 && JSON.stringify(pago).indexOf("nao-guardar") < 0 && JSON.stringify(pago).indexOf("999999") < 0, true);
eq("pago: e-mail minúsculo", pago.cliente.email, "fulana@exemplo.com");

var rej = V.normalizarEvento({ event: { type: "charge_rejected", created_at: "2026-12-05T08:00:00-03:00", data: { charge: {
  id: 333, amount: "790.0", attempt_count: 1, next_attempt: "2026-12-08T00:00:00-03:00", bill: { id: 444 }, customer: cli(10, "Beltrano Teste", ""),
  last_transaction: { id: 555, status: "rejected", gateway_message: "Saldo insuficiente", payment_profile: pp("0001", "MasterCard") } } } } });
eq("rejeitada", [rej.tipo, rej.valor, rej.motivo, rej.faturaId, rej.k, rej.cartao.final], ["rejeitado", 790, "Saldo insuficiente", "444", "rej_333_555", "0001"]);

var nova = V.normalizarEvento({ event: { type: "subscription_created", created_at: "2026-12-08T15:32:00-03:00", data: { subscription: {
  id: 888, customer: cli(11, "Ciclana Nova", "c@n.com"), plan: { name: "GF Família" }, payment_profile: pp("7777", "Elo"),
  product_items: [{ status: "active", quantity: 1, pricing_schema: { price: "890.0" } }] } } } });
eq("assinatura nova", [nova.tipo, nova.valor, nova.plano, nova.k], ["assinatura_nova", 890, "GF Família", "ass_888"]);
var can = V.normalizarEvento({ event: { type: "subscription_canceled", created_at: "2026-12-04T12:00:00-03:00", data: { subscription: { id: 999, cancel_at: "2026-12-04T11:59:00-03:00", customer: cli(9, "Fulana Exemplo", "fulana@exemplo.com"), plan: { name: "GF" }, product_items: [] } } } });
eq("cancelada", [can.tipo, can.data, can.k], ["assinatura_cancelada", "2026-12-04", "can_999"]);

eq("ignora test", V.normalizarEvento({ event: { type: "test", data: {} } }), null);
eq("ignora lixo", [V.normalizarEvento(null), V.normalizarEvento({}), V.normalizarEvento({ event: { type: "bill_paid", data: {} } })], [null, null, null]);
eq("meia-noite UTC vira dia anterior em SP", V.dataSP("2026-12-01T01:00:00Z"), "2026-11-30");

var clientes = [
  { id: "a", nome: "Fulana Exemplo da Silva", email: "fulana@exemplo.com", status: "ativo", feeMetodo: "vindi" },
  { id: "b", nome: "Beltrano Teste", status: "ativo", feeMetodo: "vindi" },
  { id: "c", nome: "Outro Cliente", status: "ativo", feeMetodo: "pix" },
  { id: "d", nome: "Parado Vindi", status: "encerrado", feeMetodo: "vindi" }
];
eq("casa por e-mail", V.casarCliente(pago.cliente, clientes), { id: "a", nome: "Fulana Exemplo da Silva", por: "email" });
eq("casa por nome", V.casarCliente(rej.cliente, clientes), { id: "b", nome: "Beltrano Teste", por: "nome" });
eq("sem ficha", V.casarCliente(nova.cliente, clientes), null);
var amb = V.casarCliente({ nome: "X" }, clientes, function () { return true; });
eq("ambíguo não casa", amb.ambiguo, true);

var mapa = {}; [pago, rej, nova, can].forEach(function (r) { mapa[r.k] = r; });
var res = V.resumoMes(mapa, clientes);
eq("resumo: totais", [res.pagos.length, res.totalPago, res.rejeitados.length, res.recusasAbertas, res.novas.length, res.canceladas.length], [1, 510, 1, 1, 1, 1]);
eq("resumo: aguardando = Vindi ativo sem pagamento", res.aguardando.map(function (x) { return x.id; }), ["b"]);
var pagoDepois = V.normalizarEvento({ event: { type: "bill_paid", created_at: "2026-12-08T09:00:00-03:00", data: { bill: { id: 444, amount: "790.0", customer: cli(10, "Beltrano Teste", ""), charges: [{ id: 333, status: "paid", paid_at: "2026-12-08T09:00:00-03:00", last_transaction: { payment_profile: pp("0001", "MasterCard") } }] } } } });
mapa[pagoDepois.k] = pagoDepois;
var res2 = V.resumoMes(mapa, clientes);
eq("recusa resolvida quando a fatura é paga", [res2.rejeitados[0].resolvida, res2.recusasAbertas, res2.aguardando.length], [true, 0, 0]);
eq("evento repetido não duplica (mesma chave)", V.normalizarEvento({ event: { type: "bill_paid", created_at: "2026-12-03T10:00:01-03:00", data: { bill: { id: 111, amount: "510.0", charges: [] } } } }).k, "pago_111");
/* v591: vínculo explícito na ficha (vindiNomes / vindiClienteIds). Só dados inventados. */
var fichasAlias = [
  { id: "p1", nome: "Bel Principal", grupoFamiliarNome: "Família Bel&Caio", vindiNomes: ["Beltrana Souza Exemplo Lima"] },
  { id: "p2", nome: "Beltrana Exemploo", grupoFamiliarNome: "Família Bel&Caio" },
  { id: "p3", nome: "Caio Exemplo", grupoFamiliarNome: "Família Bel&Caio" }
];
eq("alias vindiNomes casa com a ficha", V.casarCliente({ nome: "Beltrana Souza Exemplo Lima", email: "" }, fichasAlias), { id: "p1", nome: "Bel Principal", por: "vinculo" });
eq("alias ignora acento/maiúscula/pontuação", V.casarCliente({ nome: "BÉLTRANA  souza-exemplo lima", email: "" }, fichasAlias), { id: "p1", nome: "Bel Principal", por: "vinculo" });
eq("alias é exato: nome parecido não casa", V.casarCliente({ nome: "Beltrana Souza", email: "" }, fichasAlias), null);
eq("alias como texto (não lista) também vale", V.casarCliente({ nome: "Zé Inventado" }, [{ id: "z", nome: "José Inventado", vindiNomes: "Zé Inventado" }]), { id: "z", nome: "José Inventado", por: "vinculo" });
var dupAlias = [{ id: "x1", nome: "Um", vindiNomes: ["Nome Vindi"] }, { id: "x2", nome: "Dois", vindiNomes: ["nome vindi"] }];
var ambAlias = V.casarCliente({ nome: "Nome Vindi" }, dupAlias);
eq("mesmo alias em duas fichas = ambíguo", [ambAlias.ambiguo, ambAlias.candidatos], [true, ["Um", "Dois"]]);
eq("alias em ficha excluída não conta", V.casarCliente({ nome: "Nome Vindi" }, [{ id: "x1", nome: "Um", vindiNomes: ["Nome Vindi"], _excluido: true }, { id: "x2", nome: "Dois" }]), null);
eq("id da Vindi vinculado", V.casarCliente({ id: "555", nome: "Qualquer Nome" }, [{ id: "q", nome: "Ficha Q", vindiClienteIds: [555] }]), { id: "q", nome: "Ficha Q", por: "vinculo" });
eq("id da Vindi vazio não vincula", V.casarCliente({ id: "", nome: "Qualquer Nome" }, [{ id: "q", nome: "Ficha Q", vindiClienteIds: [""] }]), null);
eq("e-mail continua antes do alias de nome", V.casarCliente({ nome: "Nome Vindi", email: "e@x.com" }, [{ id: "x1", nome: "Um", vindiNomes: ["Nome Vindi"] }, { id: "e1", nome: "Email", email: "e@x.com" }]), { id: "e1", nome: "Email", por: "email" });
eq("sem vínculo: nome igual continua casando por nome", V.casarCliente({ nome: "Caio Exemplo" }, fichasAlias), { id: "p3", nome: "Caio Exemplo", por: "nome" });
var resAlias = V.resumoMes({ k1: { tipo: "pago", cliente: { nome: "Beltrana Souza Exemplo Lima", email: "" }, valor: 100, em: "2026-12-01T12:00:00-03:00" } }, fichasAlias);
eq("resumo do mês usa o alias", [resAlias.semFicha, resAlias.pagos[0].ficha.nome], [0, "Bel Principal"]);

/* v592: previsão de entrada na conta PJ (débito + prazo; taxa por bandeira; Vindi informa = manda). Só dados inventados. */
var pg = function (k, data, valor, extra) { return Object.assign({ k: k, tipo: "pago", data: data, em: data + "T12:00:00-03:00", valor: valor, faturaId: k.replace("pago_", ""), cobrancaId: "c" + k, cliente: { id: "1", nome: "Cliente " + k }, cartao: { bandeira: "Visa", final: "1111" }, meio: "credit_card" }, extra || {}); };
var band = function (b) { return { cartao: b == null ? null : { bandeira: b, final: "2222" } }; };
eq("somarDias: virada de mês e de ano", [V.somarDias("2026-11-30", 30), V.somarDias("2026-12-08", 30), V.somarDias("2026-12-31", 30), V.somarDias("2027-01-31", 30)], ["2026-12-30", "2027-01-07", "2027-01-30", "2027-03-02"]);
eq("cfg padrão: Visa/Master 1,99%, Elo 3,19%, outras 1,99%, fixa 0, prazo 30", V.repasseCfg(null), { taxasPorBandeira: { visa: 1.99, mastercard: 1.99, elo: 3.19 }, taxaOutras: 1.99, taxaFixa: 0, prazoDias: 30 });
eq("cfg: aceita vírgula e limita taxa e prazo", V.repasseCfg({ taxasPorBandeira: { elo: "2,5" }, taxaOutras: 99, taxaFixa: "0,5", prazoDias: 999 }), { taxasPorBandeira: { visa: 1.99, mastercard: 1.99, elo: 2.5 }, taxaOutras: 30, taxaFixa: 0.5, prazoDias: 120 });
eq("cfg: taxa 0 por bandeira vale (não volta ao padrão)", V.repasseCfg({ taxasPorBandeira: { visa: 0 } }).taxasPorBandeira.visa, 0);
eq("normaliza bandeiras", ["mastercard", "master", "MasterCard", "master_card", "MASTER", "Visa", "VISA", "Elo", "elo"].map(V.normalizarBandeira), ["mastercard", "mastercard", "mastercard", "mastercard", "mastercard", "visa", "visa", "elo", "elo"]);
eq("outras bandeiras ficam sem chave", ["American Express", "Amex", "Hipercard", "", null].map(V.normalizarBandeira), [null, null, null, null, null]);

var pad = V.previsaoRecebimento([pg("pago_1", "2026-11-20", 1000), pg("pago_2", "2026-12-03", 500)], [], {}, "2026-12-09");
eq("padrão Visa 1,99%", pad.linhas.map(function (l) { return [l.bandeira, l.pctAplicado, l.taxa, l.liquido, l.taxaOrigem]; }), [["visa", 1.99, 19.9, 980.1, "bandeira"], ["visa", 1.99, 9.95, 490.05, "bandeira"]]);
eq("novembro cai em dezembro; dezembro cai em janeiro", pad.linhas.map(function (l) { return l.credito; }), ["2026-12-20", "2027-01-02"]);
eq("hoje depois do crédito marca atrasada", V.previsaoRecebimento([pg("pago_1", "2026-11-01", 100)], [], {}, "2026-12-09").linhas[0].atrasada, true);

var bands = V.previsaoRecebimento([
  pg("pago_1", "2026-12-01", 1000, band("Visa")),
  pg("pago_2", "2026-12-01", 1000, band("MasterCard")),
  pg("pago_3", "2026-12-01", 1000, band("master")),
  pg("pago_4", "2026-12-01", 1000, band("Elo")),
  pg("pago_5", "2026-12-01", 1000, band("American Express")),
  pg("pago_6", "2026-12-01", 1000, band(null))
], [], {}, "");
eq("taxa por bandeira", bands.linhas.map(function (l) { return [l.bandeira, l.pctAplicado, l.taxa]; }), [["visa", 1.99, 19.9], ["mastercard", 1.99, 19.9], ["mastercard", 1.99, 19.9], ["elo", 3.19, 31.9], ["nao_informada", 1.99, 19.9], ["nao_informada", 1.99, 19.9]]);
eq("origem da taxa: bandeira vs outras", bands.linhas.map(function (l) { return l.taxaOrigem; }), ["bandeira", "bandeira", "bandeira", "bandeira", "outras", "outras"]);
eq("sem bandeira: conta as duas (Amex e vazia)", [bands.semBandeira, bands.total.semBandeira], [2, 2]);
eq("bandeira informada mas outra: guarda o nome", [bands.linhas[4].bandeiraNome, bands.linhas[4].bandeiraInformada, bands.linhas[5].bandeiraNome, bands.linhas[5].bandeiraInformada], ["American Express", true, "", false]);
eq("por bandeira: grupos", bands.porBandeira.map(function (g) { return [g.chave, g.rotulo, g.pct, g.n, g.bruto, g.taxa, g.liquido]; }), [["visa", "Visa", 1.99, 1, 1000, 19.9, 980.1], ["mastercard", "Mastercard", 1.99, 2, 2000, 39.8, 1960.2], ["elo", "Elo", 3.19, 1, 1000, 31.9, 968.1], ["nao_informada", "Não informada / outra", 1.99, 2, 2000, 39.8, 1960.2]]);
eq("total", [bands.total.bruto, bands.total.taxa, bands.total.liquido], [6000, 131.4, 5868.6]);

var edit = V.previsaoRecebimento([pg("pago_1", "2026-12-01", 1000, band("Elo")), pg("pago_2", "2026-12-01", 1000, band("Hipercard"))], [], { taxasPorBandeira: { elo: 2 }, taxaOutras: 2.5, taxaFixa: 1 }, "");
eq("taxas editadas + fixa por transação", edit.linhas.map(function (l) { return [l.pctAplicado, l.taxa, l.liquido]; }), [[2, 21, 979], [2.5, 26, 974]]);

var comTaxa = V.previsaoRecebimento([pg("pago_1", "2026-11-20", 1000), pg("pago_2", "2026-11-22", 510), pg("pago_3", "2026-12-03", 500)], [], {}, "2026-12-09");
eq("grupos por mês de crédito", comTaxa.porMes.map(function (g) { return [g.chave, g.n, g.liquido]; }), [["2026-12", 2, 1479.95], ["2027-01", 1, 490.05]]);
eq("grupos por dia de crédito", comTaxa.porDia.map(function (g) { return g.chave; }), ["2026-12-20", "2026-12-22", "2027-01-02"]);
eq("semana: segunda a domingo", comTaxa.porSemana.map(function (g) { return g.rotulo; }), ["2026-12-14|2026-12-20", "2026-12-21|2026-12-27", "2026-12-28|2027-01-03"]);
eq("prazo configurável", V.previsaoRecebimento([pg("pago_1", "2026-12-01", 100)], [], { prazoDias: 31 }, "").linhas[0].credito, "2027-01-01");

var inf = V.previsaoRecebimento([pg("pago_1", "2026-12-01", 100, { taxaVindi: "3.1", creditoVindi: "2026-12-29" }), pg("pago_2", "2026-12-01", 200, { liquidoVindi: 195 }), pg("pago_3", "2026-12-01", 300)], [], {}, "");
eq("Vindi informa taxa e data: manda sobre a bandeira", [inf.linhas[0].taxa, inf.linhas[0].liquido, inf.linhas[0].taxaOrigem, inf.linhas[0].pctAplicado, inf.linhas[0].credito, inf.linhas[0].creditoOrigem], [3.1, 96.9, "vindi", null, "2026-12-29", "vindi"]);
eq("Vindi informa só o líquido: taxa = bruto - líquido", [inf.linhas[1].taxa, inf.linhas[1].liquido, inf.linhas[1].taxaOrigem, inf.linhas[1].creditoOrigem], [5, 195, "vindi", "prazo"]);
eq("mistura: contagem por origem", [inf.total.vindi, inf.total.estimado, inf.total.semTaxa], [2, 1, 0]);

var est = V.previsaoRecebimento([pg("pago_1", "2026-12-01", 100), pg("pago_2", "2026-12-01", 200, { meio: "pix", cartao: null }), pg("pago_3", "2026-12-01", 50), pg("pago_4", "2026-12-01", 70, { meio: "", cartao: null })], [{ tipo: "estorno", faturaId: "3", cobrancaId: "x" }], {}, "");
eq("estorno e Pix ficam fora da previsão", [est.linhas.length, est.estornadas.length, est.foraCartao.length, est.total.bruto], [2, 1, 1, 170]);
eq("meio não informado entra, com aviso", est.linhas.filter(function (l) { return l.meioNaoInformado; }).length, 1);
eq("pagamento repetido (mesma chave) não duplica", V.previsaoRecebimento([pg("pago_1", "2026-12-01", 100), pg("pago_1", "2026-12-01", 100)], [], {}, "").linhas.length, 1);
eq("ignora o que não é pagamento", V.previsaoRecebimento([{ k: "x", tipo: "rejeitado", valor: 5, data: "2026-12-01" }], [], {}, "").linhas.length, 0);
eq("sem dados", [V.previsaoRecebimento(null, null, null, "").linhas.length, V.previsaoRecebimento([], [], {}, "").total.bruto], [0, 0]);

eq("meses", [V.mesAnterior("2026-01"), V.mesSeguinte("2026-12"), V.docDoMes("2026-12")], ["2025-12", "2027-01", "vindi_2026-12"]);
eq("versão", V.VERSAO, "592");

if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); } else console.log("vindi-core: tudo ok");
