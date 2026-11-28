# Courinvest Hub v564

Versão do service worker: `564`. O cache do app passa a `courinvest-v564`.

## Rebalanceamento: aporte só nas classes escolhidas

Na aba **Plano de rebalanceamento** há um novo campo, "Aplicar o aporte em quais classes", com os botões **Todas as classes** (padrão, igual ao que era antes) e um botão por classe (Renda Fixa, Renda Variável, Exterior, Caixa, Previdência, Alternativos). Dá para marcar uma ou várias.

Com classes marcadas:

- **O aporte vai inteiro para as classes marcadas.** Primeiro cobre a falta até o peso-alvo de cada uma. Se a falta somada for maior que o aporte, divide na proporção da falta. O que sobrar (ou tudo, se as classes já estão no alvo ou acima) vai na proporção dos pesos-alvo. Classe sem alvo recebe na proporção do valor atual (ou em partes iguais).
- **As outras classes ficam como estão:** não compram nem vendem.
- **Dentro das classes marcadas**, os alvos por indexador, tipo e ativo dividem o valor da classe mais o aporte, até o alvo exato, para o dinheiro ir todo.
- **"Comprar e vender":** não vende outras classes para comprar as marcadas. O dinheiro novo vai para as marcadas, e o plano ainda pode trocar posições dentro delas (ex.: vender um tipo de RV acima do alvo para comprar outro).
- **"Só com aporte (sem vender)":** só compras, dentro das classes marcadas.
- **Resgate (valor negativo):** sai só das classes marcadas, primeiro do que está acima do alvo.

O resultado mostra um quadro "Aporte só em: …" com o valor de cada classe (quanto foi até o alvo e quanto foi proporcional) e quais classes ficaram de fora. O resumo copiado e o registro no histórico também guardam as classes escolhidas.

Teste: `node rebal-aporte.test.js` (dados sintéticos).

## BDRs em grupo próprio, separado de Ações

BDRs são recibos de ações estrangeiras negociados na B3. O ticker tem 4 letras/números e termina em 32, 33, 34 ou 35 (ex.: M1TA34, MSFT34, JPMC34, BERK34, TSLA34). O Gorila costuma classificá-los como "Ações", e o Hub os somava às Ações brasileiras. Agora eles formam o grupo **BDRs** dentro de Renda Variável.

Como o Hub reconhece um BDR: ticker com o padrão `^[A-Z0-9]{4}3[2-5]$`, ou ativo de ações que o Gorila já marca como BDR (Sub-Classe/Classe). Fundos de BDR (ex.: FIA BDR Nível I) continuam como fundos.

Onde muda:

- **Importação do Gorila (titular e cônjuge):** BDR entra com tipo "BDR", não "Ação". Posições já importadas são reconhecidas na tela pelo ticker, sem precisar reimportar.
- **Carteira, relatórios e proventos:** BDR aparece em "BDRs", não em "Ações BR". Isso inclui o relatório de aportes por macro, a distribuição por tipo nos PDFs e a classificação de proventos. Antes, um BDR com tipo "Ação" caía em Ações BR mesmo com ticker de BDR.
- **Rebalanceamento e política de alvos:** Renda Variável ganha o tipo **BDRs** (ao lado de Ações, FIIs, Fiagros, FI-Infra, ETFs, Fundos e Outros). Ele aparece na tabela de alvos por tipo e no "Reagrupar".
- **Painel do Cliente (patrimônio por instituição):** ações aparecem como "Renda Variável · Ações" e BDRs como "Renda Variável · BDRs". Na alocação por classe, BDR continua em Renda Variável.

### O que acontece com os alvos de Ações já salvos

- O alvo que já existe para **Ações** passa a valer só para ações brasileiras. Nada é migrado automaticamente para BDRs.
- Enquanto **BDRs** não tiver alvo, os BDRs ficam como estão. O plano não compra nem vende BDRs, e o valor deles sai da base dos alvos por tipo, como já acontece com qualquer tipo sem alvo. Assim a soma de 100% dos alvos que já existem continua valendo.
- O plano mostra um aviso quando o cliente tem BDRs e a política tem alvos por tipo em RV mas nenhum alvo de BDRs, com o valor em BDRs.
- Para incluir BDRs no rebalanceamento, defina um alvo de BDRs e ajuste Ações para a soma voltar a 100%. Exemplo: se Ações tinha 40% e a carteira tinha 10 pontos em BDR, use Ações 30% e BDRs 10%.
- Se um ativo foi reagrupado à mão (ex.: "RV › Ações"), a escolha manual continua valendo.
- Cliente sem alvo por tipo em RV: nada muda no plano, porque a RV é tratada como um bloco.

Testes: `node bdr.test.js`, `node rebal-aporte.test.js` e `node portal-core.test.js` (dados sintéticos).
