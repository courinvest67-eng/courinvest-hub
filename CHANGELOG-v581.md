# v581 — Caixinhas (objetivos) com regra automática por instituição e/ou classe

## Como era
Cada objetivo (caixinha) só recebia ativos **um a um**, com um percentual (aba Planejamento › Controle financeiro › Objetivos › Editar › "Vínculo com a carteira"). Não havia como dizer "tudo o que está no Inter" ou "toda a renda variável"; a cada ativo novo da importação do Gorila alguém tinha de vincular à mão.

## O que entra
- **Regras automáticas por objetivo** (`obj.regras`): "Instituição: X (exceto renda fixa / renda variável / exterior)" e/ou "Classe: renda fixa, renda variável, exterior, previdência, caixa, cripto, outros". Vale o OU entre as regras do mesmo objetivo.
- **Atualiza sozinho**: o valor é recalculado a cada leitura; cada importação nova do Gorila move as caixinhas sem ninguém mexer.
- **Ficha** (Objetivos › Editar): bloco "Regras automáticas" com a lista de instituições da carteira do cliente (sem digitar nome), caixas "exceto…" e botões "+ Regra de instituição" e "+ Regra de classe"; cada objetivo mostra "⚙️ Automático · … · R$ X pelas regras".
- **"Fora das caixinhas"** (só na ficha): quanto do patrimônio não está em nenhuma caixinha, por classe. Continua no patrimônio total; só não aparece em caixinha nenhuma.
- **Painel do Cliente**: as caixinhas mostram o valor calculado pelas regras. Caixinha **sem valor-alvo** (alvo 0) deixa de mostrar "0%" e "de R$ 0,00": mostra só o valor e "Sem valor-alvo definido". O painel nunca recebe as regras nem a configuração, só os valores.
- Relatório (página de objetivos), a aba antiga "Objetivos" e o cálculo da reserva de emergência usam o mesmo cálculo das regras.

## Regras de convivência
- Vínculo ativo a ativo (percentual) **vale primeiro**. O que sobra de cada ativo (100% − vínculos) vai para as regras, na ordem de prioridade dos objetivos (1 antes de 2; empate: ordem da lista). **Um ativo nunca passa de 100% somado.**
- Objetivo em modo manual ignora regras. Objetivos sem regra se comportam exatamente como antes.
- A instituição é a que o cliente vê em "Onde está investido". Posição no exterior aparece como "Inter · exterior" (outra instituição): a regra "Inter" pega só o Inter Brasil. "Banco Inter Brasil" e "Inter" são tratados como o mesmo nome.
- Classe = a mesma divisão da alocação do painel (tipo do ativo); posição marcada como exterior no Gorila conta como Exterior; sem tipo conhecido usa a classe do Gorila.
- Ativo liquidado, "Portfolio Total" e posição zerada ficam fora.
- **Família/casal** (carteira somada): objetivo com regra só pega os ativos do cadastro dono dele (`_carteiraId`/`_escopoCarteira` no `familia-core.js`), para a regra de uma pessoa não puxar a instituição do outro integrante.
- **Dinheiro que nenhuma regra nem vínculo cobre** (ex.: renda fixa em outra instituição) não entra em caixinha: fica em "Fora das caixinhas" na ficha e no patrimônio total.

## Arquivos
`portal-core.js` (regras, `distribuirRegras`, `foraDasCaixinhas`), `familia-core.js`, `index.html` (ficha, painel, relatório, demonstração `?preview=553&ficha=controle&regras=1` com carteira inventada), `objetivos-regras.test.js` (novo, dados inventados) e versão 581 em `CV_VERSAO`, `?v=`, `SW_VERSION`, `familia-core.js` (VERSAO) e testes que conferem a versão.
Sem mudança em `firestore.rules`, sem dado real e sem gravação em Firebase.
