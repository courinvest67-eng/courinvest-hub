/* Teste da rotina de avisos (v566) sem Firebase de verdade: firebase-admin, firebase-functions e
   nodemailer são trocados por versões em memória. Só dados inventados. Rodar: node functions/push.test.js */
var Module = require("module");
var falhas = 0;
function eq(nome, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.error("FALHOU " + nome + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); } else console.log("ok " + nome); }

/* ---- Firestore em memória ---- */
var DB = {};
function col(nome) { DB[nome] = DB[nome] || {}; return DB[nome]; }
function docRef(c, id) {
  return { id: id, _c: c,
    get: async function () { var v = col(c)[id]; return { id: id, exists: v !== undefined, data: function () { return v; }, ref: docRef(c, id) }; },
    set: async function (v, o) { col(c)[id] = (o && o.merge) ? Object.assign({}, col(c)[id] || {}, v) : v; },
    delete: async function () { delete col(c)[id]; } };
}
var autoId = 0;
var fakeDb = {
  collection: function (c) { return { doc: function (id) { return docRef(c, id); }, get: async function () { return { docs: Object.keys(col(c)).map(function (id) { return { id: id, data: function () { return col(c)[id]; } }; }) }; }, add: async function (v) { var id = "auto" + (++autoId); col(c)[id] = v; return docRef(c, id); } }; },
  getAll: async function () { var refs = [].slice.call(arguments); return Promise.all(refs.map(function (r) { return r.get(); })); },
  batch: function () { var ops = []; return { set: function (r, v) { ops.push([r, v]); }, commit: async function () { for (var i = 0; i < ops.length; i++) await ops[i][0].set(ops[i][1]); } }; }
};
var ENVIADAS = [];
var TOKENS_RUINS = { "tok-velho": true };
var fakeAdmin = { apps: [], initializeApp: function () { this.apps.push(1); }, firestore: function () { return fakeDb; },
  messaging: function () { return { sendEachForMulticast: async function (m) {
    ENVIADAS.push({ titulo: m.webpush.notification.title, n: m.tokens.length, link: m.webpush.fcmOptions.link });
    var resp = m.tokens.map(function (t) { return TOKENS_RUINS[t] ? { success: false, error: { code: "messaging/registration-token-not-registered" } } : { success: true }; });
    return { responses: resp, successCount: resp.filter(function (r) { return r.success; }).length, failureCount: resp.filter(function (r) { return !r.success; }).length };
  } }; } };
var fakes = {
  "firebase-admin": fakeAdmin,
  "firebase-functions/v2/https": { onCall: function (o, h) { return h; }, HttpsError: function (code, msg) { var e = new Error(msg); e.code = code; return e; } },
  "firebase-functions/v2/scheduler": { onSchedule: function (o, h) { h.opts = o; return h; } },
  "firebase-functions/params": { defineSecret: function () { return { value: function () { return ""; } }; } },
  "nodemailer": {}
};
var load0 = Module._load;
Module._load = function (req) { if (fakes[req]) return fakes[req]; return load0.apply(this, arguments); };
var F = require("./index.js");
Module._load = load0;
var V = require("./vencimentos-core.js");

