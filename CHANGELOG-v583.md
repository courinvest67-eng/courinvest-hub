# Courinvest Hub v583

Painel do Cliente: ajustes finos, rentabilidade vs benchmarks, proventos + Dividend Yield, vencimentos, relatórios em PDF, evolução e navegação no celular.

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

## Higiene (regras que não mudam)

- O painel só recebe o documento calculado por `_publicarPortais` / `cvProjetarPortal`. Nada de taxa da Courinvest, palavras internas (Gorila, importado, extrato, difere, regra), saldo parado, custos ou fee.
- Caixinhas clicáveis da v582 permanecem; o detalhe continua sendo a lista já calculada, nunca as regras.

## Técnica

- Versão 583 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts, `FamiliaCore.VERSAO` e testes.
- `portal-core.js`: `rentabilidadeParaPortal`, `proventosParaPortal`, `vencimentosParaPortal`, `evolucaoParaPortal`, `relatoriosParaPortal`.
- `registrarPublicado(cl, pdfUrl)` grava `pdfUrl` nas particularidades, atualiza o estado local e republica o portal.
- Testes novos em `painel-v583.test.js`.
