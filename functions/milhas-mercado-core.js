/* Courinvest Hub v590 — valor de mercado das milhas (Painel do Cliente).
   Fonte do preço: preço médio de venda de milhas no mercado, em R$ por milheiro (1.000 milhas), lido UMA vez por dia por uma
   Cloud Function agendada (functions/milhas-mercado-job.js) do endpoint público que o próprio site da MaxMilhas usa na página
   "vender milhas": GET https://serverless-offer.maxmilhas.com.br/offer/market-analysis, campo price24HoursAgo.
   Cobre só Smiles, LATAM Pass e TudoAzul. Livelo, Esfera, pontos de banco e ALL Accor não têm cotação aí: ficam com o saldo e,
   se o consultor cadastrou uma referência manual na ficha, usam essa referência; senão, "sem cotação de mercado".
   Regras: o valor NUNCA é fixo; valor zero, ausente ou fora de faixa nunca vira R$ 0 (mantém o último valor válido, com a data dele).
   Sem DOM, sem Firebase e sem rede. Este arquivo é copiado para functions/ (há teste que confere as duas cópias). */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.MilhasMercadoCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var FONTE_URL = "https://serverless-offer.maxmilhas.com.br/offer/market-analysis";
  var CAMPO = "price24HoursAgo";
  var TIPO = "preço médio de venda no mercado, R$ por milheiro";
  var PRECO_MIN = 3;       /* R$/milheiro: abaixo disso é lixo */
  var PRECO_MAX = 200;
  var VARIACAO_MAX = 0.5;  /* mais de 50% de uma leitura para a outra: suspeito, mantém o último valor */
  var DIAS_DEFASADA = 5;   /* a partir daqui o painel avisa que a cotação está desatualizada */

  function round2(n) { var x = +n; return isFinite(x) ? Math.round(x * 100) / 100 : 0; }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function nacional(x) { return String(x && x.international) === "0"; }

  /* Programas com cotação automática: id do Hub → como achar na resposta */
  var PROGRAMAS = [
    { id: "smiles", nome: "Smiles", casa: function (x) { return nacional(x) && fold(x.name) === "smiles"; } },
    { id: "latam", nome: "LATAM Pass", casa: function (x) { return nacional(x) && fold(x.name).indexOf("latam pass") === 0; } },
    { id: "azul", nome: "TudoAzul", casa: function (x) { return nacional(x) && fold(x.name) === "tudoazul"; } }
  ];

  function idsComCotacao() { return PROGRAMAS.map(function (p) { return p.id; }); }

  /* Resposta crua da fonte → { precos: {id: número}, problemas: [texto] }. Preço inválido não entra. */
  function interpretarResposta(dados) {
    var out = { precos: {}, problemas: [] };
    if (!Array.isArray(dados)) { out.problemas.push("resposta fora do formato esperado"); return out; }
    PROGRAMAS.forEach(function (p) {
      var item = dados.filter(p.casa)[0];
      var v = item ? Number(item[CAMPO]) : NaN;
      if (!item) out.problemas.push(p.id + ": programa não veio na resposta");
      else if (!isFinite(v) || v <= 0) out.problemas.push(p.id + ": sem preço no momento");
      else if (v < PRECO_MIN || v > PRECO_MAX) out.problemas.push(p.id + ": preço fora da faixa esperada");
      else out.precos[p.id] = round2(v);
    });
    return out;
  }

  function aceitarPreco(novo, anterior) {
    if (!(isFinite(novo) && novo >= PRECO_MIN && novo <= PRECO_MAX)) return false;
    if (!(anterior > 0)) return true;
    return Math.abs(novo / anterior - 1) <= VARIACAO_MAX;
  }

  /* Estado guardado em workspaces/milhas_mercado. Cada programa guarda o último valor VÁLIDO e a hora da leitura dele. */
  function estadoVazio() {
    return { versao: 1, fonte: FONTE_URL, campo: CAMPO, tipo: TIPO, precos: {}, ultimaTentativa: null, ultimaTentativaOk: false, ultimoErro: null, problemas: [] };
  }
  function atualizarEstado(anterior, leitura, agoraIso) {
    var est = estadoVazio();
    var ant = anterior && typeof anterior === "object" ? anterior : {};
    if (ant.precos && typeof ant.precos === "object") {
      Object.keys(ant.precos).forEach(function (id) {
        var p = ant.precos[id];
        if (p && p.preco > 0) est.precos[id] = { preco: round2(p.preco), em: p.em || null, nome: p.nome || id };
      });
    }
    leitura = leitura || { precos: {}, problemas: [] };
    var ok = 0;
    var problemas = (leitura.problemas || []).slice();
    PROGRAMAS.forEach(function (p) {
      var novo = leitura.precos ? leitura.precos[p.id] : undefined;
      if (novo == null) return;
      var antes = est.precos[p.id] && est.precos[p.id].preco;
      if (aceitarPreco(+novo, antes)) { est.precos[p.id] = { preco: round2(novo), em: agoraIso, nome: p.nome }; ok++; }
      else problemas.push(p.id + ": variação acima de " + Math.round(VARIACAO_MAX * 100) + "% — mantido o último valor");
    });
    est.ultimaTentativa = agoraIso;
    est.problemas = problemas.slice(0, 10);
    est.ultimoErro = leitura.erro ? String(leitura.erro).slice(0, 200) : (ok === 0 ? "nenhum preço válido na leitura" : null);
    est.ultimaTentativaOk = ok > 0 && !leitura.erro;
    return est;
  }

  /* Data (AAAA-MM-DD) no fuso de São Paulo */
  function dataSP(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    } catch (e) { return d.toISOString().slice(0, 10); }
  }

  function diasEntre(isoData, hojeIsoData) {
    var a = String(isoData || "").slice(0, 10).split("-"), b = String(hojeIsoData || "").slice(0, 10).split("-");
    if (a.length < 3 || b.length < 3) return null;
    var da = Date.UTC(+a[0], +a[1] - 1, +a[2]), db = Date.UTC(+b[0], +b[1] - 1, +b[2]);
    if (isNaN(da) || isNaN(db)) return null;
    return Math.round((db - da) / 86400000);
  }

  /* Valora os programas do documento de milhas do painel. Idempotente: parte só de saldo e da referência manual (refMilheiro),
     nunca do valor anterior. Prioridade: preço de mercado → referência manual → sem cotação. Sem custo médio em lugar nenhum. */
  function valorar(milhas, estado) {
    var m = milhas && typeof milhas === "object" ? JSON.parse(JSON.stringify(milhas)) : { programas: [] };
    var progs = Array.isArray(m.programas) ? m.programas : [];
    var precos = estado && estado.precos ? estado.precos : {};
    var total = 0, totalMilhas = 0, sem = 0, mercadoEm = "";
    progs.forEach(function (p) {
      delete p.cotacao; delete p.precoMilheiro; delete p.valor; delete p.cotacaoEm;
      var saldo = Math.max(0, Math.round(+p.saldo || 0));
      p.saldo = saldo;
      totalMilhas += saldo;
      var mk = precos[p.id];
      var preco = 0;
      if (mk && mk.preco > 0 && aceitarPreco(+mk.preco, 0)) {
        preco = round2(mk.preco);
        p.cotacao = "mercado";
        p.cotacaoEm = dataSP(mk.em) || null;
        if (p.cotacaoEm && p.cotacaoEm > mercadoEm) mercadoEm = p.cotacaoEm;
      } else if (+p.refMilheiro > 0) {
        preco = round2(p.refMilheiro);
        p.cotacao = "referencia";
        p.cotacaoEm = p.refEm || null;
      }
      if (preco > 0) { p.precoMilheiro = preco; p.valor = round2((saldo / 1000) * preco); total += p.valor; }
      else sem++;
      if (!p.cotacaoEm) delete p.cotacaoEm;
    });
    progs.sort(function (a, b) { return ((b.valor != null ? b.valor : -1) - (a.valor != null ? a.valor : -1)) || (b.saldo - a.saldo); });
    m.programas = progs;
    m.total = round2(total);
    m.totalMilhas = totalMilhas;
    m.semCotacao = sem;
    if (mercadoEm) m.mercadoEm = mercadoEm; else delete m.mercadoEm;
    delete m.base; delete m.totalCusto; delete m.custoMilheiro;
    return m;
  }

  return {
    FONTE_URL: FONTE_URL, CAMPO: CAMPO, TIPO: TIPO, PRECO_MIN: PRECO_MIN, PRECO_MAX: PRECO_MAX, VARIACAO_MAX: VARIACAO_MAX, DIAS_DEFASADA: DIAS_DEFASADA,
    PROGRAMAS: PROGRAMAS, idsComCotacao: idsComCotacao, interpretarResposta: interpretarResposta, aceitarPreco: aceitarPreco,
    estadoVazio: estadoVazio, atualizarEstado: atualizarEstado, dataSP: dataSP, diasEntre: diasEntre, valorar: valorar, round2: round2
  };
});