(async function () {
  eq("agenda 8h São Paulo", [F.vencimentosDiario.opts.schedule, F.vencimentosDiario.opts.timeZone], ["0 8 * * *", "America/Sao_Paulo"]);
  var hoje = V.hojeISO(new Date());
  function addDias(n) { var m = hoje.split("-"); return new Date(Date.UTC(+m[0], +m[1] - 1, +m[2] + n)).toISOString().slice(0, 10); }
  col("workspaces").main = { cl: [
    { id: "a", nome: "Cliente Alfa", status: "ativo", vencOperacional: { "CDB OUT|Banco": { status: "contatar", vencIso: addDias(-1), ativo: "CDB Out", tipo: "cdb", inst: "Banco", valor: 900 } } },
    { id: "b", nome: "Cliente Beta", status: "encerrado" },
    { id: "x", nome: "Cliente Excluído", status: "ativo", _updatedAt: 1 }
  ], config: { _clExcl: { x: 5 } } };
  col("workspaces").main_ativos = {
    a: { ativos: [{ tk: "CDB A", nm: "CDB A", tp: "cdb", inst: "Banco", posR: 1000, venc: addDias(0) }, { tk: "LCA A", nm: "LCA A", tp: "lca", inst: "Banco", posR: 2000, venc: addDias(20) }] },
    b: { ativos: [{ tk: "CDB B", nm: "CDB B", tp: "cdb", inst: "Banco", posR: 1000, venc: addDias(0) }] },
    x: { ativos: [{ tk: "CDB X", nm: "CDB X", tp: "cdb", inst: "Banco", posR: 1000, venc: addDias(0) }] }
  };
  col("push_tokens")["tok-cel"] = { token: "tok-cel", email: "courinvest.67@gmail.com", nome: "Celular" };
  col("push_tokens")["tok-tab"] = { token: "tok-tab", email: "courinvest.67@gmail.com", nome: "Tablet" };
  col("push_tokens")["tok-velho"] = { token: "tok-velho", email: "courinvest.67@gmail.com", nome: "Antigo" };
  col("push_tokens")["tok-estranho"] = { token: "tok-estranho", email: "outra.pessoa@example.com", nome: "Outro" };

  await F.vencimentosDiario({});
  eq("3 avisos (hoje, vencido, 30 dias) só dos clientes ativos", ENVIADAS.map(function (e) { return e.titulo; }), ["🔔 Cliente Alfa: vence HOJE", "⛔ Cliente Alfa: venceu há 1 dia, sem reinvestimento", "📅 Cliente Alfa: vence em 20 dias"]);
  eq("só aparelhos do consultor", ENVIADAS[0].n, 3);
  eq("link abre a aba Vencimentos", ENVIADAS[0].link, "https://courinvest67-eng.github.io/courinvest-hub/?pg=vencimentos");
  eq("aparelho desinstalado removido", Object.keys(col("push_tokens")).sort(), ["tok-cel", "tok-estranho", "tok-tab"]);
  eq("3 registros de já avisado", Object.keys(col("push_enviados")).length, 3);
  var st = col("push_status").vencimentos;
  eq("status gravado", [st.avisosHoje, st.notificacoes, st.dia], [3, 3, hoje]);
  eq("aparelho desinstalado tentado uma vez só", [st.tokensRemovidos, st.falhas, ENVIADAS[1].n], [1, 1, 2]);

  ENVIADAS = [];
  await F.vencimentosDiario({});
  eq("segunda rodada no mesmo dia não repete", ENVIADAS.length, 0);

  /* botões do Hub: teste e resumo (função callable pushPedido) */
  function pedido(tipo, email) { return F.pushPedido({ auth: email ? { token: { email: email } } : null, data: { tipo: tipo } }); }
  ENVIADAS = [];
  var r1 = await pedido("teste", "courinvest.67@gmail.com");
  eq("teste enviado", [r1.status, ENVIADAS[0].titulo, r1.aparelhos, r1.ok], ["enviado", "🔔 Teste do Courinvest Hub", 2, 2]);
  var r2 = await pedido("resumo_vencimentos", "Courinvest.67@gmail.com");
  eq("resumo enviado", [r2.status, ENVIADAS[1].titulo], ["enviado", "⏰ Vencimentos dos clientes"]);
  var erro = null; try { await pedido("teste", "intruso@example.com"); } catch (e) { erro = e.code; }
  eq("outro e-mail recusado", erro, "permission-denied");
  erro = null; try { await pedido("teste", null); } catch (e) { erro = e.code; }
  eq("sem login recusado", erro, "unauthenticated");
  eq("nada enviado nos recusados", ENVIADAS.length, 2);

  if (falhas) { console.error(falhas + " falha(s)"); process.exit(1); }
  console.log("Todos os testes da rotina de avisos passaram.");
})().catch(function (e) { console.error(e); process.exit(1); });
