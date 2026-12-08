# Courinvest Hub v588

Versão do service worker: `588` (cache `courinvest-v588`). Construída em cima da v587 (`7051e6e`). Não inclui a v586, que segue sem publicar.

## Financeiro › Vindi ao vivo (uso interno)

Nova aba **🔴 Vindi ao vivo** no Financeiro da empresa. Mostra, por mês:

- **Pagamentos aprovados no cartão**: data e hora, cliente, plano, cartão debitado (bandeira e 4 últimos dígitos) e valor, com o total do mês.
- **Cobranças recusadas**: cliente, cartão, motivo da operadora, número de tentativas e próxima tentativa. Se a fatura é paga depois, a linha vira “Pago depois (dd/mm)”.
- **Assinaturas novas** e **assinaturas canceladas** do mês.
- **Aguardando pagamento**: clientes ativos com forma de pagamento Vindi no cadastro que ainda não pagaram no mês.
- Cada aviso é **casado com a ficha do cliente** (primeiro pelo e-mail, depois pelo nome, com a mesma trava de nome das importações). Se houver mais de uma ficha possível, não casa e mostra “mais de uma ficha”; sem ficha, mostra “sem ficha no Hub”.
- **Atualiza sozinho**: o Hub escuta `workspaces/vindi_AAAA-MM` e `workspaces/vindi_status` com listener do Firestore. O topo mostra “Ao vivo · último aviso da Vindi …” ou “Receptor da Vindi ainda não ligado”.
- **Só leitura**: o Hub não grava nada da Vindi. Quem grava é o receptor do webhook (Cloud Function `vindiWebhook`, mantida fora deste repositório).
- **Nada disso aparece no Painel do Cliente nem em PDF.** Guardamos só a bandeira e os 4 últimos dígitos do cartão; CPF, BIN e token do cartão não são guardados.
- Os documentos ficam em `workspaces/*`, que já são leitura/escrita só do consultor. **As regras do Firestore não mudam.**

## Técnico

- Novo `vindi-core.js` (`window.VindiCore`, também usado por `require`): `normalizarEvento` (webhook da Vindi → registro compacto), `resumoMes`, `casarCliente`, `usaVindi` e datas no fuso de São Paulo.
- Novo teste `vindi-core.test.js` (dados inventados): `node vindi-core.test.js`.
- `index.html`: bloco `v588 VINDI AO VIVO` (`CvVindiLoja`, `useVindiMes`, `VindiAoVivoView`), aba `vindi` no `FinanceiroView`.
- Pré-visualização: `?preview=553&aba=financeiro&fin=vindi&vindidemo=1` (dados de EXEMPLO, com botão “Simular aviso da Vindi chegando”). `vindidemo=local` lê `vindi-local.json` do servidor local; esse arquivo **não** faz parte do repositório.
- Versão 588 em `CV_VERSAO`, `SW_VERSION`, `?v=588`, `FamiliaCore.VERSAO`, benchmarks/evolução e testes. Novidades do menu com o v588.

## Para ligar o tempo real (não feito nesta versão)

1. Publicar a v588 no GitHub Pages.
2. Implantar o receptor `vindiWebhook` (codebase `vindi`, projeto `dashboard-courinvest`) com o segredo `VINDI_WEBHOOK_TOKEN`.
3. Criar na Vindi um **webhook novo** apontando para a URL do receptor (com `?token=`), com os eventos fatura paga, cobrança rejeitada, cobrança estornada, assinatura efetuada e assinatura cancelada. O webhook atual (#16950, Pipedream) não é alterado.
