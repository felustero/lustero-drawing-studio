# Ordem 50 · Rubber Hose Professional Art System

## Candidata 0.5.0-alpha.7

Esta entrega parte da candidata de arte-final da Ordem 49. A origem oficial continua no GitHub Pages com a 0.4.0. A branch `development/dynamic-ink-50` preserva a importação, o Icon System, os quatro temas e os projetos existentes. [Candidata experimental](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Ordem 49](ORDEM-49.md)

As cinco imagens oficiais mencionadas nesta ordem não foram localizadas nos anexos acessíveis nem pelos nomes pesquisados no Drive conectado. A análise a seguir usa os critérios técnicos escritos pelo proprietário. A homologação de semelhança artística depende das imagens oficiais.

## Dynamic Ink e Smart Curve

Em **Ajustes rápidos → Lustero Dynamic Ink**, ou **Biblioteca de pincéis → Editar pincel**, ative **Dynamic Ink**. Escolha **Contorno elástico**, **Cachos e mechas** ou **Caligrafia** como ponto de partida. Escolha o tamanho e o fluxo no Brush Studio. No painel Dynamic Ink, modele o diâmetro mínimo, máximo, a resposta em três velocidades, a suavização de espessura, o afinamento e as extremidades. Salve como pincel pessoal ou edite uma cópia criada anteriormente. Os 125 presets e suas pontas permanecem disponíveis.

- A pressão virtual responde à velocidade em pixels da tela. Pode ser usada com dedo ou mouse. Pressão física e mistura usam somente a leitura positiva fornecida em Pointer Events, com fallback virtual quando ausente.
- Perfil de espessura e geometria são independentes. O Smart Stroke atua na posição. No Dynamic Ink, um filtro separado ajusta a espessura. Ao soltar, o motor repinta o mesmo gesto amostrado com afinamento na parte final, preservando a posição. Para traços acima de 8.192 amostras usa o acabamento incremental para limitar memória.
- Com Smart Shape ou Smart Curve ligados, um gesto feito com ponta sólida compatível pode virar objeto editável por retenção. O objeto conserva 33 amostras normalizadas de largura ao longo do arco, permite editar os nós, as tangentes, o diâmetro geral e o perfil por início, meio e fim. O PNG e o SVG usam o mesmo contorno de largura variável.
- Materiais que já possuem dinâmica própria, padrões de pincel e esfumador mantêm seus fluxos. A pintura com pontas texturizadas continua raster. Os controles legados redundantes ficam desabilitados enquanto Dynamic Ink estiver ativo. Inclinação de caneta é aproveitada em pontas compatíveis no modo de caneta.

## Arquivos

O formato v2 do `.lustero` aceita `object.inkProfile = {cap, weights}`. `cap` aceita `round` ou `point`. `weights` contém fatores de diâmetro entre 0,012 e 2. As versões anteriores leem a geometria com largura uniforme. O backup mantém a leitura dos projetos v1 e v2.

Um pacote `.lustbrush` pode carregar `brush.dynamicInk`. Inclui `mode` (`virtual`, `pen`, `mix`), `cap`, `min`, `max`, `slow`, `medium`, `fast`, `sensitivity`, `smoothing`, `start`, `end` e `mix`. Os valores numéricos são percentuais. Os antigos pincéis não precisam desse campo. Consulte a documentação do formato para compartilhar um pincel. [Formato Lustero Brush](BRUSH-FORMAT.md)

## Materiais, guias e paletas

| Critério artístico | Recurso para reproduzir |
| --- | --- |
| Contorno elástico, cachos e escrita manual | Dynamic Ink, Caneta Rubber Hose, Caneta G, bico de pena, perfis de cachos e caligrafia. |
| Orelhas, olhos Pie Cut, silhuetas e expressão | As guias anteriores convivem com mandíbula, pupilas, sobrancelhas, narizes, bocas, cachos, mechas, óculos, pescoço e ombros, roupas e gola. Cada guia usa posição, rotação, raio horizontal e vertical e opacidade. |
| Sombra sólida e hachuras | Recortes e máscaras da Ordem 49 e os padrões e pincéis existentes. |
| Estrelas, pontos e elementos ornamentais | Pattern Studio, contornos de estrelas, correntes e padrões de impressão existentes. |
| Tinta seca e aparência vintage | Pincéis de nanquim, grafite, tinta seca, granulação em pincel e retículas existentes. Desgaste de bordas e acabamento de impressão por efeitos não destrutivos aguardam Vintage Finish. |
| Paletas de retrato e impressão | Silent Cartoon, Sepia Ink, Vintage Technicolor, Retro Portrait, Classic Monochrome, Antique Paper, Muted Cartoon e Vintage Poster. Duplicáveis para edição pessoal e exportáveis por JSON. |

A amostra original é um estudo técnico de um retrato, produzido com o motor de traço e formas básicas do Canvas. Mostra cachos, sobrancelhas, óculos, olhos, sombras e hachuras. Ela foi construída para esta validação. [Amostra original](docs/homologacao/ordem-50/amostra-rubber-hose.png) · [Prévia da curva editável no editor](docs/homologacao/ordem-50/dynamic-ink-no-editor.png)

## Verificação da candidata

Em 05/12/2026, a alpha.7 foi publicada no endereço experimental. No WebKit com viewport de iPhone, uma sessão sem login trocou os quatro temas, perdeu a conexão, reabriu um projeto do IndexedDB, reposicionou a imagem e salvou um traço com um pincel Dynamic Ink criado offline. O Service Worker da 0.4.0 em produção foi conferido byte a byte.

A suíte passou em 48 de 48 testes, sem omissões, preservando os 42 da alpha.6. Foram testados a dinâmica separada da suavização, o afinamento, a persistência do perfil de pincel, o Bézier com largura variável, as oito paletas, a edição da guia e a restauração do arquivo editável entre Chromium e WebKit, com nova exportação SVG. A produção e a candidata usam origens distintas, e backups editáveis transferem os documentos entre elas. [Código da alpha.7](https://github.com/felustero/lustero-drawing-studio/tree/development/dynamic-ink-50) · [Base de recuperação alpha.6](https://github.com/felustero/lustero-drawing-studio/tree/development/arte-final-49)

## Fases seguintes

Continuam em aberto a curadoria completa das seis coleções de materiais, guias de escrita, captação e biblioteca pessoal de assinaturas, Vintage Finish não destrutivo, os 15 exercícios da Academy e a comparação com as cinco referências oficiais. A implementação de elementos repetitivos pode aproveitar os controles de direção, espaçamento e escala do Pattern Studio. A exportação em SVG aproxima o contorno por amostragem do arco, com possível perda de detalhe em espirais muito apertadas a grandes larguras. A pressão física e o encadeamento de traços longos ainda precisam de teste físico no Safari. Os IDs pendentes para o Work incluem `dynamic-ink`, `virtual-pressure`, `ink-profile`, `taper`, `vintage-finish`, `signature-library` e `rubber-hose-academy`.

## Roteiro no iPhone

Abra a candidata no Safari, escolha a Caneta técnica e salve uma cópia com o perfil **Cachos e mechas**. Compare um cacho desenhado devagar com outro rápido. Use **Configurações → Desenho** para ativar Smart Curve e retenha o fim de um S. Ajuste os nós e a largura do meio, confirme, exporte SVG e um backup, depois restaure o backup. Faça o mesmo com uma camada de referência e uma máscara. Se houver Apple Pencil compatível, compare a pressão física com a virtual. [Link da candidata](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/)
