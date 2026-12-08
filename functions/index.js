/**
 * Courinvest Hub — Cloud Function de envio de relatórios por e-mail
 * ---------------------------------------------------------------
 * Recebe (via httpsCallable, chamado pelo app): nome/e-mail do cliente, tipo de
 * serviço (GP ou GF), mês de referência e o PDF do relatório em base64.
 * Envia o e-mail via Gmail SMTP (conta courinvest.67@gmail.com), com o PDF
 * anexado, usando o template abaixo.
 *
 * Só pode ser chamado por um usuário autenticado no Firebase (o próprio app).
 * A senha de app do Gmail fica em Secret Manager — nunca no código-fonte.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const nodemailer = require("nodemailer");
const admin = require("firebase-admin");
const VencCore = require("./vencimentos-core.js");
const MilhasMercadoJob = require("./milhas-mercado-job.js");

if (!admin.apps.length) admin.initializeApp();

const GMAIL_APP_PASSWORD = defineSecret("GMAIL_APP_PASSWORD");

/* ==== CONFIGURAÇÃO ==== */
const GMAIL_USER = "courinvest.67@gmail.com";
const REMETENTE = `"Courinvest Consultoria" <${GMAIL_USER}>`;

/* Apenas este e-mail pode disparar envios (mesmo padrão de whitelist do app) */
const WHITELIST = ["courinvest.67@gmail.com"];

