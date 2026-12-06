# Courinvest Hub v585

Versão do service worker: `585` (cache `courinvest-v585`). Construída em cima da v584 (`3516a8cc971c45f93c50dab9d27615d354718872`).

## Painel do Cliente — Evolução do patrimônio

- O card “Evolução do patrimônio” agora usa o **histórico completo da carteira** (desde o início), trazido do Gorila pelo robô, no lugar dos poucos pontos mensais.
- **Seletor de período**, como no Gorila: **30 dias**, **Mês atual**, **No ano**, **12 meses** e **Desde o início**. O padrão é 12 meses; quando a carteira é mais nova que o período, o botão fica desligado.
- Em cada período aparecem a **Rentabilidade no período** (rentabilidade acumulada, sem o efeito de aportes e resgates) e a **Variação do patrimônio** em R$ e % (“inclui aportes e resgates”). O R$ some com **Ocultar valores**.
- O gráfico ganhou:
  - eixo Y com valores redondos que **não começa no zero**;
  - eixo X proporcional ao tempo, com rótulos de mês ou dia;
  - área sombreada;
  - **toque ou mouse para ver a data e o valor de cada dia**.
- Com menos de 3 pontos aparece uma mensagem amigável no lugar do gráfico. Painéis publicados antes da v585 continuam funcionando com os pontos antigos.
- **Família:** o gráfico soma o histórico de todos os integrantes. Se algum integrante ainda não tem histórico, o gráfico não aparece, para nunca mostrar só a parte de um.
- O documento do painel recebe só `evolucaoSerie = {d:[datas], v:[valores], r:[rentabilidade acumulada]}`, com nada interno e sem nome de portfólio:
  - pontos diários nos últimos ~13 meses (400 dias);
  - antes disso, um ponto por mês, no máximo 120 meses;
  - cerca de 9 a 12 KB por cliente.

## Painel do Cliente — topo

- “Último pregão (…)” e “Mercados fechados · fechamento de …” agora mostram **sempre o último pregão real**. Antes podia aparecer “sáb, 05/12”.
  - Foi criado um calendário de pregões da B3 e da NYSE/Nasdaq: fins de semana; feriados da B3 (Carnaval, Sexta-feira Santa, Corpus Christi, Consciência Negra desde 2024, 24/12 e 31/12 etc.); feriados dos EUA com a regra de feriado observado.
  - A data de cada cotação é levada para um pregão real.
  - Horário com fuso (UTC) agora vira a data de São Paulo.
  - Há também uma trava final no texto.
- A linha da renda fixa ficou curta e coerente: “Renda fixa, fundos e caixa: posição de DD/MM. Rendem cerca de +R$ X por dia útil (estimativa pelo CDI).”
  - A data da posição também cai num dia útil.
  - O status “Dia útil anterior” virou “Última posição”.

## Celular

- O menu de baixo do painel **rola na horizontal**: os nomes aparecem inteiros (nada de “Inic”/“Rela”), e as bordas que ainda têm itens ficam esmaecidas. A seção visível fica marcada no menu.
- O **botão de tema (lua) some** com o Painel do Cliente ou a pré-visualização “Ver como o cliente” na tela, então nunca fica por cima do menu. O painel do cliente continua sem botão de tema.

## Hub — importação

- **Importação em lote** e “📥 Gorila” da ficha reconhecem `evolucao_*.json`; a v584 tratava esses arquivos como proventos.
  - O cliente é encontrado pelo nome, como no XLSX.
  - Reimportar não duplica: na mesma data, o arquivo novo vence.
- O histórico fica num **documento separado do Firestore** (`evol_<id>`, mesmo mecanismo dos proventos), fora do limite de 1 MiB do `workspaces/main`, e não vai para o localStorage.

## Robô do Gorila (fora do repositório)

- Agora grava `evolucao_<mesmo nome do XLSX>.json` (formato `courinvest-evolucao-v1`), só leitura: escolhe “Desde o início” no Dashboard e guarda o que a própria página carrega.
- Liga sozinho quando o site publicado for v585 ou mais nova. `--sem-evolucao` desliga.
- `evolucao.py` faz a carga inicial de todos os clientes.

## Técnica

- Novo `evolucao-core.js` (`EvolCore`): leitura do arquivo, compactação, mescla idempotente, soma de portfólios e família, recortes de período, variação, escala do eixo e rótulos.
- `cotacoes-core.js` ganhou `ehPregao`, `feriados`, `pascoa`, `ultimoPregaoDe`, `dataDoPregao` e `dataLocalDe`. `mercadoAberto` considera feriados.
- Versão 585 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts, `FamiliaCore.VERSAO`, `BenchCore.VERSAO` e testes que conferem a versão.
- A demonstração do painel (`?preview=painel`) ganhou uma série inventada.
- Testes novos: `evolucao-core.test.js`, `cotacoes-pregao-v585.test.js` e `painel-v585.test.js`. `painel-v583.test.js` foi atualizado: “dia útil anterior” virou “Última posição”.
