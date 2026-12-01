# Courinvest Hub v568

Versão do service worker: `568` (cache `courinvest-v568`). Construída em cima da v567 (`2c64f8e`).

## Relatório da família: patrimônio somava errado

**O que o Igor viu:** no relatório de uma família de 2 integrantes (carteiras do Gorila com 23 e 18 ativos), o quadro "Patrimônio por Integrante" estava certo, mas o card **PATRIMÔNIO** do Resumo Executivo vinha bem menor que a soma, e o texto dizia "composição de 30 ativos".

**Causa:** o relatório monta a carteira juntando os ativos de todos os integrantes numa lista só. Essa lista passava por um trecho da ficha (`ativosBase`) que indexava os ativos **pelo ticker** e, quando o mesmo ticker aparecia de novo, **substituía** a linha em vez de somar. Os dois tinham 11 ativos em comum (Tesouro, saldo em conta, FIIs, fundos…), então esses 11 entravam com o valor de um só, e o patrimônio do resumo perdia o valor de um dos lados nesses ativos. O quadro por integrante usa o patrimônio de cada cadastro, por isso estava certo. Valia para todos os caminhos de geração (aba Relatório do integrante, Relatório Anual, "PDF GP" da lista de envio, envio por e-mail e "Substituir PDF"), porque todos montam o relatório na mesma ficha.

**Correção:**

- O mesmo ativo em mais de uma carteira vira **uma linha com tudo somado** (posição, quantidade, custo, ganho e resultado do mês; preço médio ponderado pela quantidade; rentabilidade do ativo ponderada pela posição). A linha mostra os dois titulares. Patrimônio, ganho, rentabilidade, número de ativos e classes, gráficos, Composição Detalhada (TOTAL CARTEIRA), Rentabilidade por Instituição e Alocação batem com a soma das carteiras.
- Caso raro de um lado com posição em R$ e o outro só com quantidade × preço (moeda): ficam em linhas separadas, e o total continua certo.
- O "N ativos" do texto passa a contar **ativos diferentes**: o que os dois têm em comum conta uma vez, com o valor somado (na família do exemplo: 30 ativos diferentes, com o patrimônio somado inteiro).

## Um padrão só para família e casal

Pedido do Igor: todo relatório de família **e de casal** no mesmo formato, com tudo amarrado ao patrimônio somado.

- **Casal num cadastro só** (titular + cônjuge com carteira, como sai da importação do Relatório Mensal consolidado) agora gera o **mesmo relatório da família**: capa com os dois nomes, quadro "Patrimônio por Integrante" (titular e cônjuge, com % do casal, rentabilidade do mês e "dados até"), um bloco de KPIs com o total do casal, saudação com o nome do casal. Antes, dependendo do cadastro, o relatório do casal saía com três blocos de KPI (titular / cônjuge / consolidado) ou, se o cadastro não estivesse marcado como "casal", com o patrimônio somado mas rentabilidade, ganho e saudação só do titular.
- **Cada carteira conta separado na rentabilidade:** titular e cônjuge entram cada um com o seu patrimônio e a sua rentabilidade (antes, numa família, o cônjuge de um integrante pesava com o patrimônio dele mas sem a rentabilidade dele, e não aparecia no quadro).
- **Ganho do mês** = soma dos resultados em R$ das carteiras; carteira sem resultado em R$ entra com patrimônio × rentabilidade do mês.
- **Séries históricas** (histórico de patrimônio, "Performance Histórica" 12M): só entram somadas quando todas as carteiras têm a série; se só uma tem, ficam de fora e o gráfico é reconstruído pelo total somado. Nunca aparece a série de um como se fosse de todos.
- Lista "Revisar e Enviar": o casal num cadastro só entra como um item (já era), agora com o relatório do casal.
- Painel do Cliente: sem mudança.

## Pré-visualização

`index.html?preview=553&famdemo=2&aba=clients` — dados inventados: Família Bianca&Tiago (2 integrantes, 23 + 18 ativos do Gorila com 8 em comum, grupo criado no integrante menor, sem principal marcado), casal num cadastro só "Caio e Luana Prado" e a Família Moreira (casal + empresa). Nada é gravado.

## Testes

`node familia-core.test.js` ganhou os testes de regressão: família com ativos em comum (o trecho real `ativosBase` do index.html, executado com o cliente virtual, tem de dar a soma exata das duas carteiras), casal num cadastro só (patrimônio, quadro por titular, rentabilidade ponderada, ganho somado), família com cônjuge e histórico somado. Mais os testes anteriores (`bdr`, `cotacoes-core`, `portal-core`, `rebal-aporte`, `vencimentos-core`, `functions/push`).
