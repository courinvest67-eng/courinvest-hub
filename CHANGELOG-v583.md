# Courinvest Hub v583

Painel do Cliente: ajustes finos, rentabilidade vs benchmark da carteira (adaptado ao formato da carteira), proventos + Dividend Yield, vencimentos, relatórios em PDF, evolução e navegação no celular.

Base: v582 (`c0b590e4827ff5da3637ee349a5a310d382110e4`).

## Para o cliente

- **Ocultar valores** esconde todos os valores em reais e os percentuais que são fatia de um total (alocação, progresso da meta, participação na caixinha). A **rentabilidade da carteira** permanece visível: o “% no mês” e a comparação com CDI, IPCA e Ibovespa (esses números não deixam reconstruir reais). O Dividend Yield também permanece; as bases em reais somem quando os valores estão ocultos.
- O botão de tema claro/escuro do Hub **não aparece** no Painel do Cliente.
- O jargão **D-1** foi trocado por linguagem do cliente (“dia útil anterior”, “Estimado”).
- Os vários relógios viraram um só: **Atualizado em dd/mm/aaaa** (e a hora, quando a cotação ao vivo está disponível).
- Quem abre o endereço antigo `client-portal.html` é levado ao painel em `index.html`, com a query e o hash preservados (o login por link continua funcionando).

## Novos blocos

- **Rentabilidade da carteira** vs CDI, IPCA e Ibovespa, nos períodos **neste mês**, **no ano** e **em 12 meses**. São os mesmos números que o relatório mensal já usa. Se um índice não estiver disponível naquele período, a célula fica em branco — nada é inventado.
- **Proventos dos últimos 12 meses** e **Dividend Yield** do Brasil (÷ patrimônio em renda variável no Brasil), dos EUA (÷ patrimônio em dólar no exterior) e consolidado. Sem custo de aquisição, sem Dividend on Cost, sem preço médio.
- **Próximos vencimentos** de renda fixa, em linguagem simples (ativo, instituição, data e valor atual), nos próximos 12 meses.
- **Relatórios mensais em PDF** para baixar de novo, só os que a Courinvest já enviou e que têm link `https://`. No envio por e-mail, o link do PDF gerado passa a ser gravado. Se ainda não houver relatório com link, o painel mostra um estado vazio claro. Quando chega um relatório novo, aparece um aviso no painel.
- **Evolução do patrimônio** com pontos reais (sem linha de custo) e, no celular, um **menu fixo no rodapé** para pular as seções.

## Benchmark da carteira (adaptado ao formato da carteira)

Pedido do Igor (06/12/2026): o benchmark acompanha o que o cliente tem.

