# Courinvest Hub v567, correção das quebras de página do PDF

Publicada junto com a v567 (famílias), no mesmo `SW_VERSION` `567`.

## O problema (relato do Igor, com print)

No PDF que vai no e-mail do relatório mensal, a tabela **Composição Detalhada** cortava linhas na troca de página. Exemplo: o BDIF11 saía com o nome no pé de uma página e a descrição no topo da página seguinte, com o cabeçalho da tabela (Ativo / Início Mês / Fim Mês / Rent. Mês / Ganho Mês) desenhado por cima.

## Causa

O PDF é montado com html2canvas e jsPDF: cada página do relatório vira uma imagem, e as páginas mais altas que uma A4 são fatiadas. O fatiamento já tentava cortar na borda das linhas e repetir o cabeçalho. O problema é que as bordas eram medidas na tela, enquanto o html2canvas desenha uma **cópia** da página num iframe próprio. Na cópia, as fontes do relatório saem com métricas um pouco diferentes: cada linha da tabela fica cerca de 1,5 px mais baixa na imagem do que na medição. Numa carteira com 100 ou mais ativos, essa diferença somava centenas de pixels, e o corte "na borda da linha" acabava caindo no meio de uma linha.

## Correção (`_gerarPdfLinkCourinvestInner`)

- As posições das linhas, dos blocos e dos cards agora são medidas na **própria cópia que o html2canvas desenha** (no `onclone`). Antes da captura, cada elemento recebe um índice `data-pdfk`. Assim, o corte cai sempre na borda real de uma linha, de um card ou de um parágrafo, e o cabeçalho repetido nunca fica por cima de nada.
- Um título de grupo da tabela ("● Renda Fixa", "↳ LCI · 5 ativos") não fica mais sozinho no pé da página: ele passa para a página seguinte junto com os seus ativos.
- Uma página só um pouco mais alta que uma A4 (até 10%) é reduzida levemente para caber numa folha só. Antes, o rodapé "Courinvest Consultoria em Investimentos" e o aviso viravam uma folha extra quase em branco.
- Vale para todos os PDFs que usam esse motor: relatório mensal do e-mail, Baixar PDF, Relatório de IR, proposta e apresentação.

## Testes (dados fictícios, nada de cliente)

Relatório mensal completo gerado com o motor real, em três carteiras: 131, 45 e 6 ativos. Cada uma foi gerada em três telas: notebook a 100%, Windows a 125% e celular. Cada página foi convertida em PNG e todas as trocas de página foram conferidas: nenhuma linha cortada, cabeçalho limpo, nenhuma folha em branco. Também foi testada uma página sintética com 30 cards e 40 parágrafos. A taxa da Courinvest não aparece nesses PDFs.
