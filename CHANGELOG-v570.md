# Courinvest Hub v570

Versão do service worker: `570` (cache `courinvest-v570`). Construída em cima da v569 (`5dd806d`).

## Rentabilidade e ganho do mês por ativo errados na Composição Detalhada

**O que o Igor viu (v569 no ar):** no relatório de uma família, as colunas **RENT. MÊS** e **GANHO MÊS** de cada ativo não batiam com o extrato do Gorila (um título Tesouro Selic aparecia com dezenas de por cento no mês, um fundo com "início do mês" igual ao custo de compra).

**Causa, em palavras simples:** o relatório não tinha a rentabilidade do mês de cada ativo e, sem ela, usava o **ganho desde a compra** (posição atual − quantidade × preço médio) como se fosse o ganho do mês. Isso acontecia por dois motivos:

1. O botão **"📥 Gorila" da ficha** (que na v569 passou a substituir a carteira inteira) lia a posição de cada ativo, mas **não guardava as colunas de rentabilidade e resultado por ativo** do extrato (% e R$ do Período, Ano, 12m, 24m, Início). Ao substituir a lista, os dados antigos também saíam.
2. No relatório da família, ativos iguais em dois integrantes eram somados como se a rentabilidade fosse um número; como no extrato ela é uma tabela por período, a linha somada **perdia** o dado.

## Correção

- **Import da ficha** passa a guardar, por ativo, a rentabilidade (%) e o resultado (R$) de cada período do extrato, os eventos (dividendos, JSCP, rendimentos, amortizações) e a Classe/Sub-Classe do Gorila; ativos liquidados no mês com resultado entram com posição zero (o ganho deles fecha a conta).
- **Família:** ativo em comum → **ganho somado** e **rentabilidade média ponderada** pelo valor de início de cada integrante (`FamiliaCore.mesclarRent`). A soma dos ganhos por ativo dá o ganho do integrante/da família.
- **Sem o dado do mês**, a linha mostra "—" (nunca mais o ganho desde a compra).
- Nota abaixo da tabela: Rent./Ganho do extrato; Início = Fim − Ganho; com aplicação/resgate no mês a rentabilidade (ponderada pelo tempo) não é Ganho ÷ Início.

## Revisão completa do Relatório Mensal (e do PDF)

- **Classes** pela Classe do Gorila (FI-Infra/renda fixa não aparece mais como Renda Variável; fundo Selic não é mais "Tesouro"); fundos RF/incentivados importados pela ficha classificados como Fundo RF.
- **Evolução Patrimonial:** só pontos reais (meses anteriores ao do relatório + o mês do relatório); sem histórico, reconstrói o mês anterior por patrimônio − ganho − captação (sem linha de "Valor Investido" inventada). Antes espalhava a rentabilidade desde o início em linha reta e podia rotular o mês errado.
- **TWR desde o início em R$:** soma do resultado "Início da Carteira" do extrato por ativo; sem esse dado, só o %. Antes era estimado (patrimônio × r ÷ (1+r)).
- **Benchmarks:** IFIX e Poupança eram números fixos no código (0,80% e 0,55% todo mês) — agora só aparecem se informados (`config.ifixMes` / `config.poupMes`). CDI/IBOV/IPCA vêm do extrato; se faltar, a linha não aparece (antes mostrava 0,00% ou valores de referência fixos).
- **Formato pt-BR:** percentuais e "pp" com vírgula em todo o texto (`FamiliaCore.ptBrNumerosHtml`, só no texto, nunca em estilos).
- **Paginação:** Sumário com as páginas reais; família ganhou "Patrimônio por Integrante" no Sumário; Evolução sempre numa página própria; sem página quase vazia antes do Resumo; rodapé sem "/ total" errado.
- **Destaques:** só ativos com dado do mês; carteira pequena não repete o mesmo ativo em Melhores e Piores.
- **Textos:** "Ganho do mês" diz se é resultado do extrato ou variação estimada; Movimentações sem "movimentação neutra" quando não houve nada; "1 classe"/"1 grupo" no singular; análise com uma casa decimal; gráfico de alocação com uma classe só agora desenha o anel.

## Aviso de come-cotas só quando é relevante

O quadro "COME-COTAS — EVENTO DO PERÍODO" (maio e novembro) só aparece quando os **fundos que sofrem come-cotas** somam **15% ou mais do patrimônio** (`FamiliaCore.COME_COTAS_PCT_MIN = 0.15`). Família/casal: conta sobre o **total da família**.

Entram (`FamiliaCore.elegivelComeCotas`): fundos de renda fixa/DI/Selic, crédito privado, multimercado, cambial, FI-Infra **não** incentivado; fundos cuja Sub-Classe do Gorila é "Fundos" e não são de renda variável. Não entram: FI-Infra/debêntures **incentivados** (Lei 12.431), fundos de ações (FIA), FII, Fiagro, FIP, ETF, previdência, Tesouro, CDB/LCI/LCA, debêntures, ações/BDR, caixa, cripto e fundos de exterior. Texto ajustado: o administrador do fundo recolhe o IR pela alíquota mínima no último dia útil do mês.

## Depois de publicar

Reimportar pelo **"📥 Gorila" da ficha** (ou importação em massa) os clientes que foram importados pela ficha antes da v570 — sem isso a Composição Detalhada mostra "—" na rentabilidade/ganho do mês desses ativos. Quem veio da importação em massa já tem o dado; a correção da família vale na hora.

## Pré-visualização

`index.html?preview=553&famdemo=2&aba=clients` — dados inventados (rentabilidade por ativo no formato do extrato). Nada é gravado.
