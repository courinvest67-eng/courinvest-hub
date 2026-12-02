# Courinvest Hub v575

Versão do service worker: `575` (cache `courinvest-v575`). Construída em cima da v574 (`c91a823`). `CV_VERSAO` 575, `*-core.js?v=575`, `FamiliaCore.VERSAO` 575.

## Aba Instituições da Carteira voltou a abrir

Relato do Igor: a opção Instituições, dentro da Carteira do cliente no Hub, estava fora do ar.

**Causa:** ao tocar em Instituições, a ficha chamava a função `normI` (que padroniza o nome da corretora: “XP Investimentos” vira Rico, Passfolio vira Vest, etc.). Essa função só existia no Dashboard e no gerador do relatório. Na ficha do cliente ela não estava definida, o React disparava `ReferenceError: normI is not defined` e o Hub caía na tela “Erro no Courinvest Hub”.

O problema veio de um ajuste antigo (unir Passfolio à Vest nessa aba) que usou a função do Dashboard sem colocá-la no escopo da ficha. Não é regressão da v574 — a aba já quebrava antes; a v574 só não mexeu nisso.

**O que mudou**
- `normI` passou a ser uma função global, disponível na ficha, no Dashboard e no relatório.
- A normalização da ficha (`normInst`) usa a mesma regra, inclusive para Passfolio/Sproutfi → Vest.
- Nada muda no cálculo de patrimônio nem na importação. Só a aba volta a abrir.

**Testes:** `instituicoes.test.js` (dados inventados) — aliases da normalização e confirmação de que `normI` é global, antes da ficha. Mais os demais `*.test.js` da raiz e `functions/push.test.js`.

## Depois de publicar

Recarregar o Hub uma vez (ou fechar e abrir o app). Abrir um cliente com carteira importada, ir em Carteira e tocar em Instituições: a lista por corretora deve aparecer, sem a tela de erro.
