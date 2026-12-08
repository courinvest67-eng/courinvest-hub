/* Teste do VindiCore (v591). Só dados inventados. Rodar: node vindi-core.test.js */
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

eq("meses", [V.mesAnterior("2026-01"), V.mesSeguinte("2026-12"), V.docDoMes("2026-12")], ["2025-12", "2027-01", "vindi_2026-12"]);
eq("versão", V.VERSAO, "591");

if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); } else console.log("vindi-core: tudo ok");
