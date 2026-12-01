# Courinvest Hub v572

Versão do service worker: `572` (cache `courinvest-v572`). Construída em cima da v571 (`ea17c18`).

## Histórico completo de proventos vindo do Gorila

Pedido do Igor: puxar do Gorila todo o histórico de renda passiva recebida e alimentar a aba Proventos (média mensal Brasil e exterior, gráficos e relatório).

**De onde vem:** tela **Eventos › Histórico de eventos** do Gorila (todo o período desde o início do portfólio, evento a evento: data com, tipo, ativo, valor recebido em R$, valor unitário em R$ ou US$, quantidade, data de pagamento, custodiante). O robô do Gorila na box percorre todas as páginas e gera um arquivo `.txt` no mesmo formato da tela (8 linhas por evento). Nenhum dado de cliente no repositório.

**Ficha › 💎 Proventos › 📋 Importar em massa:**
- Botão **📂 Carregar arquivo (.txt)** (`#prov-bulk-file`): lê o arquivo do robô direto na caixa de texto (colar da tela do Gorila continua funcionando).
- Parser movido para `cvParseProventosGorila(texto, hojeISO)` (testável) com as correções:
  - valores com até 8 casas (`US$ 0,26750000`), antes só 2 casas: o valor em US$ e o câmbio de cada provento do exterior saem exatos;
  - ticker de 1 letra (`O`, Realty Income) e com ponto/hífen (`BRK.B`), antes eram recusados;
  - pagamento com data futura fica de fora (ainda não foi recebido);
  - amortização/vencimento de renda fixa (LTN, NTN-B Principal…) fica de fora: é devolução do capital, não renda. Amortização de FII continua entrando como Rest. Capital.
- Duplicados (mesmo ativo, data de pagamento e valor) continuam sendo pulados, então reimportar o arquivo atualizado só acrescenta os novos.

**Ficha › 💎 Proventos (KPIs):** dois cards novos, **MÉDIA MENSAL · BRASIL** e **MÉDIA MENSAL · EXTERIOR** (R$ e US$/mês), mesma regra do relatório: total dos últimos 12 meses da região ÷ meses com provento da região. Exterior = provento com valor unitário em US$ (ou lançado em US$). `kpisProventos` ganhou `totalBR12m`, `totalEXT12m`, `mediaBR`, `mediaEXT`, `mediaEXTUSD`, `mesesBR`, `mesesEXT`.

**Versões:** `*-core.js?v=572`, `FamiliaCore.VERSAO = "572"` (sem outra mudança no familia-core).

**Testes:** `proventos.test.js` (dados inventados): cabeçalho, 8 casas, ticker `O`/`BRK.B`, futuro, amortização de renda fixa x FII, formato tabular, médias Brasil/exterior.

## Depois de publicar

Recarregar o Hub uma vez. Para cada cliente: rodar o robô de proventos na box, abrir a ficha › 💎 Proventos › 📋 Importar em massa › 📂 Carregar arquivo › conferir a prévia › Importar.
