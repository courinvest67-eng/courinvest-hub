# Courinvest Hub v576

Versão do service worker: `576` (cache `courinvest-v576`). Construída em cima da v575 (`9a37043`). `CV_VERSAO` 576, `*-core.js?v=576`, `FamiliaCore.VERSAO` 576.

## Texto de abertura do relatório sem palavras coladas

Relato do Igor: no PDF do relatório mensal, o parágrafo de abertura (“Visão consolidada do cenário macroeconômico de novembro de 2026…”) saía com as palavras sobrepostas, em itálico.

**Causa:** esse texto usa a fonte Cormorant Garamond em itálico. O PDF é uma foto de cada página (html2canvas). Na cópia que o html2canvas faz para desenhar, a fonte web ainda podia não ter carregado: ele media o texto com uma fonte e desenhava com outra, e as letras saíam coladas. No celular, ou na primeira abertura, isso aparece com mais facilidade. Não é regressão do cálculo do patrimônio.

**O que mudou**
- As fontes do relatório (Cormorant Garamond, Outfit e JetBrains Mono, só os caracteres latinos) passam a ir embutidas no próprio HTML do relatório, sem depender do Google Fonts na hora da captura.
- Antes de gerar o PDF, o Hub pede explicitamente as faces usadas (incluindo o itálico da abertura) e espera elas ficarem prontas.
- O parágrafo de abertura e a citação em itálico ficam com espaçamento normal, para o html2canvas não quebrar a medida das letras.
- O botão de baixar PDF também gera o arquivo no iframe isolado, como o envio por e-mail.
- Nada muda no conteúdo, nos números ou no layout, só a nitidez do texto no PDF.

**Testes:** `relatorio-fontes.test.js` (fontes embutidas, versão, espera das faces). Mais os demais `*.test.js` da raiz e `functions/push.test.js`.

## Depois de publicar

Recarregar o Hub uma vez (ou fechar e abrir o app). Gerar de novo o PDF do relatório (em Arthur, tocar em “reenviar” e manter a tela ligada até 📧✅). O parágrafo de abertura deve aparecer com as palavras separadas, como na tela.
