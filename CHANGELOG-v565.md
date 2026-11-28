# Courinvest Hub v565 (teste, não publicada)

Versão do service worker: `565`. O cache do app passa a `courinvest-v565`.

## Carteira ao vivo, global e multimercado

O patrimônio dos clientes passa a se mover durante o dia. **Total = saldo da última carteira do Gorila + variação dos ativos cotados desde então.** Tudo com fontes grátis, sem chave e sem servidor: as cotações são buscadas pelo próprio navegador (Hub e Painel do Cliente), como o Hub já faz com o CDI do BCB e o câmbio da AwesomeAPI. Custo zero, nada para configurar.

### Mercados e fontes

| O quê | Fonte (grátis, sem chave) | Atraso |
|---|---|---|
| B3: ações, FIIs, ETFs, BDRs | CNBC (`TICKER-BR`), com a B3 (`cotacao.b3.com.br`) de reserva | até 15 min |
| EUA (NYSE/Nasdaq), REITs, ETFs | CNBC | até 15 min |
| Europa: Londres `.L` (pence ÷ 100), Paris `.PA`, Frankfurt/XETRA `.DE`, Amsterdã `.AS`, Bruxelas `.BR`, Milão `.MI`, Madri `.MC`, Suíça `.SW` | CNBC | 15–20 min |
| Canadá `.TO`, Austrália `.AX`, Japão `.T`, Hong Kong `.HK` | CNBC | 15–20 min |
| ETFs UCITS conhecidos (IWDA, VWCE, CSPX, EIMI, SXR8, EUNL, VWRA) | CNBC, bolsa mapeada | 15 min |
| Cripto (BTC, ETH, SOL…) | CoinGecko, já em reais | 24 h |
| Câmbio para reais | AwesomeAPI, com CNBC de reserva | minutos |
| CDI do dia | BCB SGS 12 | diário |

### O que aparece

- **Painel do Cliente:** o total do card Patrimônio fica vivo, com "Hoje: +R$ X (+0,8%)" (ou "Último pregão (sex, 27/11)" com os mercados fechados) e o rodapé "Cotações com atraso de até 15 min · atualizado há X min (HH:MM)". Novo card **Sua carteira ao vivo**: resumo (total em reais, variação do dia, quanto está cotado em mercado e quanto é diário D-1), barra de alocação e abas **Classe / País / Moeda / Instituição**. Cada grupo abre e lista as posições com selo (**Ao vivo**, **Fechamento**, **D-1**, **D-1 + estimado**), quantidade × preço na moeda original (US$, €, £, C$, HK$…), valor em reais e variação do dia. Tema claro (fundo #E5E7EB, cards brancos). Substitui o card "Onde está investido" quando há posições.
- **Hub, ficha do cliente (Visão Geral):** card **Patrimônio ao vivo · todos os mercados** com o mesmo painel e o diagnóstico só para o consultor: saldo do Gorila, variação desde a carteira, quantos ativos foram cotados, fontes usadas e quais ficaram de fora (e por quê).
- **Renda fixa, fundos e caixa** ficam com o valor do Gorila (D-1). Para CDBs, LCIs, LCAs, Tesouro etc. o painel mostra o rendimento estimado de um dia útil pelo CDI do BCB (% do CDI e prefixados lidos do nome do ativo). É estimativa e não entra no total.

### Proteções

- **Trava de 15%:** se a cotação diverge mais de 15% do preço do Gorila (ticker errado, desdobramento), o ativo fica com o valor do Gorila.
- **Queda das fontes:** qualquer falha (ou sem câmbio para a moeda) mantém o valor do Gorila daquele ativo; se nada vier, o painel avisa e mostra o último fechamento da carteira.
- **Horário de cada bolsa** pelo fuso dela (horário de verão automático). Fora do pregão mostra a variação do último pregão e diz isso. Feriado é detectado pela data da cotação.
- **Cache local:** 4,5 min com algum mercado aberto, 60 min com tudo fechado. Atualiza a cada 5 min só com a página visível.
- **Sem taxa da Courinvest em nenhuma tela do cliente.** O documento do portal leva só nome, ticker, quantidade, preço e posição de cada ativo. Nomes com CPF/CNPJ ou "Courinvest" são limpos.

### Arquivos

- `cotacoes-core.js` (novo): mercados, classificação, fontes, cálculo, textos. Sem dependências.
- `cotacoes-core.test.js` (novo): `node cotacoes-core.test.js`, só dados sintéticos.
- `index.html`: `cvAnexarPosicoesVivas` (posições no doc do portal), `useCvPatrimonioVivo`, `CvLinhaVivo`, `CvCarteiraAoVivo`, `CvPatrimonioVivoHub`; card no portal e na ficha; Novidades; `SW_VERSION = '565'`.

### Limitações conhecidas

- CNBC e B3 são endpoints públicos não oficiais. Se um dia bloquearem o navegador, o painel volta ao valor do Gorila (sem erro). Plano B: uma Cloud Function agendada gravando cotações no Firestore (o projeto já está no Blaze).
- Ações fora de EUA/B3 dependem do ticker vir com sufixo (`.L`, `.PA`…) ou de estar no mapa de UCITS. Próximo passo: campo de "símbolo de cotação" por ativo no Hub.
- Coreia e partes do Japão não têm cobertura confiável.
- Cotas de fundos (CVM) seguem D-1 do Gorila.
