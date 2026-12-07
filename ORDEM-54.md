# Ordem 54 · Reformulação estrutural da interface

A candidata **0.5.0-alpha.9** parte da alpha.8 no commit `b3b3ae29`, na branch `development/interface-ordem-54`. A versão oficial continua na 0.4.0 no GitHub Pages. A candidata usa a mesma origem das alphas anteriores e continua independente do armazenamento da versão oficial. [Estúdio experimental](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/) · [Produção](https://felustero.github.io/lustero-drawing-studio/)

## Da prancha aprovada ao editor

A referência foi a prancha “Diretrizes de interface — Ordem 54” fornecida pelo proprietário (SHA-256 `6184f57d33d1d24f8198ce25c5b2fc0113b9d1e36ed83b4ba9325333ccd595f6`). O cabeçalho compacto, a área útil de desenho, o dock inferior e a assistência separada reproduzem a hierarquia dos três estados da prancha. As capturas usam um estudo original traçado por eventos de ponteiro no aplicativo.

| Elemento | Implementação e diferenças |
| --- | --- |
| Celular | Dock com pincéis, borracha, cor, balde, seleção, camadas e Mais ferramentas. Um painel inferior por vez. Os painéis de pincéis, cor e camadas têm ação para ampliar e reduzir. Ajustes rápidos se abrem em uma folha inferior. Há margens para as áreas seguras e uma variante compacta na horizontal. |
| Cabeçalho | A marca oficial, o documento, o indicador de salvamento automático, Anular, Refazer e Configurações ficam no cabeçalho. No celular, Galeria, Histórico, Concentração e Exportar ficam em Mais ações do desenho. O estado de salvamento substitui o botão Salvar da prancha. |
| Ferramentas contextuais | Conta-gotas, formas, objetos, mão, gradiente, réguas, visualização e ajuda ficam em Mais ferramentas. Os controles do próprio recurso continuam junto à área de desenho, a exemplo de edição de nós, tolerância de preenchimento e ajustes de seleção. |
| Tablet e computador | Dock vertical compacto e painéis de pincéis e camadas abertos independentemente, com rolagem própria. A referência flutuante continua disponível ao mesmo tempo. A opção destro/canhoto espelha a posição do dock e da coluna. Mantêm-se gestos e atalhos. Painéis com encaixe e arraste livres seguem fora desta candidata. |
| Assistência de desenho | Acesso direto pelo rodapé, com estabilização, correção de formas, correção de curvas e dinâmica de tinta. O painel indica os estados e mantém perfis e alcance de estabilização dentro de uma seção recolhível. Espessura e opacidade continuam disponíveis em Ajustes rápidos. |
| Classic, Dark e Light | Estrutura e alvos de interação em comum, com acabamentos, tokens e artes próprios. |
| Glass | Superfícies neutras, bordas discretas, composição translúcida e desfoque leve só nos controles. Durante o traço, em economia de recursos, na redução de transparência e em navegadores sem desfoque, usa fundo sólido. Os PNGs atuais permanecem provisórios até a entrega do Work. |

A folha `docs/workspace-layout.css` centraliza as dimensões, espaçamentos, superfícies e regras responsivas desta etapa. O resolvedor continua recebendo os identificadores funcionais do Icon System. A reformulação reaproveita os **213 IDs e 852 PNGs** e preserva os binários, os manifestos e as variantes. Não há migração de IndexedDB ou do formato `.lustero`.

## Correção de formas

Em **Assistência de desenho → Correção de formas**:

- **Desativado** preserva a edição manual e é o padrão em novas instalações. A preferência anterior que já habilitava a correção passa para **Ao segurar**.
- **Ao segurar** aceita pequenos movimentos em uma zona de 7 CSS px. A retenção pode ser ajustada em **Configurações → Desenho**. A prévia preserva as opções de ajuste, interpretação, confirmação, cancelamento e recuperação do traço livre. Anular com a prévia aberta recupera o traço livre.
- **Automático** avalia o gesto ao levantar o dedo e só aplica uma correção com geometria compatível. Exige um tamanho mínimo visível, testa o fechamento, o erro em relação à forma e a direção do percurso para evitar múltiplas voltas e formas ambíguas. A correção cria um objeto vetorial editável. Anular uma vez restaura os pixels do traço livre, e uma segunda vez retira o traço. Refazer reproduz as duas etapas.

A correção conserva cor, opacidade, largura e o perfil de tinta compatível. Permanece desativada para pontas texturizadas, materiais incompatíveis, borrachas, máscara, recorte ou seleção ativa e réguas que assistem o traço. A Assistência informa quando o pincel ativo é incompatível. Curvas orgânicas por retenção continuam com configuração independente.

## Evidências

A galeria reúne **60 capturas reais**. São cinco dimensões de tela e quatro temas, cada um com o editor recolhido, o painel de assistência e Camadas. As capturas foram feitas no Chromium com DPR ajustado por plataforma. A suíte também exercita gestos de toque via Chromium e checkpoints no WebKit. [Galeria navegável](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/homologacao/ordem-54/)

A regressão completa aprovou **55 testes**, incluindo os 53 da alpha.8, sem omissões. A suíte verificou a tolerância durante a espera, a correção na liberação do toque, a sequência exata de Anular/Refazer, a preservação de um gesto expressivo e o modo desativado. Os testes de interface mediram a área do Canvas e os alvos principais de 44 CSS px, verificaram a alternância dos painéis e confirmaram que o Glass suspende desfoques durante o traço. [Código da candidata](https://github.com/felustero/lustero-drawing-studio/commit/94529bf5837978c0c8de9b26ec0f2e4e4a197c68)

Em 07/12/2026, a candidata e a galeria foram conferidas no endereço público sem cookies. Em WebKit com dimensões de iPhone, a conexão foi interrompida após o carregamento. O editor reabriu o projeto salvo, carregou os controles do dock e da assistência, permitiu corrigir formas ao segurar e ao soltar, recuperou o traço com Desfazer e salvou localmente. A pintura com Dynamic Ink e a imagem posicionável também funcionaram offline. O Service Worker servido pelo GitHub Pages continuou idêntico ao da 0.4.0 em `main`.

A validação física no iPhone permanece pendente. No Safari, escolha **Caneta técnica**, abra **Assistência de desenho** e selecione **Automático**. Trace um círculo de aproximadamente um terço da largura do papel e levante o dedo. Toque em **Desfazer** para ver o contorno livre. Repita em **Ao segurar**, mantendo o dedo parado no fim por cerca de meio segundo. Para testar o layout, alterne entre Camadas e Assistência e gire o iPhone para a horizontal. A homologação artística do novo Glass depende do pacote do Work e de avaliação do proprietário.
