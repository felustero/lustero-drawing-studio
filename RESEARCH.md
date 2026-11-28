# Referências da reformulação 0.2.0

| Referência | Decisão aplicada |
| --- | --- |
| ibisPaint | O painel registra cores realmente usadas e oferece uma régua elíptica posicionável. O traço só começa a aderir quando toca perto da guia. [Cor](https://ibispaint.com/lecture/index.jsp?no=11) · [Régua elíptica](https://ibispaint.com/lecture/index.jsp?no=45) · [Parâmetros de pincel](https://ibispaint.com/lecture/index.jsp?no=118) |
| Procreate e Procreate Pocket | O gesto de manter o dedo parado termina a amostra livre e abre uma geometria editável. A biblioteca distingue ponta, grão, dinâmica e espaçamento e mostra a amostra antes da seleção. [QuickShape](https://help.procreate.com/pocket/handbook/guides/quickshape) · [Brush Studio](https://help.procreate.com/procreate/handbook/brushes/brush-studio-settings) |
| CorelDRAW | Formas, seleção de objetos e edição de nós têm operações próprias. O contorno e o preenchimento são propriedades separadas. [Toolbox](https://product.corel.com/help/CorelDRAW/Documentation-Windows/CorelDRAW-en/CorelDRAW-Toolbox.html) |
| Clip Studio Paint | Camadas de objetos armazenam geometria editável e podem ser rasterizadas explicitamente. [Camadas vetoriais](https://help.clip-studio.com/en-us/manual_en/180_layers/Vector_layers.htm) |
| Adobe Fresco | O painel separa seleção de presets dos ajustes rápidos e distingue gradação, ponta pixelada e composição. [Visão geral dos pincéis](https://helpx.adobe.com/fresco/desktop/draw-paint-animate-and-share/brushes.html) |
| Krita | O motor gera pontas reutilizáveis, carimba por distância, separa fluxo de opacidade e usa a camada ativa como fonte do esfumador. [Pixel Brush](https://docs.krita.org/en/reference_manual/brushes/brush_engines/pixel_brush_engine.html) · [Color Smudge](https://docs.krita.org/en/reference_manual/brushes/brush_engines/color_smudge_engine.html) · [Código Krita](https://github.com/KDE/krita/blob/master/libs/brush/kis_brush.h) |
| Inkscape | As alças de Bézier e a conversão em caminho ficam disponíveis depois da criação. O SVG usa o mesmo caminho que o Canvas. [Edição de nós](https://inkscape-manuals.readthedocs.io/en/latest/objects-to-paths.html) |

## Bibliotecas examinadas

Tamanhos abaixo medidos nos arquivos JavaScript de distribuição indicados, sem mapas de código. A coluna de custo descreve o efeito arquitetural previsto. Nenhuma biblioteca externa foi incorporada na 0.2.0.

| Distribuição medida | Licença | JS bruto / gzip | Custo e adequação |
| --- | --- | ---: | --- |
| perfect-freehand 1.2.2 ESM | MIT | 3,8 / 1,8 kB | Produz polígonos de contorno, com pressão opcional. Útil para um futuro pincel vetorial de uma só silhueta. O carimbo raster é necessário para fluxo, grão, aquarela e esfumador. [Código](https://github.com/steveruizok/perfect-freehand) |
| Paper.js 0.12.18 core minificado | MIT | 208 / 70 kB | Caminhos, interseções e operações booleanas. Adequado para avaliar quando combinar formas se tornar requisito desta versão de trabalho. [Path](https://paperjs.org/reference/path/) |
| Fabric.js 6.9.0 bundle minificado | MIT | 316 / 94 kB | Objeto, seleção e transformação prontos. Integrá-lo exigiria adaptar a composição e a seleção ao modelo de cena do Fabric. [Código](https://github.com/fabricjs/fabric.js) |
| Konva.js 10.2.0 bundle minificado | MIT | 185 / 55 kB | Nós, transformações e captura de eventos. Suas superfícies de cena e de hit test acrescentariam memória ao compositor raster existente. [Código](https://github.com/konvajs/konva) |
| OpenCV.js 4.11.0 | Apache 2.0 | 11,39 / 3,86 MB | O arquivo avaliado inclui a carga necessária para várias operações de visão e aumenta o custo de cache e inicialização. O gesto já fornece pontos ordenados, sem exigir reconhecimento de imagem. [Documentação JS](https://docs.opencv.org/4.x/d5/d10/tutorial_js_root.html) · [Licença](https://github.com/opencv/opencv/blob/4.x/LICENSE) |

A arquitetura usa Canvas 2D, Path2D, SVG e Pointer Events. A correção reamostra o gesto por distância percorrida, compara ajuste de elipse e simplifica vértices para reconhecer polígonos. A suavização do traço é incremental. O compositor reaproveita as superfícies de preview e atualiza a região afetada. Nenhuma medição de latência em Safari físico foi feita nesta revisão.

# Brush & Pattern Studio 0.3.0

## Sete referências visuais

| Imagem | Característica observada | Tratamento no motor |
| --- | --- | --- |
| 1 | Traço vinho que afina, cerdas falhadas e Kawaii com névoa ou grão evidente | Pontas com pigmentação e grão procedural, escurecimento no centro, acúmulo por carimbo e variação pela velocidade |
| 2 | Reflexo claro sobre uma faixa escura que acompanha a curvatura | Tiras entre seções transversais orientadas pelo caminho, com perfis diferentes de reflexo, sombra e luz de borda |
| 3 | Papel visível, bordas irregulares e pigmento mais denso nas sobreposições | Ruído em várias escalas e fibras, margem com sedimento e passagem translúcida sobre a tinta anterior |
| 4 | Núcleo escuro, halo suave, partículas dispersas e tinta que desce | Deposição radial para a névoa, máscara de partículas e gotas com direção vertical no documento |
| 5 | Fire 01 largo e recortado, Fire 02 arredondado e curvo, Fire 03 alongado | Contornos vetoriais originais com halo, miolo quente, variação entre carimbos e orientação direcional no Fire 03 |
| 6 | Placas pigmentadas cortadas por uma rede clara de fendas | Células procedurais recortadas por distância às bordas, grão concentrado e fissuras transparentes |
| 7 | Estrelas de quatro pontas com alternância e rotação acompanhando o caminho | Alocação por distância do percurso, com tamanho alternado. Caminhos fechados recalculam o passo para evitar duplicação na emenda |

As amostras de demonstração saem do motor de pintura e usam formas originais. O objetivo das equivalências é reproduzir os comportamentos visuais observáveis. As pontas, curvas de velocidade e perfis de cor têm calibração própria.

## IbisPen e intercâmbio

Os 14 códigos distintos dos sete anexos foram lidos independentemente com ZXing-C++ e novamente pela importação do app. As cargas binárias começam com `IPBZ`. O manual descreve exportação e importação dentro do ibisPaint e não fornece um esquema de parâmetros para conversão geral. O Lustero usa a impressão SHA-256 de cada código confirmado para apresentar a recriação original correspondente. Códigos desconhecidos com essa assinatura aparecem como IbisPen sem equivalente identificado. As imagens e cargas originais ficam fora do repositório. [Manual oficial do ibisPaint](https://ibispaint.com/lecture/index.jsp?no=137)

O leitor jsQR (Apache 2.0) lê bytes no navegador. A detecção de regiões permite separar vários códigos de um mesmo painel. O qrcode-generator (MIT) gera QR nativo, e fflate (MIT) lê e escreve os pacotes ZIP. Os três arquivos locais entram no cache offline e são carregados pela interface de compartilhamento quando usados. [jsQR](https://github.com/cozmo/jsQR) · [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) · [fflate](https://github.com/101arrowz/fflate)

## Motores abertos e histórico

O MyPaint separa eventos de entrada, espaçamento e composição de carimbos. O Krita separa pontas, textura e parâmetros do preset. O motor do Lustero retém essa separação no Canvas 2D, com um atlas limitado de pontas, descarte de áreas fora da tela e atualização só da região afetada durante o traço. O libmypaint é uma biblioteca ISC em C. Adotá-la no navegador incluiria uma integração WebAssembly e uma tradução do modelo de superfície, enquanto os materiais desta entrega usam recursos específicos já disponíveis em Canvas. [libmypaint](https://github.com/mypaint/libmypaint) · [Krita Brush Tips](https://docs.krita.org/en/reference_manual/brushes/brush_settings/brush_tips.html)

Pontas PNG preservam uma máscara intercambiável, com controle de textura e dinâmica em campos separados. GBR e GIH são alternativas abertas citadas pelo Krita. Presets MyPaint, GBR, GIH e ABR ainda aguardam importadores e testes com arquivos licenciados. [Recursos de pincel do Krita](https://docs.krita.org/en/reference_manual/resource_management/resource_brushtips.html) · [Licenciamento dos pincéis MyPaint](https://github.com/mypaint/mypaint-brushes)

Para a coleção Rubber Hose 1930, as linhas da tinta cel foram inspiradas na legibilidade do contorno em acetato, as texturas de impressão em retículas de pontos, e as variantes de ponta na flexibilidade do traço desenhado à mão. Os nomes identificam presets originais; a coleção não reproduz arte ou personagens de estúdio. [Fleischer Studios](https://fleischerstudios.com/inkwell) · [Acetato de animação na Library of Congress](https://www.loc.gov/pictures/item/2001698003/) · [Retícula fotomecânica](https://www.loc.gov/pictures/item/tgm004832/)

## Revisão de materiais 0.4.0

O motor mantém a amostragem da trajetória em unidades do desenho. Usa gradientes transversais à tangente para cromo e sangue úmido, uma faixa térmica contínua para fogo, distribuição radial de partículas para spray, granulação fixa em coordenadas do papel para aquarela e uma máscara de fissuras celulares ramificadas para a textura rachada. As famílias têm renderizadores próprios. Os swatches são produzidos pelo mesmo código usado na tela. As variações anteriores ficam em Legacy.

O catálogo de parâmetros do [libmypaint](https://github.com/mypaint/libmypaint/blob/master/brushsettings.json) ajudou a separar espaçamento da ponta, velocidade e fluxo. A documentação sobre o [motor de pincel pixelado do Krita](https://docs.krita.org/en/reference_manual/brushes/brush_engines/pixel_brush_engine.html) e o [motor de mistura](https://docs.krita.org/en/reference_manual/brushes/brush_engines/color_smudge_engine.html) orientou a distinção entre deposição, opacidade e amostragem. A implementação desta versão é própria, usa Canvas 2D e roda localmente. O protótipo Glass usa [backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter) como melhoria progressiva, com fundo opaco alternativo, redução de movimento e transparência e suspensão do desfoque durante o gesto.
