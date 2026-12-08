# Courinvest Hub v590

Versão do service worker: `590` (cache `courinvest-v590`). Construída em cima da **v588 publicada** (merge `458050f`, com os ajustes de texto que ela recebeu no GitHub) e inclui tudo o que a v589 (não publicada) tinha: a **mini gestão de milhas** no Painel do Cliente, agora com **valor de mercado**. Não inclui a v586. **Não publicada, nada implantado no Firebase, regras do Firestore sem mudança.**

## Painel do Cliente › Milhas (valor de mercado)

Card **✈️ Suas milhas**, só para quem tem o serviço Couri Mile$ e saldo em algum programa (também aparece em “Ver como o cliente”).

- **Valor de mercado** de cada programa = milhas ÷ 1.000 × **preço médio de venda de milhas no mercado** (R$ por milheiro) do dia. Total = soma dos programas com cotação; o card diz quantos ficaram de fora.
- **Cada linha** mostra programa, milhas, valor em reais (barra proporcional), preço por milheiro com a data da cotação e vencimento (aviso quando está perto).
- **Sem custo médio para o cliente.** O custo médio (e “custo médio pago”, resultado de caixa, lançamentos) continua só na ficha › Mile$, uso interno. O documento do painel nem recebe esses campos.
- **Smiles, LATAM Pass e TudoAzul** têm cotação automática. **Livelo, Esfera, ALL Accor, Itaú/Iupp e pontos de banco** não têm cotação de mercado:
  - com **referência manual** cadastrada na ficha (a v589 já tinha), o painel usa essa referência e mostra a fonte e a data;
  - sem referência: mostra só o saldo em **pontos** e “sem cotação de mercado”. **Nunca inventa valor.**
  - Se nenhum programa tiver cotação, o topo diz “Sem cotação de mercado” e mostra os saldos.
- Preço de mercado **prevalece** sobre a referência manual quando existe (a manual fica de reserva).
- **Cotação desatualizada** (mais de 5 dias): faixa amarela com a data do último preço. **Zero, ausente ou fora de faixa nunca vira R$ 0**: mantém o último valor válido.
- Texto ao cliente: estimativa pelo preço médio de venda de milhas no mercado, com a data, “não é preço garantido”. A fonte não é citada ao cliente.
- Botão **Ocultar** esconde valores e milhas. Nenhuma taxa da Courinvest aparece.

## De onde vem o preço e como atualiza (todo dia)

- Fonte: `GET https://serverless-offer.maxmilhas.com.br/offer/market-analysis`, campo `price24HoursAgo` (R$ por milheiro; é o endpoint público que a página “vender milhas” da MaxMilhas usa; sem login). Programas lidos: `Smiles`, `Latam Pass / Multiplus` (nacional) e `TudoAzul`. Leitura de 08/12/2026 16:30: Smiles 16,39 · LATAM Pass 27,74 · TudoAzul 16,60. **Esses números não estão no código**, só no teste como exemplo inventado.
- **Função agendada nova** `milhasMercadoDiario` (`functions/index.js` + `functions/milhas-mercado-job.js`), todo dia às **07:30 (America/Sao_Paulo)**, uma única leitura:
  1. valida (preço > 0, entre R$ 3 e R$ 200, variação de até 50% sobre o último valor, senão recusa e mantém o antigo);
  2. grava o último valor válido de cada programa, com a hora, em `workspaces/milhas_mercado` (já é leitura/escrita só do consultor; o Admin SDK não passa pelas regras);
  3. **recalcula o campo `milhas` dos documentos `portalClientes/*` que já existem** (Admin SDK, só esse campo, só se mudou).
- **Por que assim**: o painel do cliente lê só o próprio documento `portalClientes/{email}`. Atualizando esse documento pela função, o painel recebe a cotação do dia **sem mudar nenhuma regra do Firestore** e sem expor o documento interno nem dado de outro cliente. A alternativa (painel lendo um documento de cotação) exigiria nova regra, então **não foi usada**.
- O Hub, ao publicar um painel (salvar a ficha), usa o último estado de `workspaces/milhas_mercado` (espera até 6 s), para não sobrescrever a cotação do dia com valor velho. Sem o estado (função ainda não implantada), o painel mostra só saldo/referência manual.
- Falha na leitura (rede, 4xx/5xx, formato mudou): **mantém o último valor válido e a data dele**; o status fica em `workspaces/milhas_mercado` (`ultimaTentativaOk`, `ultimoErro`) e aparece na ficha › Mile$.

## Hub › ficha › Mile$ (interno)

- Linha de status com o preço de mercado e a data (ou “cotação ainda não ligada”, ou “última leitura falhou / desatualizado há N dias”).
- Por programa: “**Cliente vê: …**” (valor de mercado, referência manual ou “sem cotação de mercado”), para conferir o que o cliente verá. Custo médio e resultado seguem visíveis aqui.
- Campo “Referência manual” ficou como alternativa (só vale sem preço de mercado); interruptor “Mostrar no Painel do Cliente” continua.

## Limitações e riscos (para decidir)

- O endpoint **não é API oficial** da MaxMilhas: pode mudar, sair do ar ou passar a exigir chave. Os termos dizem que o conteúdo da plataforma é protegido por direitos autorais e só pode ser usado como os termos estabelecem ou com autorização por escrito; por isso a leitura é **uma por dia**, com User-Agent identificado, e a fonte não é citada ao cliente. O caminho mais seguro é pedir autorização por escrito.
- É preço médio de **venda** (o que quem vende milhas recebe), estimativa e não valor garantido.

## O que falta implantar (nada disso foi feito)

1. Publicar a v590 no GitHub Pages.
2. `firebase deploy --only functions:milhasMercadoDiario` (com login no Firebase do projeto do Hub). Não há segredo nem permissão nova (usa só Firestore).
3. Rodar uma vez a função (ou esperar as 07:30) e conferir `workspaces/milhas_mercado`.
4. Não é preciso mudar `firestore.rules`.

## Técnico

- Novo `milhas-mercado-core.js` (`window.MilhasMercadoCore`; cópia idêntica em `functions/`, com teste): `interpretarResposta`, `atualizarEstado`, `valorar`, `dataSP`.
- `portal-core.js`: `milhasParaPortal` agora recebe `mercado` e **não** devolve custo; `doc.milhas` com `cotacao` (mercado/referencia), `precoMilheiro`, `valor`, `cotacaoEm`.
- `index.html`: card `cv-painel-milhas` reescrito, `cvMilhasMercadoCarregar`, status e “Cliente vê” na `FichaMilhas`, espera da cotação ao publicar.
- Testes novos: `milhas-mercado.test.js` (núcleo, rotina com Firestore em memória, painel sem custo). Substitui `milhas-painel.test.js` da v589.
- Pré-visualização (dados de EXEMPLO com etiqueta): `?preview=painel&milesdemo=1` + `&mercado=local` (lê `milhas-mercado-local.json` do servidor local, fora do repositório), `&mercado=exemplo`, `&mercado=defasado`; `&milesref=1` liga referência manual de exemplo. Ficha: `?preview=553&aba=clients&milesdemo=1&mercado=local` → Ana Martins → Carteira → Mile$.
- Versão 590 em `CV_VERSAO`, `SW_VERSION`, `?v=590`, `FamiliaCore.VERSAO`, benchmarks/evolução/Vindi e testes. Novidades do menu com o v590.
