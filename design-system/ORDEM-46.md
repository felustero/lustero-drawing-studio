# Ordem 46 · engenharia da 0.5.0-alpha.3

## Base e escopo

A revisão parte de `91b889cd0459a9c17069bfc977af6bfe9565261a` em `development/visual-system-1.0`. Os recursos artísticos ativos continuam sendo os originais do Work confirmados na alpha.2. O Icon System 2.0 aguarda entrega e homologação. A produção permanece na 0.4.0, commit `8883c52dd63f1f19fde1a6da6008d7868a938003`.

## O que entrou nesta revisão

| Área | Implementação |
|---|---|
| Identidade | Lustero Company nos metadados, na abertura, nos créditos da tela Sobre e na documentação atual. A marca DS fornecida aparece no cabeçalho, na abertura e na instalação. A marca institucional original está na tela Sobre. |
| PWA | Favicon de 32 px, Apple Touch Icon de 180 px, PNGs de 192 e 512 px e versão maskable de 512 px. O quadrado da arte maskable mede 284 px e cabe no círculo seguro de raio 204,8 px. A imagem original foi preservada. |
| iPhone | Cabeçalho em uma faixa, com Anular, Refazer, Ajustes e Configurações à mão. Galeria, Exportação, Concentração e Histórico ficam em Mais ações em telas estreitas. Ajustes rápidos acessam espessura, opacidade, estabilização e cor a partir do editor. |
| Área de desenho | Fundo liso por padrão, com pontos opcionais em Configurações → Aparência. As dimensões ficam em Ajuda no layout compacto. Zoom, rotação e gestos continuam disponíveis. Em paisagem, os controles de zoom ficam acessíveis com o inspetor aberto. |
| Configurações | Categorias recolhíveis. Temas abre por padrão. O catálogo de homologação fica na página de capturas, separado do menu comum. |
| Galeria e exportação | Busca que ignora acentos e ordenação persistente por edição ou nome. JPEG com papel e WebP transparente têm qualidade ajustável e validam o MIME retornado pelo navegador. PNG, SVG e .lustero continuam disponíveis. |
| Referência | Controle de opacidade afeta só a prévia flutuante. |

O original `docs/assets/logo-ds-original.jpg` tem SHA-256 `aaca8efc39aa95858de90b01182a9a532594d5c75da85c57860687e2f5014aab`. Os derivados preservam a composição. A vinheta histórica continua no acervo do repositório. A abertura corrente usa o PNG DS e respeita a preferência por movimento reduzido.

## Contrato técnico para a próxima coleção

`docs/art-release.js` é gerado a partir da mesma importação do catálogo. Ele declara a revisão artística, a raiz pública, a resolução canônica, os temas e os hashes dos índices. O editor e o Service Worker usam esses dados. `docs/design-catalog.js` registra os 201 IDs, metadados, tamanhos e associações dos controles. As ferramentas continuam referenciando IDs, sem caminhos da revisão.

O resolvedor escolhe a menor variante que cobre tamanho CSS × DPR e usa a maior disponível quando necessário. Pode receber listas por tema, ID e estado em `catalog.variants[tema][id][estado]`, com registros `{ size, path }` em ordem crescente. Estados usam também CSS e semântica dos botões. A distribuição atual vai de 24 a 192 px. A próxima revisão pode declarar 256 px quando o Work fornecer o arquivo. O importador da coleção seguinte precisa validar seu próprio esquema antes de gerar os metadados.

O carregamento é seletivo. Uma falha de variante tenta o PNG canônico do mesmo símbolo. O glifo provisório já existente, quando disponível, aparece somente depois da falha da arte oficial. O atributo `data-art-fallback` e `iconFallbacks()` registram ID, tema, tamanho e motivo localmente. O download offline verifica em SHA-256 o índice do tema e seus 201 PNGs canônicos antes de marcar a coleção como disponível. O [inventário SHA-256](work-original/PNG-SHA256SUMS) permite conferir as 7.236 variantes da revisão ativa.

Ao receber o Icon System 2.0, confira o manifesto, os 201 IDs × quatro temas, a proveniência, dimensões, transparência e hashes. Gere uma raiz e cache próprios da nova revisão, atualize o shell e valide o acervo no editor antes de disponibilizá-lo. Mantenha os três volumes originais, o refinamento r1 e a alpha.2 para comparação e recuperação.

## Medição em emulação

Chromium, viewport de iPhone 13 com 390 × 664 CSS px e DPR 3. Foram medidos os retângulos do DOM em abertura local, sem inspetor. A altura da área utilizável cresceu 52 CSS px. As quatro trocas de tema da rodada de capturas registraram zero fallbacks. A falha simulada de carregamento em teste separado registrou o fallback e confirmou a troca de volta para o PNG quando a conexão retornou.

| Revisão | Cabeçalho | Área útil da etapa de desenho |
|---|---:|---:|
| 0.5.0-alpha.2 | 100 px | 339 × 519 px |
| 0.5.0-alpha.3 | 48 px | 339 × 571 px |

Os números são de layout emulado. Desempenho em aparelho físico, ensaio de Apple Pencil e aprovação artística continuam pendentes. Também permanecem na fila os demais itens da Ordem 46, incluindo seleção e camadas avançadas, múltiplas referências persistentes, texto, biblioteca com pastas e backups coletivos, personalização de tablet, Drawing Lab e Academy. A animação segue a etapa posterior ao desenho manual.

## Publicação e recuperação

O código-fonte oficial continua no GitHub. O token disponível recebeu HTTP 403 ao criar um repositório separado para GitHub Pages. O pacote estático foi publicado no endereço de homologação existente, em HTTPS público, sem dependência de autenticação ou de APIs do provedor no editor. O mesmo pacote pode ser servido por outro host estático. A publicação usa a árvore `docs/` de `a30aff91a03113f5e75b3c16941984716e433fe4`. A suíte e a reabertura offline no endereço publicado estão registradas no [relatório de validação](VALIDACAO.md).

Os projetos e preferências ficam na origem do navegador. A nova alpha reutiliza a origem da alpha.2. Para mover um projeto entre origens, abra a origem antiga, use **Exportar → Backup editável** e, no destino, **Galeria → Restaurar backup**. As versões .lustero v1 e v2 continuam aceitas. Antes de testar rollback, faça uma cópia dos projetos. A reversão pode republicar a revisão anterior na origem experimental. O Service Worker troca o shell após fechar as outras abas desse endereço.

[Abrir a homologação](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/) · [Capturas](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/index.html) · [Auditoria da arte anterior](AUDITORIA-WORK.md).