/* ===== Template do e-mail — varia o texto conforme GP (patrimônio) ou GF (financeira) ===== */
function montarEmailHtml({ clienteNome, tipoServico, mesRefNome }) {
  const primeiroNome = String(clienteNome || "").split(" ")[0];
  const tituloServico = tipoServico === "GP" ? "Gestão de Patrimônio" : "Gestão Financeira";
  const textoIntro =
    tipoServico === "GP"
      ? "Preparamos a análise da sua carteira: patrimônio, rentabilidade e comparativo com os principais benchmarks do mês."
      : "Preparamos o panorama do seu orçamento: receitas, despesas, evolução por categoria e recomendações personalizadas.";
  const emoji = tipoServico === "GP" ? "📈" : "📊";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Relatório ${tituloServico} — ${mesRefNome}</title>
</head>
<body style="margin:0;padding:0;background:#F1F3F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F3F8;padding:32px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#0A1628;border-radius:16px 16px 0 0;">
          <tr>
            <td style="padding:32px 36px 28px;background:linear-gradient(135deg,#0A1628 0%,#142B52 100%);border-radius:16px 16px 0 0;">
              <div style="font-size:11px;letter-spacing:3px;color:#D4A328;font-weight:700;text-transform:uppercase;margin-bottom:10px;">
                ${emoji} ${tituloServico} · ${mesRefNome}
              </div>
              <div style="font-size:24px;line-height:1.3;font-weight:800;color:#fff;">
                Seu relatório está pronto, ${primeiroNome}.
              </div>
            </td>
          </tr>
        </table>
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;">
          <tr>
            <td style="padding:32px 36px;">
              <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#334155;">
                Olá, ${primeiroNome}!
              </p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#334155;">
                ${textoIntro}
              </p>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#334155;">
                O relatório completo em PDF está anexado a este e-mail. Qualquer dúvida, ajuste ou se quiser agendar
                uma conversa de acompanhamento, é só responder este e-mail — estamos à disposição.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 8px;">
                <tr>
                  <td style="background:#D4A328;border-radius:8px;">
                    <a href="mailto:${GMAIL_USER}" style="display:inline-block;padding:12px 22px;font-size:13px;font-weight:700;color:#0A1628;text-decoration:none;">
                      Falar com meu consultor
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 36px 32px;">
              <div style="height:1px;background:#EEF1F6;margin-bottom:24px;"></div>
              <p style="margin:0;font-size:11px;line-height:1.6;color:#94A3B8;">
                Este e-mail foi enviado automaticamente pela Courinvest Consultoria em Investimentos com base
                nos dados financeiros compartilhados por você. As informações são confidenciais — não repasse
                este e-mail a terceiros.
              </p>
            </td>
          </tr>
        </table>
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#0A1628;border-radius:0 0 16px 16px;">
          <tr>
            <td align="center" style="padding:20px 36px;">
              <div style="font-size:10px;letter-spacing:2px;color:#4A5F82;text-transform:uppercase;">
                Courinvest Consultoria em Investimentos
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

exports.enviarRelatorioEmail = onCall(
  { secrets: [GMAIL_APP_PASSWORD], region: "us-central1", cors: true },
  async (request) => {
    /* ===== 1. Autenticação ===== */
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "É preciso estar autenticado para enviar relatórios.");
    }
    const emailChamador = request.auth.token && request.auth.token.email;
    if (!emailChamador || !WHITELIST.includes(emailChamador)) {
      throw new HttpsError("permission-denied", "Usuário não autorizado a enviar relatórios.");
    }

    /* ===== 2. Validação do payload ===== */
    const { clienteNome, clienteEmail, tipoServico, mesRefNome, pdfBase64 } = request.data || {};
    if (!clienteEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clienteEmail)) {
      throw new HttpsError("invalid-argument", "E-mail do cliente inválido ou ausente.");
    }
    if (!pdfBase64 || typeof pdfBase64 !== "string" || pdfBase64.length < 100) {
      throw new HttpsError("invalid-argument", "PDF do relatório não foi recebido corretamente.");
    }
    if (tipoServico !== "GP" && tipoServico !== "GF") {
      throw new HttpsError("invalid-argument", "tipoServico deve ser 'GP' ou 'GF'.");
    }
    /* Limite de segurança: base64 de ~20MB já cobre relatórios bem extensos (Gmail aceita até 25MB) */
    const tamanhoBytesAprox = (pdfBase64.length * 3) / 4;
    if (tamanhoBytesAprox > 20 * 1024 * 1024) {
      throw new HttpsError("invalid-argument", "PDF gerado é grande demais para envio por e-mail (limite: 20MB).");
    }

    /* ===== 3. Monta e envia o e-mail via Gmail SMTP ===== */
    const tituloServico = tipoServico === "GP" ? "Gestão de Patrimônio" : "Gestão Financeira";
    const nomeArquivo = `Relatorio_${tituloServico.replace(/\s+/g, "_")}_${(mesRefNome || "").replace(/[\/\s]+/g, "-")}_${String(clienteNome || "cliente").replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`;

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD.value(),
      },
    });

    try {
      const info = await transporter.sendMail({
        from: REMETENTE,
        to: clienteEmail,
        replyTo: GMAIL_USER,
        subject: `${tipoServico === "GP" ? "📈" : "📊"} Seu Relatório de ${mesRefNome} está pronto — Courinvest`,
        html: montarEmailHtml({ clienteNome, tipoServico, mesRefNome }),
        attachments: [
          {
            filename: nomeArquivo,
            content: pdfBase64,
            encoding: "base64",
          },
        ],
      });

      console.log(`✅ E-mail enviado para ${clienteEmail} (${tipoServico} · ${mesRefNome}) — id: ${info.messageId}`);
      return { success: true, id: info.messageId };
    } catch (err) {
      console.error("Erro ao enviar e-mail via Gmail SMTP:", err);
      throw new HttpsError("internal", err.message || "Erro inesperado ao enviar e-mail.");
    }
  }
);

/* =====================================================================
 * v566 — Avisos de vencimento no celular e no tablet (Firebase Cloud Messaging)
 * ---------------------------------------------------------------------
 * Todo dia às 8h (São Paulo) lê a base do Hub (workspaces/main + main_ativos), calcula os
 * vencimentos de renda fixa dos clientes ativos e manda push para os aparelhos do consultor
 * cadastrados em push_tokens (botão "Ativar notificações neste aparelho" na aba Vencimentos).
 * pushPedido atende os botões "Enviar teste" e "Mandar resumo de hoje".
 * Etapas: 30 dias, 7 dias, no dia e vencido sem reinvestimento (1, 3, 7 dias e depois semanal
 * até 60 dias, enquanto o título não for marcado "Reinvestido"). Cada etapa sai uma vez só:
 * o que já foi enviado fica em push_enviados. Nada é enviado a clientes.
 * ===================================================================== */
