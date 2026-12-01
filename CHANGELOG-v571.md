# Courinvest Hub v571

Versão do service worker: `571` (cache `courinvest-v571`). Construída em cima da v570 (`10278b8`).

## Atribuição de Performance por Classe somando menos que a carteira

**O que o Igor viu (v570 no ar):** no relatório de uma família, a Atribuição por Classe somava bem menos que a rentabilidade da carteira (ex.: classes somando ~1/4 da rent. do mês), com um texto ao cliente explicando a "diferença" por eventos do período.

**Causa:** o `index.html` novo rodou com um `familia-core.js` **antigo** guardado no cache do navegador. Os arquivos `*-core.js` eram carregados sem versão no endereço e o service worker só pulava o cache HTTP para a página e o manifest. Com o `familia-core.js` anterior, os ativos que existem nos dois integrantes (fundo Selic, Tesouro RENDA+, FIIs em comum) eram somados **sem** a rentabilidade do mês; a Atribuição contava só os ativos que não são comuns e mostrava a diferença num texto. Reproduzido localmente com o `index.html` da v570 + o `familia-core.js` da v569: mesmos números da tela do Igor. Com os arquivos da mesma versão, a soma fecha.

## Correção

- `*-core.js` carregados com `?v=<versão>`; o service worker busca esses arquivos sem cache HTTP; `FamiliaCore.VERSAO` é conferida antes de montar o relatório da família e, se for antiga, o arquivo é recarregado antes de gerar.
- **Atribuição sempre fecha com a rentabilidade da carteira** (`FamiliaCore.atribuicaoContribuicoes`): contribuição da classe = rent. da carteira × ganho da classe ÷ ganho da carteira. Ganho que não está em nenhuma classe (ativo sem o dado do mês, evento) aparece numa linha **"Outros / eventos"**. Linha "Carteira" com o total. Arredondamento ajustado para a soma das linhas mostradas ser igual à rent. mostrada. Sinal oposto entre ganho e rent.: ganho ÷ patrimônio inicial + "Outros / eventos".
- A atribuição alternativa (quando o relatório usa a tabela "Atribuição de Performance" do extrato, que é a fatia de cada classe no resultado) passa a ser fatia × rent. da carteira.
- **Nenhum texto explicando diferença** ao cliente.

## Notas do relatório sem termos internos

Removidos/reescritos: "extrato importado", "(Gorila)", "cadastradas manualmente", "proventos cadastrados", "Não foi possível isolar o efeito cambial…", fonte ao lado da rentabilidade em USD, "o extrato do cônjuge não traz…", "ganho estimado … o extrato desse integrante não trouxe…". Nota da Composição Detalhada reescrita para o cliente. "Ganho Líquido" só menciona proventos quando há proventos lançados.

## Depois de publicar

Sem reimportação. Quem estiver com a aba aberta deve recarregar a página uma vez (a v571 já força o arquivo certo a partir daí).

## Relatório da família/casal por e-mail para os dois

Pedido do Igor: o relatório do casal tem que ir para o e-mail pessoal dos dois.

- **Destinatários** (`FamiliaCore.emailsRelatorio`): família (cliente virtual) e casal num cadastro só → e-mail de todos os integrantes (titular e cônjuge de cada cadastro), sem repetidos, juntos como `a@x.com, b@y.com`. Cliente individual: só o e-mail dele (nada muda).
- **Painel "Revisar e Enviar":** cada linha mostra para quem vai o e-mail; família/casal com campo editável (vírgula ou ponto e vírgula; cada endereço é validado; a edição fica salva no cadastro principal da família em `emailsRelatorio`). Antes de enviar, uma confirmação lista os destinatários de cada relatório; e-mail inválido bloqueia o envio.
- **Envio (EmailJS):** `to_email` recebe a lista separada por vírgula. O template do EmailJS precisa ter `{{to_email}}` no campo **To Email** (é como os envios individuais já funcionam; o EmailJS aceita vários endereços separados por vírgula nesse campo).
- **Cadastro:** campo "E-mail do cônjuge" no bloco do cônjuge.
- **Botões "📧 Email" da aba Relatórios** (abrem o programa de e-mail) e **envio do Relatório de IR** aceitam mais de um endereço; o IR mostra "Vai para: …".
- **Correção:** o botão "Configurar E-mail" do painel de envio dava erro (`dp` não chegava ao painel).
- **Pré-visualização (`?preview=553`):** nunca chama o EmailJS, não sobe PDF nem grava status no banco (os testes usam um stub).
