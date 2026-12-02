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



## Patrimônio EFG só entra com posições atuais, e toda importação confere o nome do cliente

**Como um valor da EFG acabou no total de um cliente que não tem conta lá.** O extrato da EFG não traz o nome do titular — só o número da carteira e o CRO/gestor. Na primeira importação o Hub pedia para escolher o cliente numa lista de todos, e ainda tentava adivinhar pelo nome do CRO (que não é o do cliente). Se a escolha fosse a errada, as posições, o campo `_patrimonioEFG` e o número da carteira ficavam gravados nesse cliente. Na importação seguinte da planilha de posições, as posições EFG eram mantidas (de propósito, porque vêm de outro extrato) e o total somava o valor guardado no campo, mesmo que as posições não valessem mais aquilo, ou fossem de outro cliente.

**O que mudou no total.** O valor da EFG no patrimônio é a soma das posições com origem EFG que estão *agora* na carteira, não o número guardado no campo. Sem posição EFG, o campo é zerado e o total não soma esse valor. Vale na ficha, na importação em massa (que também passou a preservar as posições EFG de quem realmente as tem) e no número mostrado no cabeçalho. Quem tem as posições de verdade não é afetado.

**O que mudou na importação.** Planilha, arquivo de proventos, relatório da ficha e relatório consolidado lêem o nome no arquivo (conteúdo ou nome do arquivo), comparam com o da ficha (sem acento, maiúscula, nome parcial e nome de família) e, se não bater, param com um aviso claro. Só seguem com confirmação explícita ("Importar mesmo assim para «Fulano»?"). No extrato da EFG, que não tem o nome do titular, o Hub não adivinha mais pelo CRO; só pré-seleciona se aquela carteira já estiver memorizada em um único cliente; a confirmação pede o nome do titular escolhido e avisa se a carteira já está em outro.

**Testes:** `import-nome.test.js` (nomes inventados: acento, família, bloqueio, arquivo sem nome, CRO não sugere, colisão de carteira, campo velho sem posição, posição fantasma, titular com posições de verdade inalterado). Mais os demais testes da raiz e `functions/push.test.js`.

## Testes

`proventos.test.js`: extrato da Vest de outro mês não vale; bases de cada yield (Brasil só renda variável sem Tesouro, Exterior com tudo em dólar, consolidado só renda variável) e custo; ETF de renda fixa em dólar fica e CDB sai; separação dos proventos grandes com uma "nuvem" de mentira que recusa documento acima de 1 MiB (o salvamento antigo é recusado, o novo grava, volta inteiro ao reabrir, não regrava por cima quando a leitura falha). Todos os dados de teste são inventados. Mais os demais `*.test.js` da raiz e `functions/push.test.js`.

## Depois de publicar

Recarregar o Hub (fechar e abrir o app, ou Ctrl+Shift+R).

No cliente que ficou com valor da EFG sem ter conta lá: abra a ficha → Carteira e, no filtro de instituição, veja se aparece "EFG Bank (Luxembourg)". Se aparecer, apague cada posição dessa instituição pelo ✕ na linha. O cabeçalho deve cair no patrimônio da planilha (sem o valor a mais da EFG). Depois reimporte a planilha e o arquivo de proventos juntos (Carteira → 📥 Gorila). Se o nome do arquivo não bater com o da ficha, o Hub pede confirmação. Confira que o indicador do topo fica "SYNC" (verde) e não "● OFFLINE". No cliente que realmente tem a conta no exterior, confira que as posições e o total continuam iguais.

Nada vai para cliente sem o Igor mandar.
