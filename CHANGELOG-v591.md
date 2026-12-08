# Courinvest Hub v591

Versão do service worker: `591` (cache `courinvest-v591`). Construída em cima da **v590 publicada** (merge `abe324d`). Não inclui a v586. **Não publicada, nada gravado no Firestore, regras do Firestore sem mudança.**

## Financeiro › Vindi ao vivo (interno): vínculo por nome da Vindi

- `casarCliente` (`vindi-core.js`) passa a ler dois campos opcionais da ficha do cliente:
  - `vindiNomes`: lista com o nome do cliente **como está na Vindi**. Comparação exata depois de normalizar (sem acento, maiúsculas, pontuação).
  - `vindiClienteIds` (opcional): id do cliente na Vindi, para avisos que tragam esse id.
- Ordem do casamento: id da Vindi → e-mail → nome da Vindi (`vindiNomes`) → nome da ficha (regra de sempre). Se duas fichas tiverem o mesmo vínculo, continua **ambíguo** (“mais de uma ficha”).
- Serve para quando o nome na Vindi é diferente do nome da ficha (apelido, grafia do sobrenome): liga o pagamento à ficha certa **sem renomear o cliente**.
- O selo “✓ ficha: …” mostra no texto de ajuda “Casado pela ficha (vínculo)” quando o casamento veio de `vindiNomes`/`vindiClienteIds`.
- Fichas sem esses campos funcionam exatamente como antes.

## Dados (fora deste pacote)

- O vínculo em si é um dado da ficha em `workspaces/main` e **não** vai no código (repositório público). A gravação é um passo separado, com leitura prévia do documento de produção.

## Técnico

- Versão 591 em `CV_VERSAO`, `SW_VERSION`, `?v=` dos scripts e `VERSAO` dos núcleos (benchmarks, evolução, família, Vindi) e nos testes que conferem a versão.
- `vindi-core.test.js`: testes novos com dados inventados para o alias (casa, normalização, ambíguo, id da Vindi, ficha excluída, sem regressão).
