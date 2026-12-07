import { paintTools } from './brushes.js';

const labels = {
  esboco: 'Esboço', lapis: 'Lápis', caneta: 'Pintura', tinta: 'Pintura', borracha: 'Borracha',
  balde: 'Preenchimento', cor: 'Conta-gotas', formas: 'Formas', selecao: 'Seleção',
  objetos: 'Transformação', mao: 'Mão', gradiente: 'Gradiente', liquify: 'Liquefação'
};

const hints = {
  esboco: 'Trace linhas leves para construir o desenho antes do contorno.',
  lapis: 'Faça o esboço e aumente o acúmulo com passagens sobrepostas.',
  caneta: 'Arraste para pintar. A Biblioteca reúne pincéis, categorias e ajustes.',
  tinta: 'Arraste para pintar. A Biblioteca reúne pincéis, categorias e ajustes.',
  borracha: 'Arraste sobre a camada selecionada. O bloqueio de transparência impede apagar.',
  balde: 'Toque na área a preencher. Ajuste tolerância, lacunas e camadas de referência no balde.',
  cor: 'Toque na arte para amostrar uma cor. Esta cor passa a ser a primária.',
  formas: 'Escolha a forma e arraste. Ajuste o tamanho e o contorno antes de aplicar.',
  selecao: 'Arraste ou toque, conforme o tipo de seleção. Abra Editar seleção para recortar, inverter, copiar ou transformar.',
  objetos: 'Toque num objeto vetorial para mover ou editar os nós. Para transformar pixels, use Seleção → Editar seleção.',
  mao: 'Arraste a tela sem pintar. Com dois dedos, amplie, mova ou gire a vista.',
  gradiente: 'Arraste da primeira até a segunda cor. Escolha gradiente linear ou radial.',
  liquify: 'Arraste para empurrar pixels da camada. Ajuste o raio e a força e use uma seleção para limitar a deformação.'
};

const primaryTools = ['borracha', 'balde', 'selecao'];
const secondaryTools = ['cor', 'formas', 'objetos', 'mao', 'gradiente'];

export function makeToolRail({ list, secondary, button, selectTool }) {
  for (const key of [...primaryTools, ...secondaryTools]) {
    const tool = paintTools[key];
    const isPrimary = primaryTools.includes(key);
    const element = button(isPrimary ? '' : labels[key], () => selectTool(key), isPrimary ? 'tool-button' : 'quiet',
      key === 'objetos' ? 'transform' : tool.icon);
    element.title = `${labels[key]} · ${hints[key]} (${tool.key.toUpperCase()})`;
    element.setAttribute('aria-label', tool.label);
    element.dataset.tool = key;
    if (key === 'gradiente') element.dataset.profile = 'professional';
    (isPrimary ? list : secondary).append(element);
  }
}

export function describeTool(tool) {
  return { label: labels[tool] ?? 'Pintura', hint: hints[tool] ?? hints.caneta };
}

export function setInterfaceProfile(top, value) {
  top.dataset.workspaceMode = value === 'beginner' ? 'beginner' : 'professional';
}
