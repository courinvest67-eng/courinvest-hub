# Courinvest Hub v574

Versão do service worker: `574` (cache `courinvest-v574`). Construída em cima da v573 (`ebcffd1`). `*-core.js?v=574`, `FamiliaCore.VERSAO` 574, novo `envio-core.js`.

## Envio dos relatórios: “enviado” só quando o e-mail sai, e funcionando pelo celular

Relato do Igor: enviou o relatório de novembro de um cliente pelo app no celular (Relatórios › 📧 Enviar aprovados por e-mail). A linha mostrou “✅ enviado” na hora, mas o e-mail nunca saiu (o selo ficou em 📧⏳ e não havia nada nos Enviados do Gmail).

**Causa:** o envio marcava “enviado” no clique (tela, `relatorios[mês].publicado` no Firestore e o aviso push do portal), antes de gerar o PDF e mandar o e-mail. O PDF completo é montado no próprio aparelho, e no celular isso é lento (relatórios com histórico longo de proventos ficaram maiores). Quando a tela apaga ou o app vai para segundo plano, o Android pausa a página. Ao voltar, o vigia do PDF via “parado há minutos” e desistia, ou o envio morria no meio.

### O que mudou

**1. “Enviado” só depois da confirmação do servidor de e-mail.**
- A tela, o `publicado` no Firestore e o aviso push só são gravados quando `emailjs.send` confirma o envio (função `registrarPublicado`).
- Enquanto isso, a linha do cliente mostra a etapa em que está, com barra de progresso:
  - montando o relatório…
  - gerando PDF · pág X/Y
  - salvando o PDF…
  - enviando e-mail…
- Se o envio falhar, aparece **❌ não enviado: motivo** e o link **tentar de novo**, e o cliente continua aprovado.
- Se o servidor de e-mail não responder em 2 minutos, ou se o app fechar enquanto o e-mail estava saindo, aparece **⚠ pode ter saído — confira no Gmail (Enviados)**. Nesse caso nada é marcado como enviado e o Hub não reenvia sozinho. O link **já conferi, enviar** pede confirmação antes.
- Envio em dobro está bloqueado:
  - só um envio por vez;
  - os botões ficam travados durante o envio;
  - o mesmo cliente nunca é enviado duas vezes ao mesmo tempo;
  - “reenviar” pede confirmação.
- O envio em lote manda um cliente por vez. Quando um termina, dando certo ou não, segue para o próximo. No fim, aparece um resumo (“2 enviados, 1 não enviado…”).
- **WhatsApp** (quem não tem e-mail) conta como enviado quando o WhatsApp abre com a mensagem pronta. Se o navegador não abrir, fica pendente com o motivo.

**2. Funciona pelo celular, com o Igor fora do computador.**
- Durante o envio, o Hub mantém a tela acesa (Screen Wake Lock), pede de novo ao voltar para o app e mostra o aviso **“Mantenha o Hub aberto até concluir.”**
- O tempo com o app em segundo plano ou congelado não conta para os limites (90s parado e 8 min no total para o PDF, 90s para montar o relatório, 2 min para o e-mail). Ao voltar, o envio continua de onde parou, e o aviso mostra “o app ficou em segundo plano 1 vez…”.
- Upload lento no 4G não conta como travado: cada pedaço enviado é um sinal de vida.
- **PDF mais rápido e menor:**
  - o relatório é montado num iframe isolado, só com ele dentro, porque antes o html2canvas copiava a tela inteira do Hub a cada página;
  - a interface é liberada entre uma página e outra;
  - as imagens saem em JPEG 0,88 (antes 0,95);
  - a escala continua 1,2 no celular, para não perder a leitura.
- **Fila no aparelho** (localStorage): se o app fechar no meio do envio, ao abrir de novo o painel mostra **“⚠ N envios não terminaram — Nenhum desses e-mails saiu”** e o botão **▶ Retomar envio**. O painel do Dashboard também avisa quantos envios não foram concluídos.
- **PDF reaproveitado:**
  - o PDF salvo no Storage leva nos metadados um hash do relatório (`cvHash`);
  - num novo envio do mesmo cliente e mês, se o relatório não mudou, o Hub usa o PDF salvo em vez de gerar outro (útil no “tentar de novo”);
  - a data “Gerado em” da capa e os ids dos gráficos não entram no hash.
- **⚡ Preparar PDFs** (novo botão no painel): gera e salva antes o PDF dos aprovados, de preferência no computador. Não envia nada nem marca nada. Na hora de enviar, até pelo celular, se o relatório não mudou, o envio fica só montar o relatório e mandar o e-mail.
- Se uma atualização do app chega no meio de um envio, a página só recarrega quando o envio termina. Antes, o service worker novo recarregava a página no meio.
- No computador, o navegador pede confirmação antes de fechar a aba com um envio em andamento.

**O que o cliente vê não mudou.** O texto e os campos do e-mail e o conteúdo do PDF são os mesmos. Continua sem taxa da Courinvest (só a página “Taxa de Administração” para quem paga por Pix, como antes) e sem termos internos. O PDF passa a ser desenhado como documento próprio (igual à pré-visualização do relatório). Por isso, na Composição Detalhada a largura das colunas pode variar alguns pixels (ex.: “RENT. MÊS” numa linha só).

**Pré-visualização (`?preview=553`):** continua sem gravar no Firestore e sem e-mail real. O “desmarcar” deixou de tentar gravar no Firestore na pré-visualização. Para testes, `window._cvPreviewStorage` (armazenamento falso) e `window._cvPdfLimites` (limites menores).

**Testes:** `envio.test.js` (dados inventados) cobre:
- etapas, falha, tentar de novo, trava contra envio em dobro, fila gravada e recuperada (interrompido, pode ter saído, retomar);
- vigia que ignora segundo plano e congelamento;
- hash, normalização e reaproveitamento do PDF;
- WhatsApp;
- verificações no `index.html`: “enviado” só depois do e-mail, Wake Lock, service worker sem recarregar no meio do envio, iframe isolado, lote que segue depois de um erro e pré-visualização sem gravar.

## Depois de publicar

Abra o Hub uma vez no celular e no computador para pegar a v574. A barra lateral deve mostrar v574.

Para enviar pelo celular, deixe o Hub aberto na tela até aparecer ✅ em cada cliente. A tela fica acesa sozinha. Se fechar sem querer, abra de novo e toque em **▶ Retomar envio**.

Se algum cliente ainda aparece como ✅ enviado sem o e-mail ter saído (marcação da versão antiga, feita no clique), use **reenviar** na linha dele.
