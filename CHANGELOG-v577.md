# Courinvest Hub v577

Versão do service worker: `577` (cache `courinvest-v577`). Construída em cima da v576 (`70c260b`). `CV_VERSAO` 577, `*-core.js?v=577`, `FamiliaCore.VERSAO` 577.

## Proventos & Renda Passiva do relatório, refeita

Pedido do Igor: a parte de proventos e renda passiva do relatório estava toda errada. A auditoria numa carteira real (cálculo conferido contra o arquivo de proventos do Gorila) achou quatro erros no Hub, todos corrigidos aqui.

**1. Juros de renda fixa entravam como provento.** O juro de um CDB (ticker `CDB_PRE_…`) e os pagamentos de ETFs de renda fixa (TIP, TFLO, GOVT) entravam no "Recebido 12M", na média mensal, no card Brasil/Exterior, no gráfico e no Ganho Líquido. O DY e o DoC só excluíam parte (o CDB passava, porque a regra de renda fixa não reconhecia ticker com "_"). O relatório dizia "532 pagamentos de renda variável" ao lado de "543 pagamentos recebidos". Agora toda a seção usa só renda variável, e o importador do Gorila não traz mais juros de renda fixa como provento.

**2. Dividend on Cost do exterior inflado (~5x).** No XLSX do Gorila o Preço Médio dos ativos no exterior vem em dólar (o Preço e a Posição vêm em reais). O custo era calculado como se o PM fosse reais. Agora custo = quantidade × PM × câmbio do mês, a mesma conta da carteira. Vale para todo cliente com ativos no exterior. Cliente com carteira na moeda nativa não converte.

**3. Gráfico "Evolução Mensal da Renda Passiva" mudava pagamento do dia 1º de mês.** `new Date("2026-04-01")` é meia-noite UTC e, no horário de Brasília, cai em 31/03: o pagamento ia para o mês anterior. Agora o mês sai direto do texto da data.

**4. Ganho Líquido somava proventos demais.** Entravam juros de renda fixa e pagamentos de meses depois do mês do relatório. Agora só renda variável e só até o mês do relatório.

Detalhe: BDR que já saiu da carteira (ex.: final 31, 32, 33) caía em "Outros" nos proventos; agora entra em BDRs.

**Não mudou:** a janela de 12 meses, o DY (que já usava só o patrimônio em renda variável), a regra do exterior, a ficha do cliente, nenhum dado salvo. Proventos de renda fixa já importados continuam no cadastro, só não entram mais no relatório.

**Testes:** `proventos.test.js` ganhou os casos novos (ticker de CDB, ETFs de renda fixa, importador, mês do dia 1º no fuso de Brasília, custo do exterior em dólar, cliente do exterior). Os testes antigos de custo (que assumiam PM em reais) foram corrigidos. Mais os demais `*.test.js` da raiz e `functions/push.test.js`.

## Depois de publicar

Recarregar o Hub (fechar e abrir o app). Reabrir o relatório do cliente: Recebido 12M, média, DY e DoC mudam. Nada vai para cliente sem o Igor mandar.
