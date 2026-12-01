# Courinvest Hub v567 (teste, não publicada)

Versão do service worker: `567`. Construída em cima da v566 (que está em cima da v565). Pode ir junto com elas.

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
- Painel do Cliente: sem mudança; nenhuma taxa da Courinvest aparece ao cliente.
- Nada é enviado a clientes.

## Pré-visualização

`index.html?preview=553&famdemo=1&aba=clients` — família e casal fictícios (dados inventados), nada é gravado.

## Testes

`node familia-core.test.js` (novo) + os testes anteriores (`bdr`, `cotacoes-core`, `portal-core`, `rebal-aporte`, `vencimentos-core`, `functions/push`).
