# v580 — Saldos em conta corrente e alerta interno "Saldo parado"

Só uso interno: nada disto aparece no Painel do Cliente, no relatório nem em PDF (um teste confere).

## O que entra
- **Página "Saldos em conta"** (menu lateral, 💤): botão "📥 Importar CSV de saldos" (o `saldos_AAAA-MM-DD.csv` do Meuvista), regra configurável (valor mínimo, padrão R$ 5.000; dias seguidos, padrão 3) e tabela por cliente (saldo atualizado, situação, instituições, data da coleta).
- **Casamento família → cliente pelo nome**, com a mesma regra da trava de nome da v578 (sem acento/maiúscula, nome parcial, grupo familiar, cônjuge). Sem cliente, ou com mais de um candidato (ex.: "Souza"): **não importa nada**; a família vai para a lista "Famílias que não foram importadas", onde dá para escolher o cliente e vincular (com confirmação; o vínculo fica guardado para os próximos arquivos).
- **Alerta "Saldo parado"**: soma das contas **Atualizado** (conta corrente + poupança) ≥ valor mínimo em todos os dias de uma sequência que termina na última coleta e dura ≥ N dias (um dia sem coleta não quebra a sequência; buraco maior quebra). Coleta com mais de 3 dias de atraso: sem alerta, aparece "Dados antigos".
- **Conta Desatualizada** no Meuvista: fica fora do valor e do alerta e ganha o aviso "⚠ <instituição> desatualizado" (o saldo pode estar velho).
- **Onde aparece**: card "💤 Saldo parado em conta corrente" no topo da Visão Geral do Dashboard (cliente, valor, dias, instituições; clica e abre a ficha), item "Saldo parado" na lista de alertas da carteira, e cartão "Saldo em conta corrente" na ficha do cliente (Planejamento › Controle financeiro) com as contas, o alerta e os avisos.

## Onde e como fica guardado
- Documento próprio `workspaces/saldos_cc` (fora do `workspaces/main`, que tem o teto de 1 MiB): por cliente, as contas (instituição, tipo, últimos 4 dígitos, saldo, integração, data de atualização) e um histórico enxuto (data → total atualizado), máx. 45 dias. Teste: 300 clientes × 6 contas cabem em < 900 KB. O número completo da conta nunca é guardado.
- Reimportar o mesmo dia troca o ponto do dia (não duplica). Arquivo mais antigo entra no histórico sem trocar o saldo atual.
- Nada é gravado no cadastro do cliente (`d.cl`), então o Painel do Cliente (`portalClientes`) e os relatórios não têm como ver.

## Arquivos
- `saldos-core.js` (novo, funções puras), `saldos.test.js` (novo, dados inventados), `index.html` (página, cartão da ficha, alerta no Dashboard, pré-visualização `?preview=553&saldos=1`).
- Versão 580 em `CV_VERSAO`, `?v=`, `SW_VERSION`, `familia-core.js` (VERSAO) e nos testes que conferem a versão.
- Sem mudança em `firestore.rules`: a regra de `workspaces/{docId}` já vale para `saldos_cc`.

## Não incluído (decisão aberta)
- Push no celular do alerta (Cloud Function `vencimentosDiario`): fica para uma v581 se o Igor quiser; hoje o alerta aparece no Hub.

## Rebase na v579 (feito)
Base: v579 (7cbd393). Conflitos de versão resolvidos (580 vence) e a linha "Novidades" mantém v580 e v579.