const HUB_URL = "https://courinvest67-eng.github.io/courinvest-hub/";
const LINK_VENC = HUB_URL + "?pg=vencimentos";
const ICONE = HUB_URL + "icon-192.png?v=557";

async function carregarBaseHub(db) {
  const [mainSnap, ativosSnap] = await Promise.all([
    db.collection("workspaces").doc("main").get(),
    db.collection("workspaces").doc("main_ativos").get(),
  ]);
  const main = mainSnap.exists ? mainSnap.data() || {} : {};
  const ativos = ativosSnap.exists ? ativosSnap.data() || {} : {};
  const excl = (main.config && main.config._clExcl) || {};
  const clientes = (main.cl || []).filter((c) => c && !(excl[c.id] && excl[c.id] >= (c._updatedAt || 0)));
  return { clientes, ativos, config: main.config || {} };
}

/* Só aparelhos do consultor (mesma whitelist do app). */
async function carregarTokens(db) {
  const snap = await db.collection("push_tokens").get();
  return snap.docs
    .map((d) => Object.assign({ _id: d.id }, d.data()))
    .filter((t) => t.token && WHITELIST.includes(String(t.email || "").toLowerCase()) && t.ativo !== false);
}

async function enviarParaAparelhos(db, tokens, notif) {
  if (!tokens.length) return { ok: 0, falhas: 0, removidos: 0 };
  const msg = {
    tokens: tokens.map((t) => t.token),
    notification: { title: notif.titulo, body: notif.corpo },
    webpush: {
      headers: { Urgency: "high", TTL: String(20 * 3600) },
      notification: { title: notif.titulo, body: notif.corpo, icon: ICONE, badge: ICONE, tag: notif.tag || "courinvest", renotify: false, data: { link: notif.link || LINK_VENC } },
      fcmOptions: { link: notif.link || LINK_VENC },
    },
    data: { link: notif.link || LINK_VENC, tipo: notif.tipo || "vencimento" },
  };
  const res = await admin.messaging().sendEachForMulticast(msg);
  let removidos = 0;
  const lixo = [];
  res.responses.forEach((r, i) => {
    if (r.success) return;
    const code = (r.error && r.error.code) || "";
    console.warn("[push] falhou para", tokens[i].nome || tokens[i].plataforma || "aparelho", code);
    if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) lixo.push(tokens[i]._id);
  });
  for (const id of lixo) {
    await db.collection("push_tokens").doc(id).delete().catch(() => {});
    removidos++;
    const i = tokens.findIndex((t) => t._id === id);
    if (i >= 0) tokens.splice(i, 1); /* não tenta de novo nas próximas notificações da mesma rodada */
  }
  return { ok: res.successCount, falhas: res.failureCount, removidos };
}

