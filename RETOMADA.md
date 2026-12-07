# Retomada do Lustero Drawing Studio

A revisão 0.4.0 partiu de `fd4222abd5ca5d97051f2dabdfe316c354321a56`, a versão 0.3.0 em `main:/docs`. O trabalho funcional foi desenvolvido na branch `release/materials-interface`. O catálogo dos quatro temas, os arquivos oficiais e o pacote de integração ficam no Google Drive, na pasta LUSTERO DRAWING STUDIO — DESIGN SYSTEM.

## Ordem 54 · interface da 0.5.0-alpha.9

A branch `development/interface-ordem-54` parte da alpha.8. Traz dock inferior para celulares, dock vertical e painéis independentes para telas maiores, além de assistência de desenho acessível no editor. Smart Shape usa retenção com tolerância a pequenos movimentos ou correção ao finalizar, com Anular preservando o traço livre. Vidro neutro no tema Glass e artes atuais mantidas até a entrega do Work. [Relatório e homologação](ORDEM-54.md)

## Ordem 51 · candidata 0.5.0-alpha.8

A branch `development/icon-system-expansion-51` parte da alpha.7 e integra 48 PNGs oficiais do Work. O manifesto lista 213 IDs e 852 PNGs. Onze IDs novos estão no editor. `select-feather` aguarda a transição gradual de alfa. A candidata acrescenta substituição de imagem com histórico e papel Vintage Finish opcional. Os 53 testes passaram. Siga pelo feathering, acabamento não destrutivo ou homologação no Safari físico. [Relatório, manifesto e capturas](ORDEM-51.md)

## Ordem 50 · Dynamic Ink

A alpha.7 estende a arte-final com perfis de pressão e espessura, afilamento, curvas Bézier com largura variável, guias adicionais e oito paletas. [Relatório e homologação](ORDEM-50.md)

## Ordem 49 · Arte-final

A candidata 0.5.0-alpha.6 entrega Smart Stroke, Smart Shape, Smart Curve, recortes, máscaras de camada, grupos e seleção múltipla. Inclui balde por referência, transformação por alças e borracha da ponta ativa. A branch `development/arte-final-49` foi publicada no endereço experimental após 42 testes. [Relatório e roteiro no iPhone](ORDEM-49.md)

## Ordem 48

`development/editor-profissional-48` parte de `a83fee38`, a alpha.4 com os PNGs oficiais do Icon System 2.0. A alpha.5 evolui o fluxo essencial de desenho com importação, posicionamento, recuperação de imagens e criação de documentos a partir de arquivo. O registro da etapa, a matriz das 26 seções e o roteiro físico estão no [relatório da Ordem 48](ORDEM-48.md).

## Histórico · Ordem 46

A alpha.3 concentra a engenharia do editor e mantém a arte original provisória. Consulte a implementação, o contrato artístico, a publicação e a fila restante. O Marco I segue pendente enquanto o Work prepara o Icon System 2.0. [Ordem 46](design-system/ORDEM-46.md).

## Histórico · candidata visual após a 0.4.0

`development/visual-system-1.0` parte do commit publicado `8883c52dd63f1f19fde1a6da6008d7868a938003`. A produção permanece na revisão 0.4.0. A candidata 0.5.0-alpha.2 integra os três volumes originais do Work, seleção por tema sem recarga, prévia navegável, cache por tema, avanço pontual de seleção e novos ajustes em Camadas. O marco segue sujeito a aprovação conjunta e validação física.

**Ponto de retomada** O endereço HTTPS privado mantém o armazenamento por origem. A alpha.2 substitui a arte consolidada r1 pelos PNGs dos volumes originais, com o refinamento separado. [Auditoria dos originais](design-system/AUDITORIA-WORK.md). Aguarde a avaliação visual do proprietário antes de abrir o próximo marco.

[Homologação no Safari](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/) · [Comparação dos quatro temas](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/index.html).

[Candidata, matriz e roteiro físico](design-system/CANDIDATA.md) · [Relatório de regressão e medição](design-system/VALIDACAO.md)

## Base 0.4.0

- A. Revisão de 22 pincéis especiais com variantes Legacy. As sete imagens de referência foram verificadas na importação de QR. Os 14 equivalentes IbisPen das sete referências foram confirmados. A comparação dos renderizadores está em **Ajuda → Comparar pincéis especiais**.
- B. Acesso único à biblioteca, busca, categorias, recentes, favoritos, descrições, troca com borracha e tutorial contextual. **Configurações → Modo de trabalho** alterna perfis. O modo concentração continua no cabeçalho.
- C. Gesto opcional para anular com dois dedos, histórico da sessão e ponto de controle persistente na Galeria. A estabilização, as réguas e as formas inteligentes continuam cobertas pela suíte. Ajustes adicionais de traço devem ser medidos em iPhone físico.
- D. Liquefação raster de empurrar com raio e força, disponível em **Objetos e nós → Liquefação**. Aceita seleções e uma etapa de anular por gesto. Refinamento de contorno de seleção, grupos e máscaras de camada ainda estão pendentes.
- E. Filtros raster de cinza, sépia, contraste e inversão, com intensidade, prévia e histórico. A referência flutuante muda de lado e de tamanho e fica apenas na sessão. Personalização completa de painéis e filtros adicionais seguem em aberto.
- F. O pacote artístico contém manifesto, PNGs, tokens, prévia e guia de integração. Os ícones de produção atuais continuam no código. Integre os candidatos do acervo após validação visual. Os 20 arquivos Classic aprovados correspondem a 18 funções. A revisão no dispositivo e a validação visual dos demais símbolos seguem pendentes.

## Validação e arquivos

Use `npm test` com o Chromium do Playwright ou `CHROMIUM_EXECUTABLE` apontando para uma instalação local. Para incluir WebKit, instale o navegador com `npx playwright install webkit` e defina `STUDIO_WEBKIT=1`. `STUDIO_IBIS_SAMPLES` aponta para a pasta com os sete anexos. `STUDIO_PATTERN_PLATES` recebe as imagens do catálogo, das referências e da comparação Legacy. A suíte usa um servidor de teste em subdiretório.

O formato de projeto e a migração do IndexedDB permanecem na mesma versão. Para regredir, use o commit 0.3.0 para restaurar o código e publique com um identificador novo de Service Worker. Preserve os registros de projeto e verifique o cache com janelas fechadas. Os materiais de referência de terceiros ficam fora do repositório.
