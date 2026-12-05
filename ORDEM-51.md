# Ordem 51 · Expansão artística das Ordens 48, 49 e 50

A candidata **0.5.0-alpha.8** parte da alpha.7, commit `95541456`, na branch `development/icon-system-expansion-51`. A integração está no commit `d2f87f0aa6ed5c52ec349d8683fbdf797773cfa5`. A produção continua na 0.4.0, commit `8883c52dd63f1f19fde1a6da6008d7868a938003`. As duas origens usam armazenamento local independente. Um arquivo editável `.lustero` permite transferir o desenho. [Candidata experimental](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Produção](https://felustero.github.io/lustero-drawing-studio/)

## Auditoria do acervo

O arquivo `Integracao_Icon_System_48_49_50_12_IDs.zip` foi recuperado de `EXPANSAO_FUNCIONAL_ORDEM_48/11_INTEGRACAO_CODEX`. Mede 23.929.280 bytes e o SHA-256 do ZIP é `61f2c3e5de8db446c843846e69fff45cfa59ed2f82412726aa54b570438b7a18`. A auditoria conferiu os CRC do ZIP, os nomes de arquivo, o manifesto, o mapeamento, o inventário e os hashes SHA-256 do controle de qualidade baixado separadamente. [Pasta da expansão](https://drive.google.com/drive/folders/1r4l4n4Ip-3lY-QXDDPzVWVe78VYbIXE0) · [ZIP oficial](https://drive.google.com/file/d/1EtVCJjlFlHHFoXft_6gWfoux0_b9WcD5/view) · [Controle de qualidade do Work](https://drive.google.com/file/d/1AnSE2qQLILBtd9gwBnFtf60ilMOGH-TB/view)

Os quatro temas têm 12 PNGs novos cada. São arquivos RGBA de 8 bits, 256 × 256 px, com perfil sRGB e transparência externa. Os 48 arquivos de integração, 48 masters e três pranchas conferem com os respectivos hashes. As variantes de interface foram copiadas byte a byte. Há **12 IDs inéditos, nenhuma revisão dos IDs anteriores, nenhuma duplicação e nenhum arquivo faltante**. O acervo anterior permanece no mesmo diretório, com 804 PNGs. O manifesto consolidado lista **213 IDs e 852 PNGs**, com caminhos e hashes por tema. Os controles continuam usando os mesmos identificadores lógicos em todos os temas. [Manifesto consolidado](design-system/expansion-51/manifesto-consolidado.json) · [Importador e auditoria reproduzível](scripts/import-icon-expansion-51.py)

| Identificador | Local no editor |
| --- | --- |
| `layer-group` | Linha do grupo no painel Camadas. Agrupar e Desagrupar mantêm seus próprios IDs. |
| `layer-select-multiple` | Organizar, no painel Camadas. |
| `mask-invert` | Inverter máscara, no painel da máscara. |
| `select-intersect` | Interseção em Editar seleção. |
| `project-from-image` | Novo a partir de imagem, na Galeria. |
| `image-fit-canvas` | Ajustar ao canvas, em Posicionar imagem. |
| `image-replace` | Substituir imagem, em Editar camada para uma imagem posicionada. |
| `smart-stroke` | Configurações → Desenho → Lustero Smart Stroke. |
| `smart-shape` | Controle de correção ao manter o dedo pressionado e prévia geométrica. |
| `smart-curve` | Assistência a curvas orgânicas e prévia da curva editável. |
| `dynamic-ink` | Ajustes rápidos do pincel e Brush Studio. |
| `select-feather` | Catálogo de homologação. A transição gradual de alfa ainda depende de implementação. O ajuste de contorno existente trabalha com outra operação. |

O Service Worker carrega os PNGs conforme o tema e o uso. **Baixar tema para uso offline** verifica separadamente os 201 ícones-base e os 12 da expansão. Um tema-base previamente verificado reutiliza seu cache e baixa só os arquivos novos. A ausência induzida de um novo PNG em teste recorre a um PNG oficial anterior semanticamente compatível e registra o fallback. O carregamento normal usou os PNGs da expansão, sem fallback. O CSS preserva proporções e a transparência. Os 12 PNGs de cada tema ocupam de 1,12 a 1,34 MB no total e são carregados sob demanda. A revisão do cache mantém o endereço e os filtros do catálogo quando a hospedagem redireciona a página HTML. [Catálogo navegável](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/review.html?colecao=expansao) · [Capturas do editor e do catálogo em 24, 32 e 48 CSS px](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/homologacao/ordem-51/)

## Continuidade funcional das Ordens 49 e 50

- **Substituir imagem** reaproveita a camada desbloqueada, seu papel de imagem, referência ou guia e sua posição, rotação e espelhamento. A nova imagem cabe na área ocupada pela anterior e conserva as próprias proporções. A prévia aceita ajustes, confirmação ou cancelamento. A substituição pode ser desfeita ou refeita e fica no projeto editável.
- **Configurações → Aparência → Lustero Vintage Finish** oferece papel creme, envelhecido e sépia, com intensidade de grão. A configuração afeta a visualização do papel e pode ser incluída em exportações com fundo, como PNG opaco e JPEG. As camadas, os pixels pintados e o PNG transparente são preservados. As configurações entram no histórico e no backup.
- O formato `.lustero` continua na versão 2. O documento aceita o campo opcional `paperFinish = {enabled, tone, grain, inExport}`. `tone` aceita `cream`, `antique` ou `sepia`. `grain` varia de 0 a 100. Sem o campo, o papel funciona como antes. As versões anteriores podem ler as camadas e a arte e ignoram o efeito. O esquema do IndexedDB foi mantido.

## Testes e homologação

A regressão completa obteve **53 aprovados, 0 falhas e 0 omitidos**, incluindo os 48 testes da alpha.7. A execução levou cerca de 160 s no ambiente de testes. A suíte inclui Chromium, checkpoints em WebKit com viewport de iPhone, transferência entre navegadores, dimensões de iPhone, iPad e Android, densidade 3× para os novos PNGs, persistência, exportações e rede offline. A verificação a 24, 32 e 48 CSS px checou dimensão, proporção e carregamento, com capturas do catálogo e dos controles. O teste de cache cobre também um tema verificado na candidata anterior. A duração da suíte não é uma medição de latência de traço no iPhone.

Em 05/12/2026, a publicação experimental serviu o mesmo conteúdo do diretório `docs/` do commit `63e2e73ce34dda83339e2bd5e7f9cd8d552ff677`. Um WebKit com dimensões de iPhone, em uma sessão sem login, encontrou os 12 PNGs em cada um dos quatro temas. Após bloquear a conexão HTTPS, abriu o catálogo Light a 48 CSS px, recuperou o projeto do IndexedDB, editou a posição da imagem e salvou um traço com Dynamic Ink. O Service Worker público da 0.4.0 foi comparado byte a byte com `origin/main`. A publicação experimental usa o mesmo endereço das alphas anteriores, de modo que os desenhos já armazenados nessa origem continuam disponíveis. [Commit publicado](https://github.com/felustero/lustero-drawing-studio/commit/63e2e73ce34dda83339e2bd5e7f9cd8d552ff677)

No iPhone, abra a candidata no Safari e alterne **Classic**, **Glass**, **Dark** e **Light** em **Configurações → Temas**. Confira Desenho, Ajustes rápidos, Camadas e Galeria. Para testar offline, baixe o tema ativo, salve um desenho e reabra com a rede desligada. Na aparência, teste o papel vintage e compare as exportações com fundo e transparência. A aprovação artística e o teste físico no Safari permanecem pendentes.

## Pendências

`select-feather` está pronto no catálogo. No Vintage Finish ficam em aberto desgaste de bordas, variações de pigmento, vinheta e ajustes tonais não destrutivos. Atividades da Academy, biblioteca de assinaturas e homologação das cinco referências originais permanecem na Ordem 50. O pacote já atende `dynamic-ink`. Seguem para eventual produção do Work os IDs `vintage-finish`, `virtual-pressure`, `ink-profile`, `taper`, `signature-library` e `rubber-hose-academy`, caso precisem de controles próprios. [Ordem 49](ORDEM-49.md) · [Ordem 50](ORDEM-50.md)
