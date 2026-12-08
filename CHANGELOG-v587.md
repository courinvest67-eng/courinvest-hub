# Courinvest Hub v587

Versão do service worker: `587` (cache `courinvest-v587`). Construída em cima da v585 (`1c8d68c40bb0ac19a8d6e91fbff2cd882c058c0f`). Não inclui a v586.

## Lista de clientes

- Casal em **cadastro único** (titular com `c.conjuge` e a carteira da cônjuge dentro da ficha) que tem **Grupo Familiar** passa a aparecer como linha de família, igual às famílias de cadastros separados.
- A linha usa o **nome do Grupo Familiar** e a **soma do casal**.
- Ao abrir, aparecem os **dois integrantes**.
- Clicar no cônjuge (ou Enter) abre a **ficha do titular**. O cônjuge não é um cadastro e **não tem botão de excluir**.
- Não mudam: casal sem Grupo Familiar, cônjuge sem carteira, cliente sem Gestão de Patrimônio e famílias de cadastros separados.
- Só visual: nada é gravado no cadastro.

## Técnica

- Versão 587 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts e do `benchmarks.json`, `FamiliaCore.VERSAO`, `BenchCore.VERSAO`, `EvolCore.VERSAO` e testes que conferem a versão.
- Teste novo: `casal-familia.test.js` (dados inventados).
