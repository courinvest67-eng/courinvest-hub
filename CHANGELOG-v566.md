# Courinvest Hub v566 (teste, não publicada)

Versão do service worker: `566`. Construída em cima da v565 (carteira ao vivo), pode ir junto com ela ou depois.

## Avisos de vencimento no celular e no tablet

Todo dia às **8h (horário de Brasília)** chega um aviso push nos aparelhos do consultor, mesmo com o Hub fechado:

| Quando | Aviso |
|---|---|
| 30 dias antes (ou ao entrar na janela de 30 dias) | 📅 *Cliente*: vence em N dias |
| 7 dias antes | ⏰ *Cliente*: vence em N dias |
| No dia | 🔔 *Cliente*: vence HOJE · avise para reinvestir |
| Vencido e não marcado "Reinvestido" | ⛔ *Cliente*: venceu há N dias, sem reinvestimento (1, 3 e 7 dias depois, e então 1 vez por semana até 60 dias) |

- Cada etapa chega **uma vez só** por título (`push_enviados`). Se no mesmo dia houver mais de 4 avisos, os 3 mais urgentes saem sozinhos e o resto vem num resumo.
- Tocar no aviso abre o Hub direto na aba **Vencimentos** (`?pg=vencimentos`).
- Só clientes ativos (fora inativos/encerrados/excluídos). Só aparelhos cadastrados pelo e-mail do consultor. **Nada é enviado a clientes** e nenhum texto leva taxa da Courinvest.
- O aviso de "vencido" para quando o título é marcado **Reinvestido** na fila da aba Vencimentos (a mesma fila de antes).

### Aba Vencimentos

- Cartão novo **🔔 Avisos no celular e no tablet**: passo a passo (instalar o app, chave Web Push, rotina diária, ativar), campo com o nome do aparelho, botão **Ativar notificações neste aparelho**, **Enviar teste**, **Mandar resumo de hoje**, lista dos aparelhos que recebem (com Remover), situação da rotina das 8h e a prévia do que sai na próxima rodada.
- Indicadores: **Vencidos sem reinvestir** (agora conta também o que já saiu da carteira e não foi confirmado), **30**, **60** e **90 dias**, total monitorado.

### Correção: "1D RESTANTES" no dia do vencimento

A conta de dias usava meio-dia da data de vencimento menos a meia-noite de hoje, arredondando para cima: um título que vencia **hoje** aparecia como "1D RESTANTES". Agora é por data de calendário, no fuso de São Paulo, em todos os lugares: aba Vencimentos, fila, card do Dashboard, sino de notificações, Rebalanceamento e módulo de Renda Fixa. O sino também passou a usar a mesma data da aba Vencimentos (planilha, nome do ativo ou data digitada) e ignora posições liquidadas.

### Reserva sem servidor

Enquanto a rotina das 8h não estiver no ar (ou se ela não rodar por mais de 36 h), o Hub continua mostrando os alertas de vencimento no sino e como notificação local ao abrir o app, como antes.

## De onde vêm as datas

1. **Gorila (XLSX):** coluna **Vencimento** da tabela de posições. No lote de 30/11/2026 (25 clientes), 136 títulos de renda fixa com data e 100% dos CDB/LCI/LCA/CRI/CRA/debêntures/Tesouro com a coluna preenchida; as linhas de renda fixa sem data são fundos (sem vencimento).
2. **Nome do ativo** quando a coluna falta ("CDB … 28/07/2029", "NOV/2028", Tesouro pelo ano) — marcado como estimado.
3. **Data digitada no Hub** (aba Vencimentos › Informar datas faltantes), que vale nos próximos imports.
4. **Renda fixa lançada à mão** na ficha (campo vencimento).
5. **Fila de reinvestimento:** depois que o título vence e some do próximo import, ele continua na fila até ser marcado "Reinvestido".

Limites: o Gorila mostra a posição do fim do período importado; um título resgatado antes do vencimento só sai quando chegar o próximo import. Títulos no exterior (bonds) não trazem vencimento no Gorila; relatórios consolidados de fora (ex.: EFG) só entram se o ativo tiver data no nome ou digitada.

## Arquivos

- `vencimentos-core.js` (novo): datas, contagem de dias no fuso de SP, coleta, etapas, controle de repetição e textos. Sem dependências. Cópia idêntica em `functions/vencimentos-core.js` (o teste confere).
- `vencimentos-core.test.js` (novo): `node vencimentos-core.test.js`.
- `functions/push.test.js` (novo): `node functions/push.test.js`, roda a rotina com Firebase simulado.
- `functions/index.js`: `vencimentosDiario` (agendada, 8h America/Sao_Paulo) e `pushPedido` (callable para os botões). `enviarRelatorioEmail` não mudou.
- `firebase-messaging-sw.js` (novo, na raiz ao lado do index.html): service worker de push do FCM. O service worker do app é montado em memória e o FCM precisa de um arquivo de verdade.
- `firestore.rules`: `push_tokens` (consultor lê e grava), `push_enviados` e `push_status` (consultor só lê; a função grava).
- `index.html`: `diasAteVenc`, `cvRegistrarPush` e afins, `AvisosPushCard`, indicadores, link `?pg=`, aviso com o app aberto, demo `?preview=553&aba=vencimentos&vencdemo=1`, `SW_VERSION = '566'`.

## Para ligar (uma vez)

1. **Publicar a v566** no GitHub Pages (como as outras versões).
2. **Publicar no Firebase** (precisa de alguém logado no Firebase com acesso de Proprietário/Editor ao projeto `dashboard-courinvest`; o plano Blaze já está ativo):
   ```
   npm install -g firebase-tools
   firebase login
   cd courinvest-hub/functions && npm install && cd ..
   firebase deploy --project dashboard-courinvest --only firestore:rules,functions:vencimentosDiario,functions:pushPedido
   ```
   Na primeira vez o Firebase ativa sozinho Cloud Scheduler, Cloud Functions, Cloud Build, Artifact Registry e Cloud Run (pode pedir para confirmar). Custo esperado: zero (1 execução por dia, bem dentro da cota grátis).
   Atenção: `firestore:rules` troca as regras no ar pelo arquivo do repositório. O arquivo é o espelho das regras atuais + as novas; se alguma regra foi mexida direto no console depois, confira antes.
   Alternativa sem o computador do Igor: `firebase login:ci` gera um token; com ele (ou uma conta de serviço com papel Firebase Admin) um agente na nuvem roda o mesmo `firebase deploy --token …`.
3. **Chave Web Push:** Firebase › Configurações do projeto › Cloud Messaging › Certificados push da Web › Gerar par de chaves. Copiar a chave pública e colar no passo 2 do cartão (vale para todos os aparelhos).
4. **Em cada aparelho** (celular e tablet):
   - iPhone/iPad (iOS/iPadOS 16.4+): abrir o Hub no Safari › Compartilhar › Adicionar à Tela de Início › abrir pelo ícone › entrar › Vencimentos › dar um nome (ex.: "Celular do Igor") › **Ativar notificações neste aparelho** › Permitir.
   - Android: Chrome › menu ⋮ › Instalar app (opcional, mas recomendado) › Vencimentos › nome › **Ativar notificações neste aparelho** › Permitir.
   - Tocar em **Enviar teste**.
5. No dia seguinte às 8h o cartão mostra "Rotina das 8h: ok" com a última execução.
