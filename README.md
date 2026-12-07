# Lustero Drawing Studio

PWA da Lustero Company para desenho manual. A versão 0.4.0 revisa os pincéis especiais e organiza os controles do Brush & Pattern Studio. Funciona em HTTPS no [GitHub Pages](https://felustero.github.io/lustero-drawing-studio/).

## Candidata atual · 0.5.0-alpha.9

No celular, o dock inferior abre pincéis, cor, camadas e ferramentas contextuais. Em telas maiores, pincéis e camadas podem ficar abertos juntos. **Assistência de desenho** reúne estabilização, correção de formas e curvas e dinâmica de tinta. Com a correção de formas em **Automático**, solte o traço para regularizar uma forma compatível. Anule para recuperar a pincelada original. [Abrir candidata](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Relatório e capturas](ORDEM-54.md)

## Histórico · 0.5.0-alpha.8

A expansão adiciona 48 PNGs oficiais do Work, totalizando 213 identificadores em Classic, Glass, Dark e Light. Onze funções usam as novas artes no editor. A candidata também oferece substituição de imagem em camada editável e a primeira versão do papel Vintage Finish. [Abrir candidata](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Relatório e homologação da Ordem 51](ORDEM-51.md)

## Histórico · candidata de desenho 0.5.0-alpha.5

Em **Camadas → + → Importar imagem**, selecione uma foto ou arquivo e escolha **Camada**, **Referência** ou **Guia**. Arraste na prévia, ajuste escala, rotação ou espelhamento e confirme. Use **Editar camada → Posicionar imagem** para ajustar de novo. Desbloqueie referências e guias antes de reposicioná-los. A opção **Galeria → Novo a partir de imagem** cria um documento com as dimensões da imagem normalizada.

O guia aparece durante o trabalho e fica fora da exportação da arte. A referência participa da composição enquanto estiver visível. O backup editável guarda a origem e o posicionamento de ambas. [Candidata em HTTPS](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Auditoria e entrega da Ordem 48](ORDEM-48.md).

## Teste visual do Icon System 2.0 · 0.5.0-alpha.4

A branch `development/icon-system-test-work` aplica os 804 PNGs de 256 px do Work em Classic, Glass, Dark e Light. Abra **Configurações → Temas** para trocar de coleção. Para testar localmente, execute `npm run preview` e abra `http://localhost:3000/`.

[Relatório da candidata](design-system/TESTE-ICON-SYSTEM-2.md) · [Ordem 46 e recuperação da alpha.3](design-system/ORDEM-46.md).

## Desenhar

- Abra **Biblioteca de pincéis** na barra lateral. Escolha uma categoria ou filtre por pesquisa, Favoritos, Recentes ou Personalizados. A biblioteca tem 125 presets, incluindo 22 variantes Legacy, com amostras renderizadas pelo motor. A estrela favorita. **Editar pincel** ajusta a ponta, suavização, dureza, tamanho, inclinação, velocidade, opacidade, fluxo, espaçamento, granulação e dispersão. Alterações em presets de fábrica são salvas como novos pincéis. [Prancha de 25 amostras](examples/prancha-pinceis-0.2.webp)
- Em **Cor**, toque na roda de matiz e no quadrado de saturação e luminosidade, ou use HEX, RGB e HSV. O alfa é independente da opacidade do pincel. Ajuste as cores primária e secundária, troque com as setas ou com **X**, use o conta-gotas ou pinte um gradiente entre elas. Gerencie paletas JSON e salve cores favoritas. As oito paletas iniciais incluem tons de pele, pastéis, cinema vintage e Technicolor.
- Em **Formas**, selecione a geometria e arraste na tela. Na opção **Caneta Bézier**, toque para adicionar nós e arraste para definir a tangente. Em **Ajustar**, controle posição, dimensões, rotação, contorno, preenchimento e fechamento. Arraste as alças para redimensionar, girar ou mover nós e tangentes. Em **Objetos e nós**, toque numa forma salva para voltar a editar. **SVG vetorial** exporta os objetos das camadas visíveis.
- Para reconhecer formas livres, habilite a correção em **Formas** ou **Configurações**. Selecione um pincel, desenhe e mantenha o dedo parado por aproximadamente meio segundo. Ajuste a geometria e toque em **Aplicar**. A correção trabalha com os pontos do gesto e permanece desligada por padrão.
- Em **Réguas e guias**, escolha uma régua, ajuste sua posição e toque em **Concluir régua**. Ao iniciar perto da guia, o traço adere à linha ou à elipse. A guia de simetria espelha a pintura. O **Rubber Hose Drawing Lab** tem modelos originais de construção. Os guias permanecem visíveis apenas no editor.
- **Seleção** oferece retângulo, elipse, laço, varinha mágica e seleção por cor. **Editar seleção** copia para a área de transferência interna, recorta, inverte, cola e transforma por posição, escala ou rotação. Escala negativa espelha. **Balde** pode amostrar a composição das camadas, ajustar tolerância e fechar pequenas lacunas horizontais ou verticais de até 8 px.
- **Camadas** permite editar o nome, a opacidade, o modo de mesclagem, o bloqueio e a visibilidade. Camadas raster têm bloqueio alfa e podem ser mescladas com a camada normal imediatamente abaixo. Na candidata, **Rasterizar imagem** converte uma camada de imagem em pixels para pintura direta e **Rasterizar objetos** faz o mesmo com uma camada vetorial.
- Um dedo desenha e dois movem, ampliam ou giram. Toque no percentual de zoom para reenquadrar. Em Configurações, escolha entre interface destra e canhota. Use o botão de quatro cantos para entrar no modo de concentração. No desktop, a roda amplia e Espaço permite arrastar o papel.

- Nas configurações, ative **Anular com toque de dois dedos**. Um toque breve parado anula a última edição. Pinça e rotação continuam disponíveis. O perfil iniciante reduz os controles expostos.
- Em **Objetos e nós → Liquefação**, arraste para empurrar pixels. O raio e a força podem ser ajustados e a deformação respeita a seleção ativa. Em **Editar camada → Filtros da camada**, escolha cinza, sépia, contraste ou inversão e veja a prévia. Use **Referência flutuante** no painel **Camadas** para consultar uma imagem sem incorporá-la à arte.

## Brush & Pattern Studio

- Abra **Biblioteca de pincéis**, pesquise por nome ou filtre por categoria. As novas famílias incluem estrelas, metal, aquarela, fogo, spray, texturas orgânicas, materiais, padrões e Rubber Hose 1930. O botão de exportar ao lado de **Editar pincel** gera a prancha pelo motor de desenho. [Prancha das referências](examples/prancha-referencias-0.3.webp) · [Catálogo completo](examples/catalogo-pinceis-0.3.webp)
- Em **Editar pincel**, desenhe na mesa de teste antes de salvar. Ajuste material, fluxo, rotação, partículas ou pigmento. Use **Ponta PNG**, **Ponta PNG alternada** e **Textura de papel PNG** para incorporar seus recursos. Pincéis de fábrica podem ser duplicados.
- Em **Pattern Studio**, configure retículas, hachuras, pontilhismo, xadrez, papel, tecido ou uma imagem PNG repetível. Aplique em camada editável, limite a pintura à seleção ou salve um padrão procedural como pincel. Reabra os parâmetros pelo menu da camada. A seleção funciona como máscara da camada de padrão.
- Em uma forma ou caminho, escolha **Ajustar → Contorno → Contorno decorativo**. Ajuste escala, alternância, espaçamento e orientação. O contorno continua editável e acompanha a exportação SVG.
- Em **Brush Exchange**, escolha um arquivo, uma imagem QR ou a câmera. A prévia indica a recriação disponível para os 14 equivalentes IbisPen verificados. QR nativo, `.lustbrush` e ZIP compartilham os pincéis da Lustero. [Formato aberto](BRUSH-FORMAT.md)

As texturas e pigmentos são simulados. Em **Ajuda → Comparar pincéis especiais**, exporte amostras da revisão ao lado das versões Legacy. Presets IbisPen sem correspondência são identificados como desconhecidos. A câmera foi testada em navegador com vídeo simulado. A resposta do traço e a câmera física no iPhone precisam de ensaio no aparelho.

## Instalar no iPhone

Abra [o estúdio no Safari](https://felustero.github.io/lustero-drawing-studio/). Toque em **Compartilhar → Adicionar à Tela de Início**, ative **Abrir como App da Web** se aparecer e toque em **Adicionar**. Abra pelo ícone enquanto estiver online para carregar os recursos. Para receber uma atualização, feche as janelas do estúdio depois que o desenho for salvo e abra o app novamente. [Manual da Apple](https://support.apple.com/pt-br/guide/iphone/iphea86e5236/ios)

Os projetos são gravados no IndexedDB neste dispositivo. A cópia instalada pode ter armazenamento próprio. Exporte um **Backup editável** e restaure pela **Galeria** para transferir um projeto. Guarde a cópia no app Arquivos. O histórico de desfazer fica na sessão aberta. Em **Histórico → Salvar ponto de controle**, crie uma cópia editável na Galeria. No iPhone, abra o histórico pelo menu **Ajuda**.

## Desenvolvimento

Rode `python3 -m http.server 8000 --directory docs` e abra `http://localhost:8000/`. O editor é estático. As bibliotecas locais de QR e ZIP acompanham a PWA. O uso não exige build, CDN, conta ou backend. No desenvolvimento, use `npm install`, `npx playwright install chromium` e `npm test`. Para usar um Chromium existente, execute `CHROMIUM_EXECUTABLE=/caminho/para/chromium npm test`. Defina `STUDIO_BRUSH_SHEET=/caminho/prancha.png` para salvar a prancha durante os testes.

A origem do GitHub Pages é `main:/docs`. Incremente a versão em `docs/sw.js` quando atualizar arquivos que fazem parte do cache. O Service Worker mantém a versão em uso até a última janela controlada ser fechada. A [0.1.0](https://github.com/felustero/lustero-drawing-studio/tree/06184b341bb3b6ec9e756ffd3ff09d0c4a583ab7) e a [0.2.0 aprovada](https://github.com/felustero/lustero-drawing-studio/tree/4edb9b270e957d830aab177ca5b7366e8a259c62) estão preservadas para recuperação e comparação.

## Formato de projeto

Um `.lustero` é JSON UTF-8. Os campos principais são `format` (sempre `lustero-drawing-studio`), `version`, `id`, `name`, `updated` (milissegundos desde a época Unix), `width`, `height`, `activeId`, `guide` opcional e `layers`. As camadas são registradas do fundo à frente. Cada item mantém `id`, `name`, `visible`, `locked`, `opacity` (0–1) e `png` com Base64 nas dimensões do projeto. O IndexedDB da v2 guarda os bytes do PNG em ArrayBuffer. Registros v1 com Blob continuam legíveis.

A revisão 0.3.0 mantém o formato 2 e acrescenta `pattern` opcional por camada e `decoration` opcional por objeto. As camadas de padrão incluem um PNG renderizado para leitura em versões antigas. Em registros anteriores, esses campos não existem. Na versão 2, `blend` é a operação Canvas usada para mesclar, `alphaLock` indica bloqueio de transparência e `objects`, quando presente, define uma camada vetorial. Cada objeto tem `id`, `kind`, `x`, `y`, `rx`, `ry`, `angle` em radianos, `width`, `stroke`, `fill` ou `null` e `closed`. Caminhos usam nós normalizados em `nodes`, com coordenadas e tangentes relativas. As paletas usam `{ "format": "lustero-palettes", "version": 1, "palettes": [{ "name": "Minha paleta", "colors": ["#8D267A", "#F5E4C6"] }] }`.

Projetos e backups v1 abrem como raster com as camadas originais. O editor grava v2 após novas alterações. A versão 0.1.0 só lê v1.

Na alpha.5, a propriedade opcional `imagePlacement` da camada v2 contém `source` (PNG Base64 normalizado), `role` (`layer`, `reference`, `guide`), `x` e `y` em pixels do documento, `scale` proporcional (1 = 100%), `angle` em graus e `flipX`/`flipY` booleanos. A camada conserva o PNG transformado para leitura raster nas versões anteriores. Exporte uma cópia antes de editar em uma versão antiga, que ignora os metadados de posicionamento e pode incluir um guia na composição. O banco e seu esquema permanecem na mesma versão.

## Limites da revisão

A tela tem até 1.600 px por lado e 12 camadas. A revisão inclui uma guia ativa por projeto. A aquarela usa carimbos granulados e acumulação de pigmento. O esfumador translada e mistura pixels da camada ativa. O histórico retém até 45 ações ou aproximadamente 44 MiB de diferenças.

As próximas prioridades são calibrar a resposta em iPhone físico, ampliar casos de reconhecimento, desenvolver refinamento de borda da seleção e concluir grupos, máscaras e operações booleanas entre objetos. O módulo de animação fica após a validação da experiência de desenho.

[Referências e decisões técnicas](RESEARCH.md) · [Registro de retomada](RETOMADA.md)
