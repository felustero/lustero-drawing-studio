# Lustero Brush Exchange · versão 1

Um arquivo `.lustbrush` contém um documento JSON UTF-8 com três campos.

```json
{
  "format": "lustero-brush",
  "version": 1,
  "brush": {
    "label": "Minha caneta",
    "category": "Contorno",
    "tip": "solid",
    "size": 12,
    "opacity": 100,
    "spacing": 16,
    "flow": 100,
    "hardness": 100,
    "scatter": 0,
    "grain": 0,
    "tilt": 0,
    "velocity": 0,
    "smoothing": 34,
    "aspect": 1,
    "author": "Nome do autor",
    "license": "CC0-1.0",
    "description": "Ponta firme para contornos."
  }
}
```

`label`, `category`, `tip` e os parâmetros numéricos acima são obrigatórios. Os campos opcionais incluem `material`, `pattern` e `patternSettings`, `rotation`, `jitter`, `sizeJitter`, `pigment`, `mix`, `startTaper`, `endTaper`, `particles`, `alternate`, `lineWeight`, `follows`, `natural`, `double`, `erase`, `smudge` e `taper` legado. As listas de valores e limites ficam em [brush-exchange.js](docs/brush-exchange.js), [brushes.js](docs/brushes.js), [materials.js](docs/materials.js) e [patterns.js](docs/patterns.js).

Uma ponta PNG é reduzida a uma máscara 64 × 64. Os 4.096 bytes de intensidade, da esquerda para a direita e de cima para baixo, são convertidos em Base64. `customTip` é a ponta primária, `altTip` a ponta alternada e `paperTip` a textura de papel. A intensidade 0 representa ausência de aplicação e 255, contato máximo. O PNG original permanece com o usuário.

- Um QR nativo contém `LUSTBRUSH1:` seguido do JSON em Base64url sem preenchimento. Use arquivo `.lustbrush` ou ZIP para presets com máscaras.
- Um ZIP aceita até 48 arquivos `.lustbrush` no nível raiz. O máximo é de 23.000 bytes por arquivo descompactado e 2 MB para o pacote recebido.
- Versões futuras podem evoluir o schema com outro número. O importador v1 aceita apenas valores conhecidos e mostra a prévia antes de gravar.
- Projetos, imagens originais e configurações da câmera ficam no dispositivo. A autorização da câmera é solicitada pelo navegador ao tocar **Ler com a câmera** e a transmissão é encerrada ao fechar ou concluir a leitura.

`renderVersion` é um campo opcional da configuração de um material. O valor `2` seleciona a implementação da revisão 0.4.0, quando disponível para o material. Ausência ou `1` mantém o comportamento anterior. O campo viaja no mesmo JSON em arquivos, pacotes e QR nativo. Presets pessoais legados continuam importáveis.

## Pressão e espessura do Dynamic Ink

O objeto `brush.dynamicInk` é opcional. `mode` é `virtual`, `pen` ou `mix`. `cap` é `round` ou `point`. `min` e `max` vão de 2 a 200% do tamanho nominal e `min` não pode ultrapassar `max`. `slow`, `medium` e `fast` definem a curva de pressão virtual em três velocidades. `sensitivity`, `smoothing`, `start`, `end` e `mix` controlam sensibilidade, amortecimento de espessura, afinamento e peso da pressão física, respectivamente. Esses oito campos usam 0 a 100%. Os pincéis raster compatíveis mantêm a configuração ao exportar ou importar, enquanto os formatos anteriores continuam válidos.
