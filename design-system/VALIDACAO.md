# Validação da candidata 0.5.0-alpha.1

## Regressão

- Base 0.4.0: 19 testes aprovados antes das alterações.
- Candidata: 25 testes aprovados, zero falhas e zero ignorados na execução com Chromium, WebKit e as sete imagens IbisPen. Foram preservados os 19 casos originais.
- Casos adicionados: 201 IDs nos quatro temas, resolução por DPR e distinção de Luminosidade; troca dinâmica e persistência dos quatro temas sem perda de pixels; suspensão do blur durante gesto; download offline do tema e prévia; dimensões de iPad, iPhone em paisagem e Android; união/subtração/laço poligonal aplicada ao balde; ajustes tonais com alfa e anulação.
- O cenário WebKit foi executado no Linux em viewport de iPhone, incluindo abrir e desenhar um documento, reabrir e alternar para Glass. Chromium testou viewport, DPR e gestos de toque simulados. Os testes não representam execução em aparelhos físicos.
- Capturas reais foram geradas para 0.4.0 em desktop e iPhone emulado e para a candidata com quatro temas em desktop, Classic em iPhone e Glass em iPad, iPhone paisagem e Android. Elas foram obtidas do Canvas/editor real.

## Publicação experimental para homologação

- Em 28/11/2026, a publicação privada no ChatGPT Sites concluiu com sucesso. O conteúdo estático é idêntico a `docs/` de `cc04ab3d78c673127746668a2fa3b4bc275a6970`, da branch `development/visual-system-1.0`. A árvore empacotada foi verificada pelo Git. A hospedagem usa a capacidade incluída do Sites, sem contratação adicional.
- A conexão HTTPS foi validada. O navegador exibiu a entrada **Continue with ChatGPT** quando acessado sem sessão. A verificação da interface inteira foi realizada na mesma versão dos arquivos, com Chromium e WebKit emulados. O teste autenticado no Safari de um iPhone físico aguarda a homologação.
- A regressão foi reexecutada nesta entrega. Foram aprovados os 25 casos, com zero falhas e zero ignorados em 78,3 s. O código da suíte permaneceu igual.
- `main` continua em `8883c52dd63f1f19fde1a6da6008d7868a938003` e o Service Worker do GitHub Pages ainda anuncia 0.4.0. A origem HTTPS distinta isola os dados da candidata e da versão oficial.
- O Marco I aguarda a avaliação visual do proprietário.

[Editor experimental](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/) · [Capturas Desktop dos quatro temas](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/index.html) · [Capturas no GitHub](https://github.com/felustero/lustero-drawing-studio/tree/cc04ab3d78c673127746668a2fa3b4bc275a6970/docs/homologacao).

## Medição exploratória

A bancada usou Chromium headless, iPhone 13 emulado, DPR 3, Canvas 960 × 1280, três traços de 44 movimentos de toque cada, cache inicialmente frio e servidor loopback. A coluna de rede é a soma observada do CDP para essa abertura curta e inclui overhead. Os quadros representam o tempo entre callbacks de `requestAnimationFrame` no teste de entrada, com ~153 amostras por cenário. São números da bancada, sujeitos a variação.

| Cenário | Área de desenho CSS | DOM pronto | Ícones parciais na abertura | Rede total observada | Intervalo de quadro mediano / p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.4.0 | 339 × 526 | 249 ms | 0 | 464.300 B | 16,7 / 16,8 ms |
| 0.5.0-alpha.1 Dark | 339 × 519 | 247 ms | 24 pedidos / 104.858 B | 630.529 B | 16,7 / 16,8 ms |
| 0.5.0-alpha.1 Glass | 328 × 519 | 194 ms | 24 pedidos / 193.518 B | 719.189 B | 16,7 / 16,7 ms |

A área da candidata fica a aproximadamente 98,7% da base em Dark e 95,5% em Glass nesse viewport. Glass usa margem própria na barra flutuante. O acréscimo de rede está principalmente na arte e no catálogo. Apenas 24 pedidos de arte foram observados por abertura. A opção de baixar tema é uma operação separada. Os resultados de tempo de quadro refletem a cadência do ambiente de teste e não estabelecem FPS em iPhone ou documentos pesados.

A tela limite de 1.600 × 1.600 exige aproximadamente 9,8 MiB de RGBA por superfície antes de overhead. A candidata preserva 12 camadas e o orçamento anterior de histórico. A composição de seleção usa um Canvas temporário e uma leitura de pixels, liberados após a união ou subtração. Falta medir pico nativo de memória, perdas longas de quadros, impacto de bateria e Safari com várias camadas e pincéis pesados. O Glass sobre o papel em layout estreito usa fundo sólido e a PWA desativa desfoque durante o traço.

[Suíte](../tests/studio.test.mjs) · [Roteiro físico e procedimento de recuperação](CANDIDATA.md)
