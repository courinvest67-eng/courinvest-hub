# Courinvest Hub v567

Versão do service worker: `567` (cache `courinvest-v567`). Publicada junto com a v565 (carteira ao vivo) e a v566 (avisos de vencimento).

## Famílias como um cliente só

Pedido: a família (casal + empresa do casal, por exemplo) conta como **um cliente** no Hub.

Como funciona — usa o campo **Grupo Familiar** que já existia na ficha (Planejamento › Família / cartão "Grupo Familiar"):

- **Lista de clientes:** integrantes do mesmo grupo viram **uma linha** "👨‍👩‍👧 Família X · 1 cliente · N integrantes". Clique abre/fecha os integrantes (cada um abre a própria ficha).
  - Patrimônio = soma dos integrantes. **Nada é contado duas vezes:** cada cadastro entra uma vez na soma.
  - Rentabilidade do mês = média dos integrantes ponderada pelo patrimônio.
  - "Dados até" = a data do integrante **mais atrasado** (se um está desatualizado, a família aparece em "Desatualizados").
  - Vencimentos e próximas ações somados; "Sem interação" só se nenhum integrante tiver interação.
  - Contador "N de M clientes" conta a família como 1.
- **Dashboard:** "Clientes c/ Patrimônio" conta a família como 1.
- **Ficha:** o selo "👨‍👩‍👧 Família X →" no cabeçalho abre a aba Família, que agora mostra o "dados até" e a fonte de cada integrante. Renomear o grupo em um integrante renomeia em todos.
- **Relatório Mensal de Investimentos da família (PDF com várias carteiras):** o importador reconhece a família pelos nomes (sem acento e com letras dobradas tratadas como uma: "Marianna" = "Mariana", "Pereirra" = "Pereira") e manda **cada carteira para o integrante dela** (opção 👨‍👩‍👧 no "Quem é quem"). Cada integrante recebe backup do cadastro antes, como no titular. Em família sem cônjuge cadastrado, carteira sem dono reconhecido fica "Não importar" (escolha manual) em vez de virar cônjuge por engano.

O que **não muda**:

- Cada integrante continua com o próprio cadastro: ativos, Gorila (importação individual e em massa), interações, histórico de rentabilidade, contratos, fee, Painel do Cliente.
- Nenhum dado é apagado nem fundido. **Desfazer** = "remover" o integrante do grupo (ou apagar o nome do grupo).
- Nenhuma taxa da Courinvest aparece ao cliente.
- Nada é enviado a clientes.

## Taxa da família (patrimônio somado) — uso interno

Aprovado pelo Igor: a taxa de uma família é calculada **sobre o patrimônio somado**, não integrante por integrante.

- Entram na conta os integrantes **ativos e de Gestão de Patrimônio** do mesmo Grupo Familiar (mínimo 2). Integrante só de Gestão Financeira segue com a taxa própria.
- **Modelo de cobrança = o do principal da família.** Principal = quem tiver marcado "Principal da família" no cartão Grupo Familiar; se ninguém marcou, o de maior patrimônio.
- Tabela (Padrão 2 / GP4): a faixa é escolhida pela **soma** das bases dos integrantes. Ex. fictício: 1,84 mi + 0,76 mi + 2,31 mi = 4,91 mi → faixa 0,10% a.m. → R$ 4.910,00 (separados pagariam R$ 6.787,50).
- Se o principal tem "% fixo" igual a um degrau da tabela (0,8 / 0,083 / 0,15 / 0,1 / 0,175 / 0,125), a família usa a faixa da tabela para a soma. Outro % fixo (negociado) é aplicado sobre a soma como está.
- **Rateio:** a taxa da família é dividida entre os cadastros **na proporção da base de cada um** (centavos exatos; a sobra de arredondamento vai para o maior). Ex.: Roberto 37,5% = R$ 1.840,00; Renata 15,5% = R$ 760,00; RM Participações 47,0% = R$ 2.310,00.
- Cada cadastro passa a mostrar **a sua parte** na Receita (MRR), na conferência de fee, nas cobranças/PIX e nos totais — então o total da carteira não muda de método e nada é contado duas vezes. Na ficha, o card de Receita mostra "parte da Família X: 37,5% de R$ 4.910,00 →".
- Aba Família › "💳 Taxa da família (uso interno — não aparece para o cliente)": base somada, faixa, total, tabela Integrante / Base / Rateio / Cobrar deste cadastro e quanto seria separado.
- Valor manual de PIX (pixValorOverride) no cadastro continua valendo por cima do rateio.
- Desfazer: tirar o integrante do grupo → volta a taxa individual.

## Um relatório mensal por família

- Integrantes de uma família **não geram relatórios individuais**. Na lista "Revisar e Enviar" do mês a família aparece **uma vez** (no lugar do principal; status de aprovado/enviado fica no cadastro do principal).
- O relatório da família é montado na hora, a partir de um "cliente virtual" que **nunca é gravado**: soma dos ativos de todos os integrantes (cada ativo identificado pelo titular), patrimônio somado, rentabilidade do mês ponderada pelo patrimônio, proventos/movimentações/objetivos juntos.
- PDF: capa com o nome da família e os integrantes; nova seção **"Patrimônio por Integrante"** (Integrante, Patrimônio, % da família, Rent. no mês, Dados até) antes do Resumo Executivo; saudação "Olá Família X".
- Na aba Relatório de um integrante aparece aviso: "Este cadastro faz parte da Família X — o relatório mensal é um só, da família". Os botões de gerar relatório mensal/anual geram o da família.
- Envio por e-mail: para o e-mail do **principal** (nada é enviado nesta versão de teste).

## Painel do Cliente da família

- Cada integrante com acesso ao Painel vê o **patrimônio da família** ("Patrimônio da Família X") com barras por integrante (primeiro nome, valor, %). O login/e-mail de cada um não muda.
- Nenhuma taxa da Courinvest vai para o Painel (verificado na projeção).

## PDF do relatório: quebra de página no lugar certo

Linhas da Composição Detalhada não são mais cortadas na troca de página (ex.: nome do ativo no pé de uma página e a descrição na seguinte, com o cabeçalho por cima). O corte agora é medido na própria cópia que vira imagem no PDF; título de grupo ("● Renda Fixa") vai para a página seguinte junto com os ativos; página só um pouco maior que uma A4 é reduzida para não sobrar folha quase em branco. Vale para relatório mensal, Baixar PDF, Relatório de IR, proposta e apresentação. Detalhes em `CHANGELOG-v567-pdf.md`.

## Pré-visualização

`index.html?preview=553&famdemo=1&aba=clients` — família e casal fictícios (dados inventados), nada é gravado.

## Testes

`node familia-core.test.js` (novo) + os testes anteriores (`bdr`, `cotacoes-core`, `portal-core`, `rebal-aporte`, `vencimentos-core`, `functions/push`).
