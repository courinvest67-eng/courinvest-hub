# Courinvest Hub v592

Versão do service worker: `592` (cache `courinvest-v592`). Construída em cima da **v591 publicada** (merge `a599539`). Não inclui a v586. **Não publicada, nada gravado no Firestore de produção, regras do Firestore sem mudança, webhooks da Vindi intocados.**

## Financeiro › Vindi ao vivo: previsão de entrada na conta PJ (interno)

O cartão debitado pela Vindi só entra na conta PJ cerca de 30 dias depois, já sem a taxa da Vindi. A aba “Vindi ao vivo” ganhou o bloco **💰 Previsão de entrada na conta PJ**:

- **Resumo do total líquido previsto** por **semana** (padrão), **dia** ou **mês** de crédito, com bruto, taxa e líquido de cada período.
- **Virada de mês**: o bloco junta os pagamentos do mês escolhido e do mês anterior (ex.: débitos de novembro que entram em dezembro, débitos de dezembro que entram em janeiro).
- **Data prevista** = data do débito + prazo (padrão **30 dias corridos**, editável; não considera fim de semana nem feriado). O Igor ainda não confirmou se o prazo é corrido ou útil.
- **Taxa por bandeira** (informada pelo Igor em 09/12/2026, cartão de crédito): **Visa 1,99%, Mastercard 1,99%, Elo 3,19%**, mais um valor fixo por transação com **padrão 0**. Bandeira **não informada ou outra** (Amex, Hipercard…): **1,99%** como estimativa. Tudo editável no bloco (campos Visa, Mastercard, Elo, “Outras / não informada”, fixa por transação e prazo) e gravado em `config.vindiRepasse = {taxasPorBandeira:{visa,mastercard,elo}, taxaOutras, taxaFixa, prazoDias}`.
- A bandeira vem de `cartao.bandeira` do registro; variações são normalizadas (“mastercard”, “master”, “MasterCard”, “master_card” → Mastercard; “visa” → Visa; “elo” → Elo).
- **Por pagamento**: cliente, débito, data prevista de entrada, **bandeira**, **percentual aplicado**, bruto, taxa em R$, líquido e origem (“estimada”, “bandeira não informada · taxa estimada 1,99%” ou “Vindi”).
- **Nova tabela “Por bandeira”**: pagamentos, bruto, taxa e líquido de cada bandeira.
- **Aviso** no topo diz as taxas por bandeira e **quantos pagamentos estão com bandeira não informada ou outra**.
- **Informado pela Vindi vs. estimado**: se um registro trouxer `taxaVindi`, `liquidoVindi` e/ou `creditoVindi`, esses valores mandam e ficam marcados “Vindi”. Hoje o aviso da Vindi não traz esses campos.
- Ficam **fora** da previsão: pagamentos estornados e pagamentos por Pix/boleto (quando o aviso informa o meio); a tela avisa quantos. Pagamento sem meio informado é tratado como cartão, com a etiqueta “meio não informado”.
- Linhas cuja data prevista já passou ganham “data já passou: confira no extrato”.
- A tela só **lê** os avisos (como antes); a única gravação é a configuração da taxa/prazo, feita pelo Igor.
- Uso interno: nada disto aparece no Painel do Cliente nem nos relatórios. O câmbio não é afetado.

## Técnico

- `vindi-core.js`: `previsaoRecebimento`, `repasseCfg`, `taxaConfigurada`, `somarDias` (aritmética em UTC, sem erro de fuso). `normalizarEvento` não mudou: **o receptor (Cloud Function) não precisa de novo deploy**.
- `useVindiMes(mes, mesExtra)` escuta também o mês anterior (só leitura).
- Pré-visualização de exemplo (`vindidemo=1`) ganhou pagamentos inventados do mês anterior.
- Versão 592 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts e `VERSAO` dos núcleos e nos testes que conferem a versão.
- `vindi-core.test.js`: testes novos, só com dados inventados (virada de mês/ano, prazo, normalização de bandeira, taxa por bandeira e “outras”, taxas editadas + fixa, taxa e data da Vindi, estorno, Pix, duplicado, agrupamento por bandeira/dia/semana/mês).
