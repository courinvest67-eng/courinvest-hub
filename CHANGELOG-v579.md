# Courinvest Hub v579

Versão do service worker: `579` (cache `courinvest-v579`). Construída em cima da v578 (`ae6a715`). `CV_VERSAO` 579, `*-core.js?v=579`, `FamiliaCore.VERSAO` 579.

## O que mudou

Na parte de **proventos e renda passiva** do Relatório Mensal (pré-visualização e PDF) e na sub-aba Proventos da ficha, saem todas as informações de custo de aquisição: os valores de Dividend on Cost (Brasil, Exterior/EUA e consolidado), o cartão DoC, as linhas "Base do DoC" e as menções a custo de aquisição / base de custo / preço médio nessa seção.

Permanece o Dividend Yield separado em **Brasil**, **Exterior (EUA)** e **consolidado**, cada um com o recebido em 12 meses e a base de patrimônio usada:

- **Brasil:** proventos do Brasil ÷ patrimônio em renda variável no Brasil (sem renda fixa).
- **Exterior (EUA):** proventos do exterior ÷ patrimônio em dólar investido no exterior.
- **Consolidado:** renda variável (Brasil + exterior), sem caixa nem renda fixa.

O layout dos cartões fica só com o Dividend Yield (em largura cheia, sem coluna vazia no lugar do DoC). Na ficha, os KPIs dessa sub-aba passam a ser patrimônio e DY (12M), com a quebra Brasil / Exterior no DY em reais.

Não muda o que está fora dessa seção: o "custo de aquisição convertido" do passo a passo de IR, a explicação do Ganho Líquido ("patrimônio atual − custo de aquisição") e o texto de abertura do resumo. A conta interna do DoC continua no código (não aparece mais para o cliente).

O Painel do Cliente não mostrava DoC nem custo de aquisição na renda passiva; nada a alterar lá.

## Testes

`proventos.test.js`: a seção de yield do relatório e a ficha de proventos não trazem DoC, custo de aquisição nem preço médio; os cartões de Dividend Yield e as bases (Brasil, Exterior, consolidado) continuam. Os demais testes de cálculo (bases do yield, etc.) seguem iguais, com dados inventados. Mais os demais `*.test.js` da raiz e `functions/push.test.js`.

## Depois de publicar

Recarregar o Hub (fechar e abrir o app, ou Ctrl+Shift+R). Nada vai para cliente sem o Igor mandar.
