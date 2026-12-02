# Ordem 48 · Expansão profissional do editor

## Base verificada

A auditoria partiu da alpha.4 em `a83fee38e9c5d50c4f6dd591153897a7cb01c255`. A alpha.3, em `development/visual-system-1.0`, fornece a base de ergonomia e identidade. A branch experimental anterior à 0.4 permanece apenas como histórico. A candidata da Ordem 48 está em `development/editor-profissional-48`. A produção permanece na 0.4.0, commit `8883c52dd63f1f19fde1a6da6008d7868a938003`. [Branch da entrega](https://github.com/felustero/lustero-drawing-studio/tree/development/editor-profissional-48) · [Produção](https://felustero.github.io/lustero-drawing-studio/).

A versão base tinha 28 testes, inclusive um de WebKit com dimensões de iPhone. O editor já aceitava PNG, JPEG e WebP como referência bloqueada de posição fixa ou em uma janela flutuante temporária. A entrega aplica as ordens de preservação da identidade, hierarquia funcional, integração do Work e isolamento da produção. O editor mantém os quatro temas e os 804 PNGs oficiais no catálogo de teste. A homologação artística permanece com o proprietário. [Retomada](RETOMADA.md) · [Ordem 46](design-system/ORDEM-46.md) · [Teste do Icon System 2.0](design-system/TESTE-ICON-SYSTEM-2.md).

As referências funcionais usadas neste incremento foram entrada separada para foto e arquivo, escala uniforme com ajuste ao Canvas e referência incorporada ao documento. [Inserção no Procreate](https://help.procreate.com/procreate/handbook/actions/actions-add) · [Transformação uniforme no Procreate Pocket](https://help.procreate.com/pocket/handbook/transform/transform-uniform) · [Referências no Krita](https://docs.krita.org/en/reference_manual/tools/reference_images_tool.html).

## Fluxo entregue

1. Abra **Ajustes e camadas → Camadas → + → Importar imagem** no telefone. O `+` também cria uma camada vazia. O navegador oferece as fontes disponíveis no sistema, como Fotos ou Arquivos.
2. Selecione **Camada**, **Referência** ou **Guia**. Arraste a imagem na prévia ou use os campos de posição, escala proporcional e rotação. **Espelhar H**, **Espelhar V** e **Ajustar** têm rótulos completos para tecnologias assistivas.
3. Confirme para gravar uma única ação no histórico. Cancelar descarta a prévia. Uma camada de imagem entra acima da camada ativa. Referências e guias entram abaixo, bloqueados e com opacidade inicial de 55% e 35%, respectivamente.
4. Use **Editar camada → Posicionar imagem** para revisar o encaixe. Desbloqueie previamente o guia ou a referência. A imagem de origem sobrevive à restauração. Para pintar diretamente numa camada de imagem, escolha **Rasterizar imagem**. Para preservar a origem, desenhe em outra camada.
5. Na **Galeria**, **Novo a partir de imagem** abre a mesma prévia antes de criar um documento novo. O salvamento existente protege o documento aberto durante a troca.
6. O guia fica fora das exportações de arte e da amostragem de cor da composição. Oculte a referência se quiser excluí-la do PNG. Exporte **Backup editável** para levar as imagens, os guias e as propriedades a outra instalação.

O editor usa o seletor nativo de arquivos e o decodificador de imagens do navegador. A normalização gera PNG local de até 1.600 px no maior lado. O arquivo recebido pode ter até 25 MiB. Documentos têm lado mínimo de 64 px e até 12 camadas. A janela flutuante continua sendo uma ferramenta separada. A hipótese de suporte a HEIC depende da conversão feita pelo sistema ou do decodificador e requer teste físico. [Formato de projeto](README.md#formato-de-projeto)

## Arquitetura e recuperação

- `image-placement.js` aplica a mesma transformação em Canvas para prévia e confirmação. A prévia é dimensionada até 720 px e aceita Pointer Events. Renderizar do PNG de origem evita degradação por sucessivas rotações.
- `studio.js` controla o seletor de arquivos, modos, validação de formulário, histórico e criação de documento. As ações ficam em Camadas e Galeria.
- `engine.js` reaproveita a composição de camadas para a prévia e a saída de arte. Dano parcial de pinceladas continua no caminho de desenho. A amostragem em documentos com guias visíveis usa um buffer temporário.
- `projects.js` valida e salva `imagePlacement` opcional sem mudar o esquema do IndexedDB. Mantém o PNG transformado como leitura raster em versões anteriores. Backups antigos v1 e v2 continuam aceitos. Uma revisão anterior pode achatar uma imagem, incluir guias raster na composição e descartar a edição de posicionamento se salvar o backup de novo.
- `sw.js` atualiza o cache da candidata e inclui o módulo de posicionamento. Feche todas as janelas da candidata após salvar e reabra para liberar a ativação de uma atualização pendente.
- A candidata reutiliza a origem pública do teste visual. Projetos existentes nessa origem continuam no mesmo armazenamento. Projetos da produção têm origem distinta. Para transferência, use **Exportar → Backup editável** e **Galeria → Restaurar backup**. Nenhum desenho pessoal integra os artefatos.

## Auditoria das 26 seções

| Seção | Estado | Evidência e dependências |
| --- | --- | --- |
| 1. Objetivo profissional | Implementado parcialmente | Editor manual raster e vetor, pincéis, padrões e Drawing Lab existentes. Model Sheets, quadrinhos e animação têm etapas próprias. |
| 2. Auditoria | Implementado e validado | Branches, histórico, transferência, fontes, renderização, salvamento e suíte revistos para a entrega. |
| 3. Identidade | Implementado e validado | Lustero Company, marca institucional e DS, quatro temas e acervo de homologação 2.0 preservados. A aprovação artística continua pendente. |
| 4. Importação | Implementado e validado | Camada vazia ou foto no `+`, três papéis, novo projeto, arraste, escala, rotação, espelhos, encaixe, confirmar, cancelar, restauração editável. Selecionador e codecs físicos pendentes. |
| 5. Pincéis e borracha | Implementado parcialmente | 125 presets, ajustes, grafo de materiais, recentes, favoritos, Brush Studio, amostra real e borrachas dedicadas. Usar textura e dinâmica do pincel ativo como borracha e entrada de caneta completa pendentes. |
| 6. Estabilização | Implementado, mas necessitando de melhoria | Intensidade por pincel, ajustes rápidos, interpolação e configuração de velocidade existentes. Falta preservação adaptativa de cantos, configuração global explícita e medição de latência. |
| 7. Camadas | Implementado parcialmente | Criar, nomear, duplicar, mover, ocultar, bloquear, opacidade, mesclagem e bloqueio alfa raster. Grupos, seleção múltipla, máscaras, clipping, etiquetas e ajuste não destrutivo pendentes. |
| 8. Seleção e transformação | Implementado parcialmente | Laço, laço poligonal, retângulo, elipse, varinha, seleção por cor, tolerância, adição, subtração, inversão, transformação numérica de pixels e histórico. Interseção, morfologia, feathering, alças raster, perspectiva e malha pendentes. |
| 9. Preenchimento e cor | Implementado parcialmente | Contíguo, semelhantes, tolerância, pequenas lacunas, composição de camadas, HSV/RGB/HEX, conta-gotas, recentes, favoritas e gradientes de dois pontos. Expansão de máscara, referência individual, extração e harmonias pendentes. |
| 10. Formas, réguas e perspectiva | Implementado, mas necessitando de melhoria | Correção por manter o dedo, formas e nós editáveis, guias e perspectiva; uma guia ativa. Cobertura e precisão podem melhorar. Eixos e guias simultâneas, graduação e pontos de fuga independentes pendentes. |
| 11. Vetores | Implementado parcialmente | Caneta Bézier, formas, nós, tangentes, espessura uniforme, cor, preenchimento, transformação, SVG e rasterização explícita. Traço livre vetorial, grupos, operações booleanas, gradientes vetoriais e perfil de espessura pendentes. |
| 12. Canvas | Implementado parcialmente | Zoom, ajuste à tela, rotação, grades e guias. Recorte e redimensionamento de documento, espelhos de visualização, miniatura e valores monocromáticos pendentes. |
| 13. Referências | Implementado parcialmente | Uma referência flutuante com troca de posição lateral, tamanho e opacidade. Referências e guias no documento agora têm posicionamento persistente. Múltiplas janelas, zoom próprio, conta-gotas dedicado e biblioteca pendentes. |
| 14. Character Lab | Implementado parcialmente | 14 modelos de construção e 14 pincéis Rubber Hose 1930. Edição de partes e ferramenta de membro elástico pendentes. |
| 15. Model Sheet Studio | Planejado para etapa posterior | Depende de organização de projetos, guias múltiplas e anotações editáveis. |
| 16. Comic Studio | Planejado para etapa posterior | Depende de texto editável e modelo compatível de páginas, quadros e balões. Exportação PDF requer validação de dimensão e memória. |
| 17. Timelapse | Não implementado | Requer orçamento de armazenamento e teste de codecs por navegador. |
| 18. Animação tradicional | Planejado para etapa posterior | Aguarda aprovação e estabilidade do editor manual. |
| 19. Salvamento e transferência | Implementado parcialmente | IndexedDB, autosave, ponto de controle, backup unitário, v1/v2, PNG, JPEG, WebP e SVG. Transferência de imagem editável testada entre motores. Backup coletivo, grupos, máscaras, texto e referências flutuantes persistentes pendentes. |
| 20. Espaços de trabalho | Implementado parcialmente | Editor, Brush Studio, Pattern Studio, Lab e modos de uso. Áreas de Academy, quadrinhos e animação e atalhos configuráveis pendentes. |
| 21. Controles multiplataforma | Implementado parcialmente | Mouse, teclado, gestos, layout adaptativo, safe areas e modos destro/canhoto existentes. Pressão, inclinação e rejeição de palma dependem dos dados expostos pelo navegador. Validação física e painéis avançados continuam em aberto. |
| 22. Execução | Implementado parcialmente | Etapa A entregue nesta candidata. A próxima etapa é arte-final, antes de produtividade, quadrinhos e animação. |
| 23. Ziggy | Não implementado | A referência autorizada não foi localizada nos anexos ou na busca do Drive conectado. O clipping profissional também falta. Os testes usam uma amostra sintética de duas cores para medir a transformação. |
| 24. Testes adicionais | Planejado para etapa posterior | Testes de quadrinhos e animação dependem dos respectivos módulos. |
| 25. Publicação e qualidade | Implementado parcialmente | Suíte de integração em Chromium e WebKit. O Safari físico, os seletores do iOS e PWA standalone seguem para homologação. |
| 26. Entrega | Implementado parcialmente | Registro, código, capturas, limitações e roteiro desta candidata. Os marcos restantes continuam no escopo da versão 1.0. |

## Verificação no iPhone

Abra a candidata no Safari. Use **Mais ações do desenho → Galeria** para iniciar um documento de teste. Em **Camadas → +**, importe uma imagem de Fotos e outra de Arquivos. Arraste, gire, espelhe, confirme e depois cancele uma segunda operação. Importe um guia, trace numa camada vazia e exporte PNG transparente. Exporte o backup, abra em outra instalação e confira o posicionamento. Confirme a paleta e os ícones no tema já escolhido. Teste a reabertura em modo avião depois de carregar o editor uma vez. [Candidata experimental](https://lustero-icon-system-2-teste.furrypaddock64.chatgpt.site/)

## Evidências desta candidata

- A regressão da alpha.5 passou em 30 de 30 casos, sem testes omitidos, em 104,3 s. A suíte inclui validação de hashes dos ícones, integração de Canvas, IndexedDB e Service Worker, e casos de interface no Chromium e WebKit. Os perfis de iPhone, iPad e Android são emulados. O ensaio físico permanece pendente.
- A publicação experimental de 02/12/2026 serviu por HTTPS os mesmos arquivos da branch. Em WebKit com viewport de iPhone e sessão nova, a candidata abriu sem autenticação, trocou os quatro temas e recuperou o projeto após o corte da rede. A imagem continuou reposicionável offline e preservou a rotação de 20°. O Service Worker da 0.4.0 no GitHub Pages foi comparado byte a byte com o de antes da entrega. As referências da `main` e da alpha.4 continuam nos respectivos commits.
- Os dois novos casos medem a posição e as cores dos pixels após rotação, espelhamento, restauração e histórico. O arraste usa eventos de toque emulados. A transferência abre no WebKit o backup originado no Chromium, valida a exclusão visual do guia no PNG e cria um projeto novo a partir da imagem.
- Durante a verificação, o Chromium demorou mais de 5 s em uma codificação nativa em execução headless. O caminho de composição anterior foi preservado para documentos sem guia. A regressão espera até 15 s e ainda valida formato, canal alfa e integridade do desenho. O tempo total da suíte é duração de testes e não mede FPS, latência de traço nem resposta do iPhone.
- As capturas usam uma amostra geométrica sintética e os ícones oficiais no editor real. [Posicionamento](docs/homologacao/ordem-48/01-posicionamento-iphone.png) · [Camadas](docs/homologacao/ordem-48/02-camada-iphone.png)
- Commits de engenharia e evidências. [Implementação](https://github.com/felustero/lustero-drawing-studio/commit/63ed3e7f59a411f6ab67b1237ec26d2b6257c46f) · [Composição e regressão](https://github.com/felustero/lustero-drawing-studio/commit/1ae36e3a58cf6cb122fe0f01aaa1933e721be1e0)

## Próxima etapa

Arte-final em etapas pequenas. Primeiro validar clipping com máscara de alfa e origem preservada, depois borracha com a ponta ativa e estabilização que mantém cantos. O fluxo Ziggy pode ser homologado com a imagem autorizada assim que estiver disponível e quando o clipping estiver testado. A Ordem 48 mantém produtividade e especialização na C, quadrinhos na D e animação na E, após aprovação do editor manual.
