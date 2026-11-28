# Integração do Design System no editor

1. Use `01_ICON_SYSTEM/manifesto.json` para resolver os identificadores, o tema, o estado de aprovação e os caminhos. O mapeamento em `mapeamento.json` associa os seletores ativos e os glifos provisórios. Use a associação somente quando a função coincidir.
2. Ligue o tema a um atributo de apresentação, mantendo separadas as preferências de ferramenta, cor do desenho e salvamento. Preserve o fallback vetorial de `docs/icons.js`. O aplicativo atual mantém os glifos provisórios enquanto os candidatos artísticos aguardam validação.
3. Para 24 CSS px, use o arquivo 48 px em 2× ou 72 px em 3×. Para 32 CSS px, use 64 ou 96. PNG é a base. WebP lossless foi exportado quando reduziu o tamanho em pelo menos 12%. Os originais 1254 px ficam fora do caminho de carregamento da interface.
4. Preserve alvos de toque de pelo menos 44 CSS px, teclado, foco visível e o nome acessível do botão. O texto alternativo do ícone decorativo deve ser vazio quando o botão já tem nome acessível. Para seleção, use `aria-pressed` ou `aria-selected`. Para controles desativados, use `disabled`, com aparência coerente e teste por teclado. Compare estados por cor, contorno e posição.
5. Mantenha a marca exatamente como veio em `00_IDENTIDADE_OFICIAL`. Faça uma leitura nas duas densidades do aparelho e uma revisão humana de legibilidade das funções semelhantes antes de substituir glifos ativos.

## Glass no navegador

A proposta usa cores sRGB, gradientes, bordas luminosas e `backdrop-filter`. É uma aproximação web do tratamento translúcido. A base sólida vem primeiro. Use `@supports` para habilitar desfoque em uma camada de painel e limite o desfoque a 10 px. Consulte `06_COMPONENTES/temas.css`.

Ao receber `pointerdown` no canvas, ligue `data-stroking`. Remova em `pointerup`, `pointercancel`, `lostpointercapture` e perda de foco. Mantenha o canvas e a área de pintura opacos. `data-economy` e `data-solid` forçam fundo sólido. Respeite `prefers-reduced-transparency` e disponibilize um controle manual para navegadores que não disponibilizem essa preferência. Com movimento reduzido, retire transformações de interação e transições decorativas. Evite desfoque aninhado e `will-change` persistente durante o desenho.

Alvos de contraste para validação visual são 4,5:1 para texto normal e 3:1 para símbolos e limites necessários de controles. Verifique Classic e Glass sobre o fundo mais claro e o mais escuro permitido. Faça o teste com voz, zoom e navegação por teclado, incluindo foco sobre os temas claro e escuro.

A demonstração mostra barras, abas, galeria, seletores, sliders, camadas, cores, janela flutuante, tutorial e indicador de salvamento. Compare pelo HTML da pasta Componentes. [MDN backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter) · [MDN prefers-reduced-transparency](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-transparency)

O ZIP geral reúne as escalas de 24 a 96 px dos quatro temas. As escalas de 128, 144 e 192 px e os WebP estão nos volumes por tema. Para navegar pelos quatro temas juntos, abra a prévia do ZIP geral.
