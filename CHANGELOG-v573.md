# Courinvest Hub v573

Versão do service worker: `573` (cache `courinvest-v573`). Construída em cima da v572 (`d8ec950`). Constante única `CV_VERSAO` (os `*-core.js?v=`, o service worker e o rótulo da barra lateral saem dela).

## Dividend Yield e Dividend on Cost só sobre renda variável

Pedido do Igor: o percentual da renda passiva tem que ser só sobre o patrimônio que de fato gera essa renda — não sobre o patrimônio total. Os 2,42% e 2,85% da v572 pareciam baixos: o texto dizia “recebido / patrimônio atual”, a base incluía ETFs de renda fixa no exterior (SHY, BOXX) e o custo das posições do exterior era multiplicado de novo pelo câmbio, mesmo o preço médio do Gorila já vindo em reais.

**Base (denominador):** patrimônio atual (DY) e custo de aquisição (DoC) dos ativos de **renda variável no Brasil e no exterior**:

- Classe do Gorila **Renda Variável** (ações, FIIs, FI-Infra quando o Gorila os coloca nessa classe — no XLSX costumam vir como Sub-Classe “FIIs”) e **Investimento No Exterior**, **exceto caixa e renda fixa no exterior** (ETFs de tesouro/bonds, money market, BOXX, SHY e equivalentes; saldo em moeda).
- FI-Infra entra na base quando o rendimento entra no numerador: se o ativo paga provento de renda variável, o patrimônio dele entra no denominador.
- Renda fixa brasileira (Tesouro, CDB, LCI…) e caixa ficam de fora.

**Numerador:** proventos recebidos nos 12 meses do relatório (ou, na ficha, nos últimos 12 meses), **sem** juros/cupons de renda fixa (ex.: rendimentos de SHY) e sem amortização de RF.

**DoC:** o custo é quantidade × preço médio já em R$. Se o preço e a posição fecham em reais, o câmbio **não** é aplicado de novo.

A ficha (💎 Proventos) e o Relatório Mensal usam a mesma conta (`cvKpisRendaPassiva`) e passam a mostrar também **DY e DoC do Brasil e do exterior**. Textos: “Recebido / Patrimônio em renda variável” e “Recebido / Custo de aquisição desses mesmos ativos”. Sem termos internos.

O Painel do Cliente não exibe DY/DoC — nada a alterar lá.

**Rótulo da barra lateral:** estava fixo em “v571”; agora mostra `v` + `CV_VERSAO`.

**Testes:** `proventos.test.js` (dados inventados) — FI-Infra na base, SHY/BOXX e Tesouro de fora, custo sem câmbio em dobro, DY/DoC Brasil e exterior, carteira só de RF com percentual zero, rótulos e versão da barra.

## Depois de publicar

Recarregar o Hub uma vez. Os percentuais da ficha e do relatório mudam na hora, sem reimportar.
