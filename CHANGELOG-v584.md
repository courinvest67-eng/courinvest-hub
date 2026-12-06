# Courinvest Hub v584

Versão do service worker: `584` (cache `courinvest-v584`). Construída em cima da v583 (`e42e1be3a114211033b9305dd99aae7774493285`).

## Relatório Anual de IR

- Saiu o quadro **“Regras fiscais v553 — corrigidas e a conferir”** (o botão “recolher”, o texto sobre a Lei 14.754/2023 e a lista laranja de itens a conferir). Pedido do Igor: essa parte não precisa aparecer no painel.
- A apuração do relatório, o dossiê do ano, o envio e o restante da tela permanecem iguais.

## Técnica

- Versão 584 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts, `FamiliaCore.VERSAO`, `BenchCore.VERSAO` e testes que conferem a versão.
- Removidos o array `IR_CONFERIR_ITENS` e o estado `conferirAberto`, usados só por esse quadro.
- Teste novo: `ir-v584.test.js`.
