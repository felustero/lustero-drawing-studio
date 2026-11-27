# Retomada do Lustero Drawing Studio

A revisão 0.4.0 partiu de `fd4222abd5ca5d97051f2dabdfe316c354321a56`, a versão 0.3.0 em `main:/docs`. O trabalho funcional foi desenvolvido na branch `release/materials-interface`. O catálogo dos quatro temas, os arquivos oficiais e o pacote de integração ficam no Google Drive, na pasta LUSTERO DRAWING STUDIO — DESIGN SYSTEM.

## Estado funcional

- A. Revisão de 22 pincéis especiais com variantes Legacy. As sete imagens de referência foram verificadas na importação de QR. Somente 13 correspondências IbisPen identificadas foram confirmadas. A comparação dos renderizadores está em **Ajuda → Comparar pincéis especiais**.
- B. Acesso único à biblioteca, busca, categorias, recentes, favoritos, descrições, troca com borracha e tutorial contextual. **Configurações → Modo de trabalho** alterna perfis. O modo concentração continua no cabeçalho.
- C. Gesto opcional para anular com dois dedos, histórico da sessão e ponto de controle persistente na Galeria. A estabilização, as réguas e as formas inteligentes continuam cobertas pela suíte. Ajustes adicionais de traço devem ser medidos em iPhone físico.
- D. Liquefação raster de empurrar com raio e força, disponível em **Objetos e nós → Liquefação**. Aceita seleções e uma etapa de anular por gesto. Refinamento de contorno de seleção, grupos e máscaras de camada ainda estão pendentes.
- E. Filtros raster de cinza, sépia, contraste e inversão, com intensidade, prévia e histórico. A referência flutuante muda de lado e de tamanho e fica apenas na sessão. Personalização completa de painéis e filtros adicionais seguem em aberto.
- F. O pacote artístico contém manifesto, PNGs, tokens, prévia e guia de integração. Os ícones de produção atuais continuam no código. Integre os candidatos do acervo após validação visual. Os 20 arquivos Classic aprovados correspondem a 18 funções. A revisão no dispositivo e a validação visual dos demais símbolos seguem pendentes.

## Validação e arquivos

Use `npm test` com o Chromium do Playwright ou `CHROMIUM_EXECUTABLE` apontando para uma instalação local. Para incluir WebKit, instale o navegador com `npx playwright install webkit` e defina `STUDIO_WEBKIT=1`. `STUDIO_IBIS_SAMPLES` aponta para a pasta com os sete anexos. `STUDIO_PATTERN_PLATES` recebe as imagens do catálogo, das referências e da comparação Legacy. A suíte usa um servidor de teste em subdiretório.

O formato de projeto e a migração do IndexedDB permanecem na mesma versão. Para regredir, use o commit 0.3.0 para restaurar o código e publique com um identificador novo de Service Worker. Preserve os registros de projeto e verifique o cache com janelas fechadas. Os materiais de referência de terceiros ficam fora do repositório.
