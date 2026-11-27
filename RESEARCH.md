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
