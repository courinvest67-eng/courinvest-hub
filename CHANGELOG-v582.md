# v582 — Caixinhas clicáveis no Painel do Cliente, com o detalhamento dos investimentos

## O que entra
- No **Painel do Cliente** (e na pré-visualização "Ver como o cliente"), cada caixinha vira um botão ("Ver investimentos ›"). Ao tocar, abre uma folha:
  - celular: folha que sobe do rodapé, com alça; computador: janela centralizada;
  - cabeçalho com o nome, o valor da caixinha e, se houver meta, "de R$ X · Y% da meta";
  - **lista dos investimentos** (nome, instituição · classe, valor atribuído à caixinha, barra com a fatia dentro da caixinha e, se só parte do investimento está na caixinha, "% deste investimento"), do maior para o menor;
  - rodapé "Total da caixinha", igual ao valor da caixinha;
  - fecha tocando fora, no ×, ou com Esc; a página de trás não rola enquanto a folha está aberta.
- Funciona para **vínculo ativo a ativo** (inclusive parcial) e para as **regras automáticas**. Se o mesmo investimento aparece por vínculo e por regra, vira uma linha só, com a soma.
- Caixinha de **valor manual** não tem lista: mostra "O valor desta caixinha é acompanhado pela Courinvest."; se a lista ainda não chegou, "aparecem aqui depois da próxima atualização".

## O que o painel recebe (e o que não recebe)
- `objetivos[].detalhe = [{nome, inst, classe, valor, pct}]`, já calculado e ordenado. A soma é o valor da caixinha (teste confere).
- O painel **não recebe as regras** nem os vínculos internos: `vinculos`, `valorRegras`, `regras`, `alocacoes`, `ativosVinculados` e a marca `regra` ficam de fora (`portal-core.js → objetivoParaPortal`). O documento antigo de cada cliente é substituído por inteiro a cada gravação (`set`), então o que já estava publicado com `vinculos` some na próxima gravação.
- Limite: até 150 linhas por caixinha; o excedente vira "Outros N investimentos", com a soma intacta (um documento com 400 ativos fica abaixo de 60 KB).
- Sem taxa da Courinvest e sem palavras internas no texto nem nos dados do detalhe (teste confere).

## Quando o detalhe atualiza
O documento do painel (`portalClientes/<e-mail>`) é gravado por `_publicarPortais` logo depois de cada salvamento do Hub (`_salvarFirestore`), com o mesmo `cvProjetarPortal(c)`. O detalhe vai **no mesmo documento**, então atualiza a cada salvamento, inclusive a cada importação da carteira. O cliente lê o documento ao abrir o painel (não é em tempo real). Só quem tem e-mail de acesso é publicado; o acesso da Lara continua desligado.

## Outros
- `client-portal.html` (página antiga e separada) tem uma tela "Metas" própria, não usa o `portal-core` e **não foi alterada**.
- Versão 582 em `CV_VERSAO`, `?v=`, `SW_VERSION`, `familia-core.js` (VERSAO) e testes. Teste novo: `objetivos-detalhe.test.js` (dados inventados). Sem mudança em `firestore.rules`.
- Demonstração com dados inventados: `?preview=553&ficha=controle&regras=1` › Ver como o cliente.
