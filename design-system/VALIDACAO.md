# Validação da candidata visual

## Validação da 0.5.0-alpha.3

- 28 testes passaram na execução completa da revisão com cache canônico, em 89,4 s. A suíte mantém os 25 cenários anteriores e acrescenta ergonomia e configurações no iPhone emulado, rastreio de fallbacks e integridade, busca na Galeria e exportação JPEG/WebP. Inclui Chromium e um cenário WebKit emulado.
- A candidata servida por HTTPS foi comparada byte a byte com a árvore publicada de `a30aff91a03113f5e75b3c16941984716e433fe4`. O editor, o Service Worker e a página de capturas responderam HTTP 200 sem cookies ou cabeçalho de autenticação. A origem da produção continuou servindo 0.4.0.
- WebKit com viewport de iPhone 13 abriu o endereço HTTPS público em um contexto novo, desenhou e salvou. Com o transporte HTTPS interrompido e uma requisição fora do cache falhando, o editor reabriu do Service Worker e restaurou os mesmos 6.394 pixels do desenho. O teste equivalente passou com a origem local desligada. O mecanismo de simulação offline do inspector WebKit retornou erro interno na navegação, por isso a validação usou interrupção real da conexão do navegador. O roteiro físico em Safari permanece pendente.
- O host redireciona `/index.html` para a raiz. O Service Worker da alpha.3 cacheia a URL canônica e usa `lustero-studio-0.5.0-alpha.3-root`. O teste de atualização em subdiretório simula o redirecionamento.
- A rodada de quatro temas em viewport de iPhone registrou zero fallbacks no fluxo normal. A falta de PNG e a corrupção do índice foram induzidas em testes separados. Os 7.236 hashes da revisão atual passaram na verificação local.

[Candidata pública](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/) · [Capturas e comparação](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/) · [Medição e contrato da Ordem 46](ORDEM-46.md).

## Regressão da 0.5.0-alpha.2

- 25 testes aprovados em 79,3 s, com zero falhas e zero ignorados. Foram usados Chromium, WebKit com viewport de iPhone e as sete imagens de referência IbisPen.
- Os casos de regressão originais continuam executados. As verificações do acervo confirmam os 804 registros dos volumes, as densidades oficiais, os IDs distintos de Luminosidade HSV e Tema Light, os PNGs dos controles reais e a ausência de SVG substituto nesses controles.
- A suíte passou pela atualização do Service Worker com recuperação de projeto, pelo download de tema completo e pela reabertura offline em outra densidade. A bancada visual também conferiu 28 controles em quatro temas. O cliente autenticado no Safari físico continua pendente.
- As medições de desempenho abaixo correspondem à alpha.1. As amostras da revisão atual estão na [auditoria do Work](AUDITORIA-WORK.md).

Em 28/11/2026, o Site privado de homologação confirmou a publicação da versão 2, empacotada a partir de `docs/` do commit `82797afc2fb15fddd3ee54020ab56ccfe5fc4e47` na branch de desenvolvimento. A conexão HTTPS foi validada e o acesso sem sessão continua protegido. A `main` permanece em `8883c52dd63f1f19fde1a6da6008d7868a938003` e o Service Worker da produção continua anunciando 0.4.0. Aguardamos a avaliação artística do Marco I. [Homologação](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/).

## Regressão inicial da alpha.1

- Base 0.4.0: 19 testes aprovados antes das alterações.
- Candidata: 25 testes aprovados, zero falhas e zero ignorados na execução com Chromium, WebKit e as sete imagens IbisPen. Foram preservados os 19 casos originais.
- Casos adicionados: 201 IDs nos quatro temas, resolução por DPR e distinção de Luminosidade; troca dinâmica e persistência dos quatro temas sem perda de pixels; suspensão do blur durante gesto; download offline do tema e prévia; dimensões de iPad, iPhone em paisagem e Android; união/subtração/laço poligonal aplicada ao balde; ajustes tonais com alfa e anulação.
- O cenário WebKit foi executado no Linux em viewport de iPhone, incluindo abrir e desenhar um documento, reabrir e alternar para Glass. Chromium testou viewport, DPR e gestos de toque simulados. Os testes não representam execução em aparelhos físicos.
- Capturas reais foram geradas para 0.4.0 em desktop e iPhone emulado e para a candidata com quatro temas em desktop, Classic em iPhone e Glass em iPad, iPhone paisagem e Android. Elas foram obtidas do Canvas/editor real.

## Publicação experimental inicial da alpha.1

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
