# Candidata de integração visual · 0.5.0-alpha.2

Registro histórico. A revisão atual, com hospedagem pública e engenharia para o Icon System 2.0, está na [Ordem 46](ORDEM-46.md).

Base funcional: `8883c52dd63f1f19fde1a6da6008d7868a938003` (0.4.0). Branch `development/visual-system-1.0`. A publicação oficial permanece a 0.4.0. A candidata está aberta a revisão criativa em conjunto.

## Abrir e avaliar

[Abrir o editor experimental no Safari](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/) · [Ver as quatro capturas](https://lustero-drawing-studio-homologacao.furrypaddock64.chatgpt.site/homologacao/index.html).

1. No iPhone, abra o link no Safari e selecione **Continue with ChatGPT** com a conta proprietária deste projeto. O endereço HTTPS usa o Site privado de homologação, publicado a partir dos arquivos de `docs/` da branch de desenvolvimento. Para desenvolvimento local, `npm run preview` serve os mesmos arquivos em `http://localhost:3000/`.
2. Em **Configurações → Tema**, alterne Classic, Glass, Dark e Light enquanto há conteúdo no desenho. Verifique o papel, os pixels, as cores do documento, as camadas e o histórico.
3. Use **Avaliar os ícones dos quatro temas** para abrir `review.html`. A prévia lista os 201 IDs por tema, com busca, tamanhos de 24/32/48/64 CSS px e estados Normal, Selecionado, Pressionado, Desabilitado e Foco.
4. Em **Baixar tema para uso offline**, baixe os 201 PNGs de 96 px do tema selecionado. Aguarde a confirmação antes de desconectar. Após a primeira instalação do PWA, o Dark tem um subconjunto de inicialização disponível. Outros temas ainda não baixados só exibem as artes disponíveis no cache. Em alta densidade, o tema baixado pode usar a variante de 96 px na ausência de um tamanho mais fino.
5. No Glass, teste **Reduzir transparência** e **Economizar efeitos visuais**. A transparência dinâmica fica na barra e, em tela larga, no inspetor fora da área de desenho. A folha é opaca; o desfoque dos painéis é suspenso durante o gesto.
6. Compare a hierarquia em largura de telefone. Pincéis continuam sob uma biblioteca, famílias na barra e operações em painéis contextuais. Ajustes avançados de pincéis e efeitos continuam fora da barra principal. Em Concentração, as ações essenciais permanecem no cabeçalho.

## Correspondência e procedência

- Os 804 recursos vêm do [manifesto original do Work](work-original/manifesto.json). Cada tema tem os mesmos 201 IDs. O [mapeamento original](work-original/correspondencia-controles.json), o [complemento da 0.4.0](origem/11_INTEGRACAO_CODEX/controles-0.4.0.json) e os vínculos explícitos no editor conectam a arte aos controles existentes.
- Os PNGs foram importados diretamente dos três volumes, preservando os bytes. O navegador escolhe uma das nove larguras de acordo com o tamanho CSS e DPR, até 192 px. Os 20 masters Classic permanecem nos volumes, incluindo as duplas de Camadas e Transformar. As exportações verificadas no Acervo HTML dirigem a aparência. Há 18 registros Classic de origem aprovada e 786 registros candidatos.
- Luminosidade HSV usa `sun` e Tema Light usa `theme-light`. As artes coincidem nos originais. O refinamento posterior permanece no Drive e na revisão histórica, separado dos arquivos ativos. [Comparação de procedência e divergências](AUDITORIA-WORK.md).

## Arquitetura da candidata

| Camada | Implementação |
| --- | --- |
| Catálogo | Manifesto oficial preservado, catálogo compacto gerado com os 201 IDs e matrizes por tema e formato. |
| Apresentação | `design-system.css` contém tokens e tratamentos de componentes. `icons.js` resolve arte de acordo com ID, tema, tamanho e densidade. O ícone decorativo permanece fora do nome acessível do botão. |
| Carregamento | Imagens sob demanda, com lazy loading e alternativa para o PNG canônico do mesmo símbolo. O cache work-original é separado por tema e da versão do shell. A abertura normal carrega apenas os recursos usados. |
| Offline | Service Worker da candidata mantém atualização atômica do shell. O download opcional grava PNGs canônicos de 96 px, em grupos de oito. O marcador local é gravado quando o conjunto termina. Os dados IndexedDB continuam independentes do cache. |
| Compatibilidade | Preferência legada `escuro` migra para Dark e `claro` para Light. Projeto, IndexedDB, tamanho máximo, presets e formato .lustero permanecem com os contratos de 0.4.0. O tema muda somente a apresentação. |

## Continuidade funcional A–F

| Área | Entregue nesta candidata | Ainda aberto |
| --- | --- | --- |
| A · Pincéis | Preservação dos 125 presets, 22 revisados e 22 Legacy. Correção documental de **14 equivalentes IbisPen**. | Avaliação artística dos materiais em diversos traços e ensaio físico. A importação IbisPen permanece limitada aos equivalentes verificados. |
| B e 41 · Ergonomia | Quatro temas, biblioteca única, narração da ferramenta ativa, barras compactas, menus e painéis contextuais, alvos essenciais de 44 px e perfis existentes. | Reposicionamento persistente e painéis simultâneos em tablet, personalização de barras e atalhos. |
| C · Precisão | Deslocamento do cursor por toque configurável de 0–72 px, com padrão anterior de 27 px. | Ajustes finos de estabilização, Apple Pencil com pressão e inclinação, réguas graduadas e pontos de fuga independentes. |
| D · Seleção | Laço poligonal por vértices, selecionar tudo, união e subtração de regiões. Os resultados das combinações usam resolução do documento. | Feathering, refinamento de borda, alças raster, grupos, máscaras e operações vetoriais múltiplas. |
| E · Ajustes | Luminosidade, saturação, matiz e temperatura de cor sobre pixels, controle positivo e negativo e preservação do alfa. Referência flutuante atual preservada. | Desfoque, ajustes não destrutivos, múltiplas referências e persistência. |
| F · Candidata | Publicação oficial protegida, arquitetura de tema, acervo e revisão funcional. | Homologação da arte, acessibilidade física, carga de trabalho máxima e validação em iPhone. |
| Marcos III–V | Editor continua funcional com exportação e recuperação atuais. | Texto editável, Galeria profissional, backup coletivo, JPEG/WebP, Drawing Lab expandido e Academia. Animação permanece em etapa posterior. |

## Regra de recuperação

Feche a candidata e reabra o [endereço oficial](https://felustero.github.io/lustero-drawing-studio/) para voltar à 0.4.0. O navegador isola IndexedDB, preferências locais e Cache Storage por origem. Para testar um desenho existente, exporte uma cópia .lustero na origem original e importe na Galeria experimental. Ao atualizar a candidata, aguarde “Salvo neste dispositivo”, feche as páginas abertas da mesma origem e reabra.

## Roteiro físico curto para o iPhone

- Abra a candidata em HTTPS no Safari, salve um desenho de teste simples e instale com **Compartilhar → Adicionar à Tela de Início**.
- Desenhe com um dedo em retrato e paisagem. Use zoom e rotação com dois dedos, mude o tema, alterne pincel e borracha e confira que o ponto de contato não se desloca.
- Em Glass, teste desenhar com transparência normal e depois sólida. Confira legibilidade, toque nas extremidades, fechamento dos painéis e retorno do modo Concentração.
- Baixe um tema, ative Modo Avião, feche e reabra. Confirme que o tema, o desenho e a exportação PNG transparente funcionam. Restaure a cópia .lustero na Galeria.
- Registre modelo, versão do iOS, orientação, gesto, tema e tela em caso de falha. Compare um Fire 02 e uma aquarela. O aceite dos ícones candidatos e a instalação em aparelho físico continuam pendentes.

[Resultados de regressão e medição](VALIDACAO.md) · [Guia oficial do acervo](origem/11_INTEGRACAO_CODEX/INTEGRACAO.md)
