# Courinvest Hub v578

Versão do service worker: `578` (cache `courinvest-v578`). Construída em cima da v577 (`4683293`). `CV_VERSAO` 578, `*-core.js?v=578`, `FamiliaCore.VERSAO` 578.

## O que estava acontecendo depois do "📥 Gorila" na ficha (v577 no ar)

O aviso verde da importação aparecia certo (ativos, patrimônio, "proventos atualizados"), mas o relatório saía com números de antes. Reproduzido em Chromium sem tela, abrindo a ficha de um cliente com importação anterior, rentabilidade em dólar de um extrato antigo da Vest e centenas de proventos lançados à mão, e rodando a importação do jeito que o botão roda. Duas causas independentes:

**1. Extrato antigo da Vest mandava no relatório de outro mês.** Quando o cliente tinha uma rentabilidade da Vest salva de meses atrás, o relatório usava essa rentabilidade em dólar (de setembro, positiva, enquanto o mês novo era negativo) por cima do mês novo, e buscava o câmbio na data do extrato antigo (o de setembro, em vez do fechamento de novembro). O efeito cambial saía como a diferença entre a rentabilidade em reais do mês novo e a de dólar do mês velho (bem menor que o real). Agora o extrato da Vest só vale se for do mesmo mês das posições importadas (`cvVestDoMes`), e a data do câmbio é a do mês das posições. Corrigido também o sinal de menos no valor em dólar quando a rentabilidade é negativa (aparecia sem o "-").

**2. Os proventos novos provavelmente não chegavam à nuvem (documento principal passava de 1 MiB).** Causa provável: não dá para ler o Firestore daqui, então o limite foi demonstrado com uma nuvem de mentira nos testes, não medido no documento real. O Firestore limita cada documento a 1 MiB e o Hub guarda todos os clientes no mesmo documento (`workspaces/main`). O arquivo de proventos do Gorila traz milhares de lançamentos por cliente (~250 bytes cada): um só cliente grande passa de 700 KB. O salvamento do documento principal era recusado ("exceeds the maximum size"), sem aviso grande na tela (só o indicador de sincronização vira "OFFLINE"); os ativos iam, porque ficam num documento à parte (`main_ativos`). Ao reabrir ou recarregar, o cliente voltava com os proventos e os campos de antes. Agora, passando de 150 lançamentos, os proventos do cliente vão para documentos próprios (`workspaces/prov_<id>_<n>`, até 1000 por documento) e o documento principal guarda só a marca `_provNuv` (`{n,k}`). Quem tem poucos proventos fica como antes. Salva primeiro os proventos e depois o principal; ao abrir e no listener em tempo real, lê de volta; se a leitura falhar, o cliente fica pendente e nada é gravado por cima. As regras do Firestore já cobrem `workspaces/{docId}`, então não precisa publicar regra nova.

## Yield do relatório: Brasil, Exterior (EUA) e consolidado, cada um com a base usada

Na seção "Proventos & Renda Passiva", os cartões de Dividend Yield e Dividend on Cost viraram um bloco "Rendimento da carteira" com três cartões (Brasil e Exterior lado a lado, consolidado embaixo; em tela estreita viram uma coluna), todos com DY, DoC, o recebido em 12 meses e a base de cada conta embaixo:

- **Brasil:** proventos do Brasil ÷ patrimônio em renda variável no Brasil (sem renda fixa). DoC sobre o custo desses ativos.
- **Exterior (EUA):** proventos do exterior ÷ patrimônio em dólar investido no exterior (tudo o que está lá: ações, REITs, ETFs, inclusive ETFs de renda fixa em dólar e caixa em dólar). Mostra o patrimônio em US$ e em R$. DoC sobre o custo desses ativos.
- **Consolidado:** continua só renda variável (Brasil + exterior), sem caixa nem renda fixa.

Por isso os ETFs de renda fixa em dólar (TIP, TFLO, GOVT…) voltam a contar no recebido do exterior (a base em dólar também os inclui). Juros de renda fixa do Brasil (CDB, Tesouro…) continuam fora de tudo.

## Testes

`proventos.test.js`: extrato da Vest de outro mês não vale; bases de cada yield (Brasil só renda variável sem Tesouro, Exterior com tudo em dólar, consolidado só renda variável) e custo; ETF de renda fixa em dólar fica e CDB sai; separação dos proventos grandes com uma "nuvem" de mentira que recusa documento acima de 1 MiB (o salvamento antigo é recusado, o novo grava, volta inteiro ao reabrir, não regrava por cima quando a leitura falha). Todos os dados de teste são inventados. Mais os demais `*.test.js` da raiz e `functions/push.test.js`.

## Depois de publicar

Recarregar o Hub (fechar e abrir o app, ou Ctrl+Shift+R). Reimportar o cliente afetado pela ficha (Carteira → 📥 Gorila, selecionando a planilha e o arquivo de proventos juntos). Conferir que o indicador do topo fica "SYNC" (verde) e não "● OFFLINE". Nada vai para cliente sem o Igor mandar.