- **Índice por classe:** renda fixa, caixa e previdência → **CDI**; ações no Brasil (e ETFs de Ibovespa) → **Ibovespa**; fundos imobiliários e Fiagro → **IFIX**; exterior (ações, ETFs, REITs, BDRs) → **S&P 500**, ou **Nasdaq-100** para fundos e empresas de tecnologia (QQQ, QQQM, ONEQ, NASD11, Apple, Microsoft, NVIDIA, Amazon, Alphabet, Meta, Tesla… e os BDRs deles). Mapa pequeno e documentado em `benchmarks-core.js`; o padrão do exterior é o S&P 500 (VOO, IVV, VT, IVVB11…). Cripto, ouro, bonds no exterior e fundos cambiais ficam fora do cálculo (pesos reescalados entre as demais classes).
- **Exterior em reais:** S&P 500 e Nasdaq-100 entram convertidos pela variação do dólar (PTAX), porque a rentabilidade do cliente é medida em reais.
- **Benchmark da sua carteira:** média dos índices ponderada pela alocação atual de cada classe, no mês, no ano e em 12 meses, com a **diferença** para a carteira (p.p.).
- **Índice principal:** o do grupo com a maior fatia (renda fixa × renda variável no Brasil × exterior); dentro da renda variável no Brasil, Ibovespa ou IFIX conforme o que pesa mais; no exterior, Nasdaq-100 ou S&P 500. Uma frase explica a escolha ao cliente (ex.: “Sua carteira é majoritariamente de renda fixa, por isso o CDI é a principal referência.”).
- **Tabela do painel:** Sua carteira, Benchmark da sua carteira, Diferença, depois só os índices das classes que o cliente tem (o principal com selo) e o IPCA como referência de inflação. Índice sem dado no período → célula em branco. “Ocultar valores” esconde a composição em % (fatia da carteira); a rentabilidade continua visível. No celular a tabela cabe em 390 px.
- **Mesma lógica no Hub:** card “vs Benchmarks” da ficha ganha a barra “Benchmark” e o índice principal; o relatório em PDF (“Rentabilidade vs Benchmarks”) mostra o índice principal, a composição, o benchmark, os índices das classes do cliente (IFIX da série substitui o valor da config quando existe) e uma nota “superou / ficou abaixo do benchmark da carteira”. O Resumo Executivo continua comparando com o IPCA (pedido anterior). Clientes fora do real (ex.: EUR) não recebem o benchmark brasileiro.
- **Prioridade dos números:** CDI e Ibovespa do relatório da carteira (mesmos de antes) têm prioridade; as séries só completam o que falta.

### Dados

- `benchmarks.json` (só dados públicos de mercado, ~105 KB): fechamento diário de **Ibovespa e IFIX (B3, sistemaswebb3-listados)**, **S&P 500 (^GSPC) e Nasdaq-100 (^NDX) (Yahoo Finance)**, **CDI (Banco Central, SGS 12, índice acumulado)** e **dólar PTAX venda (Banco Central, SGS 1)**. Semente no `main` gerada em 06/12/2026 (dados até 04/12/2026).
- `scripts/atualizar-benchmarks.js` gera o arquivo (Node 20, sem dependências). O workflow `.github/workflows/benchmarks.yml` roda em dias úteis às 9h e 19h30 (Brasília) e grava o arquivo no ramo **`dados-benchmarks`** (força um commit único nesse ramo; o `main` não é tocado).
- No Hub: lê `raw.githubusercontent.com/.../dados-benchmarks/benchmarks.json` (CORS liberado) e o `benchmarks.json` do site, usa o mais recente, completa CDI e dólar ao vivo pelo Banco Central (CORS liberado) e guarda em cache local. A publicação do painel espera as séries por até 8 s. Sem séries, o painel sai sem o benchmark (nada inventado).
- O painel do cliente não baixa séries: recebe os números prontos no documento do portal (`benchmark` com composição/índices/principal e os campos `ifix`, `sp500`, `nasdaq`, `bench`, `difBench` em `rentabilidade.periodos`). O documento é filtrado para ids e rótulos fixos — sem regras, taxas ou palavras internas.

## Higiene (regras que não mudam)

- O painel só recebe o documento calculado por `_publicarPortais` / `cvProjetarPortal`. Nada de taxa da Courinvest, palavras internas (Gorila, importado, extrato, difere, regra), saldo parado, custos ou fee.
- Caixinhas clicáveis da v582 permanecem; o detalhe continua sendo a lista já calculada, nunca as regras.

## Técnica

- Versão 583 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts, `FamiliaCore.VERSAO` e testes.
- `portal-core.js`: `rentabilidadeParaPortal`, `proventosParaPortal`, `vencimentosParaPortal`, `evolucaoParaPortal`, `relatoriosParaPortal`.
- `registrarPublicado(cl, pdfUrl)` grava `pdfUrl` nas particularidades, atualiza o estado local e republica o portal.
- `benchmarks-core.js` (novo, carregado com `?v=583`): mapa de índices, pesos, índice principal, períodos, retorno em reais e benchmark ponderado.
- Testes novos em `painel-v583.test.js` e `benchmark-v583.test.js`.