async function rodarAvisosVencimento(opts) {
  const db = admin.firestore();
  const hoje = VencCore.hojeISO(new Date());
  const { clientes, ativos } = await carregarBaseHub(db);
  const itens = VencCore.coletarItens(clientes, ativos, hoje);
  const candidatos = VencCore.planejarAvisos(itens, null);
  const enviados = {};
  if (candidatos.length) {
    const refs = candidatos.map((a) => db.collection("push_enviados").doc(a.id));
    for (let i = 0; i < refs.length; i += 100) {
      const snaps = await db.getAll(...refs.slice(i, i + 100));
      snaps.forEach((s) => { if (s.exists) enviados[s.id] = true; });
    }
  }
  const avisos = VencCore.planejarAvisos(itens, enviados);
  const tokens = await carregarTokens(db);
  const notifs = VencCore.montarNotificacoes(avisos, { max: 4 });
  let ok = 0, falhas = 0, removidos = 0, gravados = 0;
  for (const n of notifs) {
    const r = await enviarParaAparelhos(db, tokens, n);
    ok += r.ok; falhas += r.falhas; removidos += r.removidos;
    if (r.ok > 0) {
      const batch = db.batch();
      n.ids.forEach((id) => {
        const av = avisos.find((a) => a.id === id);
        batch.set(db.collection("push_enviados").doc(id), {
          etapa: av ? av.etapa : "", vencIso: av ? av.item.vencIso : "", clienteId: av ? av.item.clienteId : "",
          enviadoEm: Date.now(), dia: hoje,
        });
        gravados++;
      });
      await batch.commit();
    }
  }
  const resumo = VencCore.resumir(itens);
  const status = {
    ultimaExecucao: Date.now(), dia: hoje, origem: (opts && opts.origem) || "agendado",
    itens: itens.length, avisosHoje: avisos.length, notificacoes: notifs.length,
    entregues: ok, falhas, tokensRemovidos: removidos, aparelhos: tokens.length, registrados: gravados,
    resumo: { vencidos: resumo.vencidos.n, hoje: resumo.hoje.n, d30: resumo.d30.n, d90: resumo.d90.n },
  };
  await db.collection("push_status").doc("vencimentos").set(status);
  console.log("[vencimentos]", JSON.stringify(status));
  return status;
}

exports.vencimentosDiario = onSchedule(
  { schedule: "0 8 * * *", timeZone: "America/Sao_Paulo", region: "us-central1", retryCount: 1, memory: "256MiB" },
  async () => { await rodarAvisosVencimento({ origem: "agendado" }); }
);

/* Pedidos do próprio Hub (botões da aba Vencimentos), só do e-mail do consultor:
 * { tipo: "teste" } → push de teste; { tipo: "resumo_vencimentos" } → resumo do dia agora;
 * { tipo: "rodar_avisos" } → roda a rotina das 8h na hora (respeita o "já avisado").
 * É uma função "callable" (HTTPS) e não um gatilho do Firestore, para não depender da região do banco. */
exports.pushPedido = onCall({ region: "us-central1", cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "É preciso estar autenticado.");
  const email = String((request.auth.token && request.auth.token.email) || "").toLowerCase();
  if (!WHITELIST.includes(email)) throw new HttpsError("permission-denied", "Usuário não autorizado.");
  const pedido = request.data || {};
  const db = admin.firestore();
  try {
    if (pedido.tipo === "rodar_avisos") return Object.assign({ status: "enviado" }, await rodarAvisosVencimento({ origem: "manual" }));
    const tokens = await carregarTokens(db);
    let notif;
    if (pedido.tipo === "resumo_vencimentos") {
      const { clientes, ativos } = await carregarBaseHub(db);
      notif = VencCore.resumoDoDia(VencCore.coletarItens(clientes, ativos, VencCore.hojeISO(new Date())));
    } else {
      notif = { titulo: "🔔 Teste do Courinvest Hub", corpo: "Se esta mensagem chegou, os avisos de vencimento estão funcionando neste aparelho.", tag: "teste", tipo: "teste" };
    }
    const r = await enviarParaAparelhos(db, tokens, notif);
    return { status: "enviado", ok: r.ok, falhas: r.falhas, removidos: r.removidos, aparelhos: tokens.length };
  } catch (e) {
    console.error("[pushPedido]", e);
    throw new HttpsError("internal", String((e && e.message) || e).slice(0, 300));
  }
});

/* v590 — valor de mercado das milhas no Painel do Cliente: lê o preço médio de venda de milhas uma vez por dia, guarda o último valor
 * válido em workspaces/milhas_mercado e recalcula o campo "milhas" dos painéis existentes (Admin SDK: não muda regra do Firestore).
 * Ver functions/milhas-mercado-job.js. Node 20 já traz fetch. */
exports.milhasMercadoDiario = onSchedule(
  { schedule: "30 7 * * *", timeZone: "America/Sao_Paulo", region: "us-central1", retryCount: 1, memory: "256MiB", timeoutSeconds: 120 },
  async () => { await MilhasMercadoJob.executar({ db: admin.firestore(), fetchFn: fetch, agora: new Date(), log: console.log }); }
);
