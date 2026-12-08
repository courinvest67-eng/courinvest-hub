/* Courinvest Hub v590 — rotina diária do valor de mercado das milhas.
   1) lê UMA vez o endpoint público de preço médio de venda de milhas (uso: referência para o cliente, não revenda);
   2) guarda o último valor VÁLIDO de cada programa em workspaces/milhas_mercado (leitura/escrita só do consultor e do Admin SDK);
   3) recalcula o bloco "milhas" dos documentos de painel que JÁ existem (portalClientes/*), só esse campo.
   Assim o painel recebe a cotação do dia sem mudar nenhuma regra do Firestore e sem expor dado interno (o cliente continua lendo só o
   próprio documento). Falha na leitura nunca zera nada: mantém o último valor e a data dele.
   db, fetchFn e agora entram por parâmetro para testar sem Firebase e sem rede. */
const MM = require("./milhas-mercado-core.js");

const USER_AGENT = "Courinvest-Hub/1.0 (leitura diaria de referencia de milhas; courinvest.67@gmail.com)";

async function lerFonte(fetchFn, timeoutMs) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs || 15000) : null;
  try {
    const r = await fetchFn(MM.FONTE_URL, { headers: { Accept: "application/json", "User-Agent": USER_AGENT }, signal: ctl ? ctl.signal : undefined });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return MM.interpretarResposta(await r.json());
  } catch (e) {
    return { precos: {}, problemas: [], erro: String((e && e.message) || e) };
  } finally {
    if (t) clearTimeout(t);
  }
}

async function executar({ db, fetchFn, agora, log }) {
  const say = log || function () {};
  const quando = (agora || new Date()).toISOString();
  const ref = db.collection("workspaces").doc("milhas_mercado");
  const snap = await ref.get();
  const anterior = snap && snap.exists ? snap.data() : null;
  const leitura = await lerFonte(fetchFn);
  const estado = MM.atualizarEstado(anterior, leitura, quando);
  await ref.set(estado);
  let atualizados = 0, vistos = 0;
  const painel = await db.collection("portalClientes").get();
  for (const d of painel.docs) {
    const dados = d.data();
    if (!dados || !dados.milhas || !Array.isArray(dados.milhas.programas)) continue;
    vistos++;
    const novo = MM.valorar(dados.milhas, estado);
    if (JSON.stringify(novo) === JSON.stringify(dados.milhas)) continue;
    await d.ref.update({ milhas: novo });
    atualizados++;
  }
  const resumo = { ok: estado.ultimaTentativaOk, erro: estado.ultimoErro, problemas: estado.problemas, precos: Object.keys(estado.precos).reduce((o, k) => { o[k] = estado.precos[k].preco; return o; }, {}), paineisComMilhas: vistos, paineisAtualizados: atualizados };
  say("[milhasMercado]", JSON.stringify(resumo));
  return resumo;
}

module.exports = { executar, lerFonte, USER_AGENT };
