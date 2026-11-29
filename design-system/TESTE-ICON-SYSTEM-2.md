# Teste do Icon System 2.0 · 0.5.0-alpha.4

A candidata `development/icon-system-test-work` parte de `42664391dd0a8bcf481b342f80e7177c399bd7d1`. Avalie a arte no editor antes de decidir sobre sua aprovação.

## Acervo e mapeamento

- Foram integrados os 804 PNGs transparentes de 256 × 256 px. São 201 IDs em cada pasta `05_PNG_CLASSIC`, `06_PNG_GLASS`, `07_PNG_DARK` e `08_PNG_LIGHT`. Os PNGs somam 76,6 MB e são carregados sob demanda. Cada arquivo conserva os bytes do ZIP oficial.
- O ZIP de integração tinha 8.858.941 bytes e SHA-256 `9d2e2e08e5717f45750bffc74021c9e46c584f928d6819fd8b0d32d79d03c2a1`. Os quatro ZIPs de exportação passaram nos [hashes do Work](icon-system-2/SHA256_pacotes.txt). Foram conferidos os nomes e tamanhos das 804 entradas com as quatro pastas do Drive, além das dimensões e dos canais alfa dos arquivos.
- O [manifesto](icon-system-2/Manifesto.json) e o [inventário](icon-system-2/Inventario_804.csv) fornecem nomes, referências e IDs. As referências históricas do Work foram cruzadas com os vínculos funcionais da alpha.3. A interface mantém os papéis de cada botão e a troca de tema usa o mesmo ID em outra pasta. O catálogo reúne todos os IDs, inclusive os planejados.

[Pacote do Work](https://drive.google.com/file/d/12PNVwIS_QkO-6ZQ_oZGF2--D1exsUvRl/view) · [Pasta oficial](https://drive.google.com/drive/folders/1Wxy2Z17aXUzPDaX5jRwvqA5RbhWib4Tb).

## Interface, fallbacks e observações

- O editor carregou os PNGs do tema ativo na barra lateral, cabeçalho, zoom, controles inferiores, Configurações, biblioteca, Camadas e paletas. Também foram conferidos Galeria, Exportação, Ajuda, réguas, Brush Studio, Pattern Studio, Brush Exchange e controles contextuais de seleção e transformação. Os botões de vetores e ações de nó continuam usando seu vínculo funcional.
- A inspeção visual instrumentada passou por 23 estados do editor, com 737 ocorrências de imagens visíveis. Foram verificados 256 × 256 px intrínsecos, tema esperado, `object-fit: contain` e nenhum filtro CSS na imagem. A coleta registrou zero fallbacks e zero erros JavaScript. O [registro por tela](icon-system-2/auditoria-interface.json) lista os arquivos vistos.
- **Arquivos ausentes e telas com fallback na execução normal** Nenhum caso observado. Ao bloquear de propósito `05_PNG_CLASSIC/brush-library.png`, o teste registrou o ID `brush-library`, a barra **Ferramentas de desenho** e o SVG provisório. O PNG retornou quando a conexão voltou.
- **Arte coincidente** `05_PNG_CLASSIC/sun.png` e `05_PNG_CLASSIC/theme-light.png` têm pixels idênticos. Luminosidade HSV e Tema Light continuam com IDs, rótulos e ações próprios. A coincidência veio da entrega do Work.
- **Layout** Foram mantidos os tamanhos CSS anteriores, os alvos de toque e a proporção quadrada. O navegador escala os PNGs nos botões. A marca DS e a identidade Lustero Company seguem as da alpha.3.

## Validação e acesso

**28 testes passaram** em 99,5 s, com Chromium e um cenário WebKit com viewport de iPhone. A suíte cobriu troca de tema sem perder traços, reabertura offline, cache de tema, formas, gestos, camadas e exportações. Um teste adicional confirmou o PNG `bezier.png` no botão Editar caminho e sua habilitação após dois nós.

A versão publicada em 29/11/2026 usa a árvore `docs/` de `e41a2bc2d4caf43ea495e9a86cea63066b971fa1`. O editor, o manifesto, o Service Worker, a página de capturas e um PNG de cada tema responderam HTTPS 200 sem sessão e coincidiram com os arquivos da árvore. No endereço publicado, o WebKit com viewport de iPhone alternou entre os quatro temas e reabriu offline com os mesmos 6.394 pixels do desenho salvo após o corte da conexão. O teste em um iPhone físico segue pendente.

Use **Configurações → Temas** no editor. As capturas incluem quatro temas no iPhone emulado, quatro no desktop e as telas de Configurações, biblioteca e camadas.

[Editor 0.5.0-alpha.4](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Capturas](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/homologacao/) · [Comparação com a alpha.3](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/).

A candidata tem origem própria. Para levar um projeto, exporte o **Backup editável** no endereço original e use **Galeria → Restaurar backup** no destino. A produção segue em 0.4.0 e a alpha.3 mantém seu endereço e branch. A aprovação artística continua pendente.
