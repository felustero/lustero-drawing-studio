# Lustero Drawing Studio

Editor raster de desenho manual da Lustero Entertainment. A entrega inicial 0.1.0 corresponde à Etapa 1 do projeto.

- Esboço, lápis, caneta, tinta, cobertura, borracha e conta-gotas. Siga o movimento do dedo com estabilização ajustável. O pincel Tinta varia de espessura com a velocidade. Em Configurações é possível estender esse comportamento aos outros pincéis de desenho e ativar o cursor deslocado.
- Um dedo desenha. Dois dedos movimentam, ampliam e giram a tela. Solte os dois antes de voltar a desenhar. Toque na porcentagem de zoom para reenquadrar. No desktop, use a roda para ampliar e segure Espaço para arrastar.
- Até 12 camadas por projeto. Crie, renomeie, duplique, reorganize, oculte e bloqueie camadas. A importação de PNG, JPEG e WebP insere uma referência bloqueada, com 55% de opacidade, abaixo da camada ativa.
- Salvamento local automático, galeria, PNG com ou sem fundo e backup editável individual. Exporte um backup pela opção **Exportar → Backup editável** e restaure pela opção **Galeria → Restaurar backup**. A restauração cria uma cópia. Guarde arquivos importantes no app Arquivos.
- Tema claro e escuro, vinheta oficial com opção de pular e suporte à preferência por movimento reduzido.

## Instalar no iPhone

Quando a publicação estiver ativa, abra [o estúdio no Safari](https://felustero.github.io/lustero-drawing-studio/). Toque em **Compartilhar → Adicionar à Tela de Início**, ative **Abrir como App da Web** se aparecer e toque em **Adicionar**. Abra pelo ícone enquanto estiver online para carregar os recursos. Para receber uma atualização, feche as janelas do estúdio depois que o desenho for salvo e abra o app novamente. [Manual da Apple](https://support.apple.com/pt-br/guide/iphone/iphea86e5236/ios)

A cópia instalada pode ter armazenamento próprio. Exporte um backup no Safari para transferir um projeto se ele não aparecer na versão instalada. O armazenamento fica no dispositivo e pode ser removido pelo sistema. O histórico de desfazer não é persistido.

## Desenvolvimento e publicação

Rode `python3 -m http.server 8000 --directory docs` e abra `http://localhost:8000/`. O editor não precisa de build, CDN, conta ou backend. Para rodar os testes, instale o Playwright com `npm install`, baixe Chromium com `npx playwright install chromium` e execute `npm test`. É possível usar um Chromium existente com `CHROMIUM_EXECUTABLE=/caminho/para/chromium npm test`.

A origem de publicação do GitHub Pages pode ser a pasta `/docs` da branch `main`. O manifesto, o Service Worker e o app usam URLs relativas para funcionar no subdiretório. O Service Worker serve uma versão consistente até a última janela controlada ser fechada. Incremente `VERSION` em `docs/sw.js` ao alterar arquivos em cache. [GitHub Pages](https://docs.github.com/pt/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Formato editável v1

Um arquivo `.lustero` é um JSON UTF-8. Os campos de projeto são `format` (sempre `lustero-drawing-studio`), `version` (1), `id`, `name`, `updated` (milissegundos desde a época Unix), `width`, `height`, `activeId` e `layers`. A lista de camadas vai do fundo à frente. Cada item contém `id`, `name`, `visible`, `locked`, `opacity` (0–1) e `png` (URL de dados PNG em Base64, com as dimensões do projeto). No IndexedDB, `png` é um Blob. Preferências do editor ficam separadas em armazenamento local.

A tela tem entre 64 e 1.600 px por lado. O editor guarda diferenças de pixels por traço e limita o histórico a 45 ações ou aproximadamente 44 MiB. Seleções, vetores, simetria, máscaras, academia e animação ficam para as etapas seguintes. As primeiras prioridades são testar latência e memória no Safari físico e em seguida implementar curvas Bézier e seleções.

## Referências

- O filtro ajustável e a interpolação quadrática atendem ao desenho manual com baixa latência. Os Pointer Events agrupados são aproveitados quando oferecidos pelo navegador. [W3C Pointer Events](https://www.w3.org/TR/pointerevents/) · [Procreate Brush Studio](https://help.procreate.com/procreate/handbook/brushes/brush-studio-settings) · [Estabilizador do ibisPaint](https://ibispaint.com/lecture/index.jsp?no=50)
- Perfect Freehand (MIT) foi avaliado para pincéis de contorno. A Etapa 1 usa Canvas 2D e atualiza a região afetada, com opacidade e borracha compostas em uma camada temporária. [Perfect Freehand](https://github.com/steveruizok/perfect-freehand)
- As fontes históricas orientam as próximas guias de elasticidade, formas simples e poses. [Fleischer Studios](https://fleischerstudios.com/inkwell) · [Library of Congress](https://www.loc.gov/collections/origins-of-american-animation/articles-and-essays/notes-on-the-origins-of-american-animation-1900-1921/)
- Os ícones e a vinheta vieram do kit oficial da Lustero Entertainment. O símbolo do cabeçalho e a arte da seção Sobre são versões redimensionadas dos originais.
