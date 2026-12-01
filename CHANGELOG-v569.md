# Courinvest Hub v569

Versão do service worker: `569` (cache `courinvest-v569`). Construída em cima da v568 (`81a074c`).

## Relatório da família: Resumo ainda diferente do quadro por integrante

**O que o Igor viu (v568 no ar):** no relatório de uma família de 2 integrantes, o quadro "Patrimônio por Integrante" estava certo (patrimônio de cada um, "dados até 30/11"), mas o card **PATRIMÔNIO** do Resumo vinha um pouco **maior** que o "Total da família", e o **ganho do mês** e o "vs IPCA" eram exatamente os mesmos de antes da v568.

**Causa:** os números do Resumo e os do quadro vinham de lugares diferentes do cadastro de cada integrante, e esses lugares estavam fora de sincronia:

- o quadro usa o **patrimônio do integrante** (`patGorila`, do extrato mais recente);
- o card Patrimônio, a Evolução e o TOTAL CARTEIRA somam a **lista de ativos** (`_ativosImport`);
- o ganho do mês e a rentabilidade usam a **rentabilidade importada** (`_gorilaRent`).

O botão **"📥 Gorila" da ficha** (aba Carteira › Posições) atualizava só o patrimônio: os ativos do extrato novo eram **juntados** aos que já estavam (o que saiu da carteira ou mudou de nome continuava na lista, com valor antigo; dois fundos com o nome truncado igual, "CLASSE ÚNICA DE …", viravam um só) e a **rentabilidade/resultado do mês não era atualizada**. Resultado: patrimônio novo + lista de ativos misturada + ganho de uma importação anterior. A v568 corrigiu a soma dos ativos em comum, mas como o ganho vem do `_gorilaRent` (que a v568 não mexeu), ele não mudou.

Reproduzido localmente (pré-visualização, nada gravado): importação em massa de um extrato anterior + "📥 Gorila" da ficha com o extrato de 30/11 em cada integrante → quadro certo, card Patrimônio diferente do total, ganho/rentabilidade do extrato anterior. Com a v569, o mesmo roteiro dá tudo igual ao quadro.

## Correção

- **Relatório amarrado ao quadro (família e casal):** a lista de ativos de cada carteira é conferida com o patrimônio daquela carteira; se não bater (sobra de importação anterior), as posições daquela carteira são ajustadas na proporção para somar exatamente o patrimônio do integrante (centavos de arredondamento na maior posição). Assim card Patrimônio, Evolução, TOTAL CARTEIRA, alocação e "N ativos" usam a mesma base do "Total da família". Só ajusta quando todos os ativos têm posição em R$; lista que já bate não é tocada.
- **Ganho do mês = soma do ganho de cada integrante**, sempre: resultado em R$ do extrato; sem ele, patrimônio × rentabilidade do mês (marcado com * no relatório). Antes, se nenhum integrante tivesse resultado em R$, o ganho era estimado pelo total da lista de ativos.
- **Quadro "Patrimônio por Integrante"** ganhou a coluna **Ganho no mês** e, na linha do total, a rentabilidade ponderada e o ganho total — os mesmos números dos cards do Resumo.
- **"📥 Gorila" da ficha** com extrato completo do Gorila (planilha com Patrimônio Bruto): **substitui** a lista de ativos (mantém só as posições da EFG, que vêm de outro extrato), atualiza a **rentabilidade e o resultado do mês** com o mesmo leitor do import em massa (`cvGorilaRentDoAoa`), re-vincula objetivos pelo nome do ativo e não junta mais fundos com nome truncado igual. CSV de corretora sem patrimônio segue como antes.

**Para os dados que já estão no ar:** o relatório passa a sair consistente na hora (sem reimportar). Para o ganho/rentabilidade do mês refletirem o extrato de 30/11, reimportar o extrato de cada integrante (importação em massa ou "📥 Gorila" da ficha, agora equivalentes).

## Pré-visualização

`index.html?preview=553&famdemo=2&aba=clients` — dados inventados. Família Bianca&Tiago: a lista do Tiago tem um ativo "vendido" que ficou da importação anterior (soma > patrimônio). Casal "Caio e Luana Prado": lista do Caio soma menos que o patrimônio e o extrato da Luana não trouxe resultado em R$ (ganho estimado). Nada é gravado.

## Testes

`node familia-core.test.js`: novos testes v569 — família com lista de ativos que não soma o patrimônio e resultado faltando: card (trecho real `ativosBase` do index.html) = Total da família, cada carteira soma o próprio patrimônio, ganho do mês = soma dos ganhos dos integrantes, rentabilidade = média ponderada; o mesmo para casal num cadastro só; lista certa não é mexida; ativo sem posição em R$ não é ajustado; "📥 Gorila" da ficha substitui a lista e atualiza a rentabilidade. Mais todos os testes anteriores.
