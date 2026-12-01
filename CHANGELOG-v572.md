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

**Testes:** `proventos.test.js` (dados inventados): cabeçalho, 8 casas, ticker `O`/`BRK.B`, futuro, amortização de renda fixa x FII, formato tabular, médias Brasil/exterior, arquivo JSON, mescla idempotente com manuais, ids estáveis, relatório no mês de referência, pt-BR e sem termos internos.

## Proventos automáticos junto da importação do Gorila

Pedido do Igor: ao importar o Gorila, atualizar patrimônio **e** proventos/renda passiva, para o relatório já sair preenchido.

- **Arquivo novo do robô:** para cada portfólio, junto do `relatorio_<Nome>_<datas>.xlsx` vem `proventos_<Nome>_<datas>.json` (formato `courinvest-proventos-v1`: histórico completo de eventos, com data com, pagamento, valor em R$, valor unitário e moeda, quantidade, custodiante).
- **Importação em lote** (arquivos ou pasta): aceita os `.json`/`.txt` de proventos junto dos XLSX. Depois das posições, cada arquivo é aplicado ao cliente do portfólio (mesma busca por nome do XLSX). Mensagem final mostra por cliente quantos proventos entraram, manuais mantidos e repetidos removidos.
- **"📥 Gorila" da ficha:** seleção múltipla (XLSX + `.json`/`.txt` de proventos). Sem o XLSX, atualiza só os proventos.
- **Idempotente** (`cvMesclarProventosGorila`, ação `PROV_GORILA` aplicada sobre o estado mais novo): cada provento do arquivo vira um lançamento com `origem:"gorila"` e id estável (`prv_g_…`). Reimportar substitui **todos** os de origem Gorila pelo histórico novo (reimportar o mesmo arquivo não muda nada). Lançamentos manuais ficam, exceto o que for o mesmo provento do arquivo (mesmo ativo, pagamento até 3 dias de diferença, valor até 3% ou R$ 0,05), para não somar duas vezes. `c._proventosGorila` guarda data, quantidade e arquivo da última atualização (uso interno).
- Ficam de fora: pagamento futuro (entra quando for pago) e amortização/vencimento de renda fixa; amortização de FII entra como Rest. Capital.

## Relatório: Proventos & Renda Passiva

- Janela dos 12 meses e gráfico terminam no **mês do relatório** (antes: data em que o relatório era gerado; gerado em 1º/12 o relatório de novembro mostrava dezembro vazio e perdia dezembro do ano anterior).
- Card novo **Recebido em <mês>/<ano>** (total e número de pagamentos no mês do relatório).
- Valores em pt-BR com centavos: totais, médias Brasil (R$/mês) e exterior (US$/mês e R$/mês), câmbio médio com vírgula (antes `US$ 595.05`, `R$ 5.23`, médias arredondadas sem centavos).
- Texto ao cliente: "pagamentos recebidos" no lugar de "lançamentos"; nenhum termo interno.
- Ficha: US$ dos cards em pt-BR.

## Depois de publicar

Recarregar o Hub uma vez. Daqui em diante, importar o XLSX **junto** do `proventos_….json` (lote ou "📥 Gorila" da ficha). O robô já baixa os dois.
