# Auditoria dos ícones originais do Work

## Procedência

Os três volumes foram baixados da pasta oficial e extraídos em um único diretório `LUSTERO_DESIGN_SYSTEM/`, mantendo as 12 pastas e os 9.733 arquivos únicos. O catálogo HTML original foi baixado separadamente. Os quatro tamanhos foram conferidos com os metadados do Drive.

| Arquivo | Bytes | SHA-256 |
|---|---:|---|
| [Parte 01](https://drive.google.com/file/d/1OnRAPWkn_pY1s13AJm20j9zH9bguY6r0/view) | 80.918.897 | `5d419811b10126422a71c5eb69b0b418e46c037d9b6fd3afd1c00e86eb040731` |
| [Parte 02](https://drive.google.com/file/d/1JdSxiWhY2XggoQirSpu7DT61leV7eqE7/view) | 80.600.640 | `4d59b49b2ae72486f8ec7871121b3e5d7c23de92451a8261d440f82a0331723d` |
| [Parte 03](https://drive.google.com/file/d/1-klwSgIUPitBiBzeVQl-0k9BVC8S6XBE/view) | 53.185.614 | `879e51857908a78b761a86a4de712ada5b53783a0d7e21994174c28f14f1a378` |
| [Acervo_Lustero.html](https://drive.google.com/file/d/1m-ic5TGs_cpZWNYXbruF_HuRi_czOvDv/view) | 11.477.480 | `a2f207195661abe88000fb42d61a0f9dcc7746074e0acd0abea70c47f65de557` |

O [manifesto original](work-original/manifesto.json) vem de `11_INTEGRACAO_CODEX/` e tem SHA-256 `d90ce00fd49accf769ceac8b5d50652f741251dc9971fde82ba25898b5bb6c22`. Seus 804 registros abrangem os 201 IDs de Classic, Glass, Dark e Light. A comparação dos data URIs do Acervo HTML com as exportações da pasta `08_OTIMIZADOS/` confirmou igualdade byte a byte nos 804 PNGs de 96 px. O navegador também abriu o HTML original e conferiu as amostras usadas na comparação da interface.

## Divergências da 0.5.0-alpha.1

A auditoria confrontou caminhos, bytes e pixels RGBA dos volumes com o [snapshot experimental anterior](https://github.com/felustero/lustero-drawing-studio/tree/cc04ab3d78c673127746668a2fa3b4bc275a6970). O [pacote consolidado r1](https://drive.google.com/file/d/12osoQ4mDTxI8R-KFbkTguxX_T1QcQ8eG/view) foi comparado separadamente.

| Comparação | Constatação |
|---|---|
| Originais × candidata alpha.1 | Os 7.437 caminhos comuns de exportações tinham pixels RGBA diferentes. Havia 1.414 caminhos do manifesto original ausentes na candidata e 603 exclusivos dela, todos referentes à disponibilidade de variantes WebP. |
| Originais × ZIP consolidado | Os 4.824 arquivos otimizados com caminho comum tinham bytes diferentes. A lista de variantes diverge nos 804 registros, incluindo WebP do Classic em outras densidades nos volumes e WebP de 96 px nos outros temas no consolidado. |
| Proporção da arte × área transparente | O retângulo delimitado por alfa ≥16 era menor no consolidado nos 804 PNGs de 96 px. Na biblioteca Classic, passou de 92 × 92 px no original para 87 × 87 px. Para Transformar e Camadas, de 92 × 92 para 86 × 87 px. Todos os arquivos preservavam a dimensão de 96 × 96 px do quadro, de modo que a divergência já existia antes do CSS. |
| Classic aprovado | Os volumes preservam os 20 masters em `07_ORIGINAIS/Classic`, incluindo `first` e `refs` de Camadas e Transformar. A documentação original diz que a coleção usa a primeira arte quando a função coincide. A alpha.2 copia os próprios derivados já escolhidos pelo Work e confirmados pelo Acervo, mantendo os dois masters no acervo. |
| Luminosidade HSV e Tema Light | O Work reutilizou o mesmo PNG de 96 px para `sun` e `theme-light` nos quatro temas. Os IDs, os rótulos e as ações são distintos. O teste de acervo passa a verificar essa separação funcional e a igualdade dos PNGs originais. |

O [refinamento de Luminosidade](https://drive.google.com/file/d/1AVdJO87bfWp2pwB4uU7SewvkSSlAs-Ee/view) e os metadados da [origem consolidada](origem/) ficam separados. O tema ativo usa exclusivamente os PNGs dos três volumes. A seleção artística das variantes Classic e a adoção futura do refinamento continuam sujeitas à direção criativa.

## Integração corrigida

- Os 7.236 PNGs oficiais de interface foram copiados byte a byte. São nove densidades por símbolo, de 24 a 192 px. Os WebPs opcionais, SVGs produzidos pelo Work e masters continuam nos volumes como fontes. A arte recebida mantém cores, alfa, moldura e proporções.
- O [mapa original do Work](work-original/correspondencia-controles.json) documenta a correspondência. A barra e os menus reais usam os IDs do acervo. Por exemplo, a família Transformação usa `transform`, Editar pincel usa `brush-edit`, e os ajustes de nós usam `corner-node`, `smooth-node`, `node-add` e `node-remove`. O atalho entre pintura e borracha acompanha a ação exibida. Controles nativos como seletores e sliders preservam seus rótulos e apresentação.
- O navegador escolhe a variante pelo tamanho CSS e pela densidade, com `object-fit: contain`. O renderizador apresenta somente a arte oficial. Se a densidade solicitada estiver indisponível, usa o PNG de 96 px do mesmo ID e tema quando disponível. As funções futuras continuam acessíveis no catálogo visual de 201 símbolos por tema.
- O Service Worker separa `lustero-art-work-original-<tema>` do shell `lustero-studio-0.5.0-alpha.2`. A atualização espera as janelas antigas fecharem antes de ativar. Os caches r1 expiram na ativação. Projetos, configurações e backups mantêm o armazenamento anterior da candidata.

Para reproduzir a importação, mantenha os três volumes extraídos em `PASTA/LUSTERO_DESIGN_SYSTEM/` e `Acervo_Lustero.html` em `PASTA/`, depois execute `python scripts/import-work-originals.py PASTA`. O importador valida os caminhos, dimensões e a igualdade dos 804 PNGs canônicos com o HTML antes de gravar os derivados. O importador anterior corresponde à alpha.1 e deve ser executado no snapshot histórico.

## Evidências visuais

Há 28 comparações de amostras dos quatro temas, registrando para cada uma o PNG de 96 px identificado no Acervo, o arquivo carregado pela interface em DPR 1 e a captura do botão real. As capturas gerais mostram os quatro temas em desktop e viewport emulado de iPhone. Safari físico e homologação artística aguardam avaliação.

[Comparação lado a lado](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/comparacao.html) · [Capturas dos quatro temas](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/index.html) · [Pasta oficial](https://drive.google.com/drive/folders/1UmsQQqR0aTxmPAdwMinH2INzGWUOEP5m).
