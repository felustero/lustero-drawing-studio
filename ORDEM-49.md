# Ordem 49 · Arte-final e Lustero Smart Stroke

## Candidata 0.5.0-alpha.6

A branch de arte-final parte da alpha.5 em `33e698c6`. A versão estável em produção é a 0.4.0 em `8883c52d`. A importação com posicionamento, os projetos, as artes do Work e os ajustes dos 125 presets foram preservados. [Candidata experimental](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Ordem 48](ORDEM-48.md)

| Área | Entrega |
| --- | --- |
| Smart Stroke | Intensidade adaptativa de 0–100%, perfis Leve, Moderado, Forte e Personalizado, exclusão individual por pincel e preferência global. A velocidade é medida em pixels da tela, com limite de atraso espacial, detecção de giro e extremo final preservado. A opção Herdar padrão conserva a configuração anterior. |
| Smart Shape | Reconhecimento ao segurar com retenção regulável de 250 a 1.500 ms. Permite escolher interpretações plausíveis, ajustar, confirmar, descartar ou manter o traço capturado à mão livre. Formas ambíguas permanecem livres quando Smart Curve estiver desligado. |
| Smart Curve | Filtro orgânico independente, caminhos Bézier abertos e fechados, alças e edição de espessura, cor e nós. A ferramenta Formas também permite desenhar curvas vetoriais diretamente com a opção Curva suavizada. |
| Recorte | Sombras, luz e outras camadas raster recortadas compartilham a camada base abaixo no mesmo grupo. A máscara, a visibilidade e o alfa da base regulam o resultado. Desativar o recorte revela os pixels originais. |
| Máscaras | Camadas raster podem pintar transparência, revelar, inverter, ativar, desativar, excluir e aplicar a máscara com confirmação. Opacidade e textura do pincel modulam a transparência. Aplicar fica no histórico da sessão. |
| Grupos e seleção múltipla | Organizar permite selecionar, agrupar, duplicar, mudar visibilidade ou bloqueio, reordenar, deslocar pixels e excluir com confirmação. Grupos de um nível têm opacidade isolada, visibilidade, bloqueio, posição, recolhimento e desagrupamento. A organização de uma seleção não contígua pode mudar a ordem entre camadas. |
| Balde | Camada ativa, camada de referência explícita, mesmo oculta, ou composição visível. Expansão de 0–8 px e suavização da borda. Os pixels da referência permanecem intactos. |
| Precisão | Interseção de seleções, expansão, contração e suavização do contorno. Prévia real da transformação raster no Canvas com movimento, alças de rotação e escala, proporção bloqueável, espelhos, cancelamento e histórico. |
| Borracha e caneta | Usar pincel como borracha reaproveita a ponta e a dinâmica atuais. Pressão e inclinação via Pointer Events ficam disponíveis quando habilitadas e fornecidas pelo navegador. |

O reconhecimento vetorial é aplicado a pontas sólidas compatíveis. Materiais complexos, textura, esboço, padrões, seleção ativa e máscaras mantêm a pintura livre. A preservação das características da ponta vale para o fluxo raster. O traço vetorial pode ter outra aparência em pincéis com variação de pressão ou de ponta. A proteção de cantos é heurística. O trabalho usa processamento local.

## Arquivo editável

O `.lustero` continua na versão 2 e a leitura de v1 permanece. Os campos opcionais `groups` e `fillLayerId` ficam no documento. Cada camada pode ter `groupId`, `clipped` ou `mask` com `enabled` e `png`. O canal alfa da máscara define a visibilidade. O IndexedDB armazena os PNGs das camadas e máscaras em ArrayBuffer. O backup usa URLs de dados PNG no JSON. Versões antigas ignoram os novos campos, portanto use uma cópia caso precise editar nessas versões. O limite de máscaras é de oito milhões de pixels por documento. Os grupos usam um nível e o recorte só atravessa camadas dentro do mesmo grupo.

## Testes e desempenho

A alpha.6 abriu por HTTPS em uma sessão nova, sem login. No WebKit com viewport de iPhone, validamos a troca dos quatro temas, o corte de rede e a reabertura de uma imagem posicionável. A comparação byte a byte confirmou o Service Worker da 0.4.0 intacto no GitHub Pages.

Passaram 42 testes sem omissões, incluindo os 30 anteriores. Foram usados Chromium, WebKit e dimensões emuladas de iPhone, iPad e Android. O backup com dois recortes, máscara e grupo foi produzido no Chromium e reaberto no WebKit. As amostras sintéticas de inclinação e pressão vieram de Pointer Events emulados. O teste de arte-final usou construções originais do motor. Ziggy ainda depende do esboço autorizado. O ensaio físico segue pendente.

| Intensidade (%) | Mediana do filtro para 15 gestos (ms) |
| --- | ---: |
| 0 | 0,008 |
| 25 | 0,111 |
| 50 | 0,111 |
| 75 | 0,109 |
| 100 | 0,121 |

A prancha usou 1.141 amostras e o Canvas do estúdio. O tempo foi medido com `performance.now()` no Chromium do ambiente, em seis lotes após aquecimento. Smart Shape e Smart Curve juntos levaram mediana de 2,139 ms para os 15 gestos na mesma execução. São medidas do algoritmo, sem custo de entrada, composição, tela ou latência do iPhone. [Comparação](docs/homologacao/ordem-49/comparacao-smart-stroke.png) · [Prancheta com curva](docs/homologacao/ordem-49/curva-organica.png) · [Camadas e máscara](docs/homologacao/ordem-49/camadas-e-mascara.png) · [Dados](docs/homologacao/ordem-49/medicoes.json)

## Homologação física e continuidade

No iPhone, abra **Ajustes → Lustero Smart Stroke**, experimente 0%, 50% e 100% num C, num S e num canto, e compare a resposta. Em **Configurações → Desenho**, habilite as correções por retenção. Teste um círculo e uma curva orgânica. Depois, importe um esboço, trace em outra camada e aplique cor, sombra recortada e máscara em camadas independentes. Exporte PNG transparente e backup editável. Reabra o backup em outro navegador e repita a edição offline.

Continuam em aberto feathering de seleção com alfa graduado, perspectiva, malha, operações booleanas e agrupamento de objetos vetoriais e medição física de latência. Os identificadores a propor ao Work são `smart-stroke`, `smart-shape`, `smart-curve` e `assist-intensity`. A candidata reutiliza `smoothing`, `shape`, `smooth-curve`, `nodes`, `clip-mask`, `layer-mask`, `group` e `transform` onde correspondem.
